import {
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  DoubleSide,
  Group,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix3,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  RGBAFormat,
  SRGBColorSpace,
  ShaderMaterial,
  SkinnedMesh,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { GARMENT_ATTRIBUTE, PUSH_ATTRIBUTE, REST_ATTRIBUTE, TEXTILE_REACH, hideAt, textileAt, type TextileLook } from '../engine/garments/textiles';
import { FLOOR_NAME } from '../engine/rendering/capture';
import type { BodyColourUniforms } from '../engine/materials/bodyColourShading';
import { FACE_REGION_ATTRIBUTE, REGION_ATTRIBUTE } from '../engine/rigging/bodyRegions';

/**
 * 3D model export (Phase 7). The scene is baked as it is shown: every visible
 * mesh becomes a static mesh in world space, with skinning, body-shape
 * morphs, extra arms and the hair's camera-facing ribbons applied, so any
 * glTF viewer shows exactly the posed composition. Cloth keeps its borders
 * (baked into textures) and the give where the body presses on it. Helpers (floor, grid,
 * gizmos, guides) are left out. The rig itself is not exported.
 */

export interface BakeOptions {
  /** Where the hair ribbons face (the camera, as on screen). */
  viewFrom: Vector3;
  /** A display name for a figure's group, from its id. */
  figureName?: (figureId: string) => string | undefined;
}

export interface BakeResult {
  root: Group;
  meshes: number;
  vertices: number;
}

const _m = new Matrix4();
const _skin = new Matrix4();
const _bone = new Matrix4();
const _normal = new Matrix3();
const _p = new Vector3();
const _n = new Vector3();

/** True if the object and all its ancestors are visible. */
function shown(o: Object3D | null): boolean {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

function figureOf(o: Object3D): string | undefined {
  for (let p: Object3D | null = o; p; p = p.parent) if (typeof p.userData.figureId === 'string' && p.name.startsWith('figure:')) return p.userData.figureId as string;
  return undefined;
}

/** Bakes the visible scene into static meshes in world space. */
export function bakeScene(scene: Object3D, options: BakeOptions): BakeResult {
  scene.updateMatrixWorld(true);
  const root = new Group();
  root.name = 'akriti-composition';
  const groups = new Map<string, Group>();
  const groupFor = (o: Object3D): Group => {
    const id = figureOf(o);
    const key = id ?? 'scene';
    let g = groups.get(key);
    if (!g) {
      g = new Group();
      g.name = id ? (options.figureName?.(id) ?? 'Figure') : 'Scene items';
      groups.set(key, g);
      root.add(g);
    }
    return g;
  };
  const materials = new Map<Material, Material>();
  const partMaterials = new Map<Material, Material>();
  const textiles = new Map<Material, Material>();
  let meshes = 0;
  let vertices = 0;

  scene.traverse((o) => {
    if (!(o instanceof Mesh) || o.name === FLOOR_NAME || !shown(o)) return;
    const source = o.material as Material | Material[];
    const strand = !Array.isArray(source) && source instanceof ShaderMaterial && source.name === 'strand-hair';
    // Other shader materials are helpers (the grid) or screen effects.
    if (!strand && (Array.isArray(source) ? source : [source]).some((m) => m instanceof ShaderMaterial)) return;
    if (!(o.geometry as BufferGeometry).getAttribute('position')) return;

    const baked = strand ? bakeStrands(o, options.viewFrom) : bakeMesh(o);
    if (!baked || baked.getAttribute('position').count === 0) return;
    let material = strand ? strandExportMaterial(source as ShaderMaterial) : Array.isArray(source) ? source.map((m) => exportMaterial(m, materials)) : exportMaterial(source, materials);
    // Face and body colours (Phase 9.5) on plain-colour skin: written into the vertex colours.
    const parts = !Array.isArray(source) ? (source.userData.akritiParts as BodyColourUniforms | undefined) : undefined;
    const region = baked.getAttribute(REGION_ATTRIBUTE);
    if (parts && region && source instanceof MeshStandardMaterial && !source.map && bakePartColours(baked, source.color, parts)) material = partColourMaterial(material as MeshStandardMaterial, partMaterials, source);
    baked.deleteAttribute(REGION_ATTRIBUTE);
    baked.deleteAttribute(FACE_REGION_ATTRIBUTE);
    // Cloth (Roadmap 2, Phase 10): its border painted into a texture, placed by the distance to each edge.
    if (!Array.isArray(source) && source instanceof MeshPhysicalMaterial && source.userData.textile && baked.getAttribute(GARMENT_ATTRIBUTE)) material = textileExport(baked, source, textiles);
    baked.deleteAttribute(GARMENT_ATTRIBUTE);
    baked.deleteAttribute(REST_ATTRIBUTE);
    const mesh = new Mesh(baked, material);
    mesh.name = o.name || (Array.isArray(source) ? source[0]?.name : source.name) || 'mesh';
    groupFor(o).add(mesh);
    meshes++;
    vertices += baked.getAttribute('position').count;
  });
  return { root, meshes, vertices };
}

/**
 * A mesh's geometry as shown: morphs and skinning applied (as three.js does on
 * the CPU, which matches the GPU), then its world matrix, once per instance.
 * Only the vertices its triangles use are kept: an extra arm shares the whole
 * body's vertex buffer but draws only the arm.
 */
function bakeMesh(mesh: Mesh): BufferGeometry | null {
  const g = mesh.geometry as BufferGeometry;
  const total = g.getAttribute('position').count;
  const normals = g.getAttribute('normal');
  const uv = g.getAttribute('uv');
  const index = g.getIndex();
  const instances = mesh instanceof InstancedMesh ? mesh.count : 1;

  // The vertices in use, renumbered.
  const remap = new Int32Array(total).fill(-1);
  const used: number[] = [];
  const use = (v: number) => {
    if (remap[v] === -1) {
      remap[v] = used.length;
      used.push(v);
    }
  };
  if (index) for (let j = 0; j < index.count; j++) use(index.getX(j));
  else for (let v = 0; v < total; v++) use(v);
  const count = used.length;
  if (count === 0) return null;

  const P = new Float32Array(count * 3 * instances);
  const N = normals ? new Float32Array(count * 3 * instances) : null;
  const skinned = mesh instanceof SkinnedMesh && g.getAttribute('skinIndex') && g.getAttribute('skinWeight');
  // Positions in the mesh's own space, as shown (shared by all instances); fitted cloth as pressed in by the body.
  const push = skinned ? g.getAttribute(PUSH_ATTRIBUTE) : undefined;
  const local = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    if (push) {
      // Morphed but not yet skinned (Mesh's own, not the SkinnedMesh override, which skins).
      (Mesh.prototype as unknown as { getVertexAttribute(this: Mesh, name: string, i: number, out: Vector3): Vector3 }).getVertexAttribute.call(mesh, 'position', used[i]!, _p);
      _p.add(_n.fromBufferAttribute(push, used[i]!));
      (mesh as SkinnedMesh).applyBoneTransform(used[i]!, _p);
    } else mesh.getVertexPosition(used[i]!, _p);
    _p.toArray(local, i * 3);
  }

  for (let k = 0; k < instances; k++) {
    const world = new Matrix4().copy(mesh.matrixWorld);
    if (mesh instanceof InstancedMesh) {
      mesh.getMatrixAt(k, _m);
      world.multiply(_m);
    }
    if (!skinned && N) _normal.getNormalMatrix(world);
    for (let i = 0; i < count; i++) {
      _p.fromArray(local, i * 3).applyMatrix4(world);
      _p.toArray(P, (k * count + i) * 3);
      if (N && normals) {
        if (skinned) _normal.getNormalMatrix(skinMatrix(mesh as SkinnedMesh, used[i]!, _skin).premultiply(world));
        _n.fromBufferAttribute(normals, used[i]!).applyMatrix3(_normal).normalize();
        _n.toArray(N, (k * count + i) * 3);
      }
    }
  }

  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(P, 3));
  if (N) out.setAttribute('normal', new BufferAttribute(N, 3));
  if (uv) out.setAttribute('uv', pick(uv, used, instances));
  // Shades painted into vertex colours (a bush's leaves, a mask's strokes, the ape head's creases), where the material shows them.
  const colours = g.getAttribute('color');
  if (colours && (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).some((m) => m.vertexColors)) out.setAttribute('color', pick(colours, used, instances));
  const region = g.getAttribute(REGION_ATTRIBUTE);
  if (region) out.setAttribute(REGION_ATTRIBUTE, pick(region, used, instances));
  const bareFace = g.getAttribute(FACE_REGION_ATTRIBUTE);
  if (bareFace) out.setAttribute(FACE_REGION_ATTRIBUTE, pick(bareFace, used, instances));
  const place = g.getAttribute(GARMENT_ATTRIBUTE);
  if (place) out.setAttribute(GARMENT_ATTRIBUTE, pick(place, used, instances));
  // Where the cloth was at rest, for a hide's marks.
  const rest = place ? g.getAttribute(REST_ATTRIBUTE) : undefined;
  if (rest) out.setAttribute(REST_ATTRIBUTE, pick(rest, used, instances));
  if (index) {
    const I = new Uint32Array(index.count * instances);
    for (let k = 0; k < instances; k++) for (let j = 0; j < index.count; j++) I[k * index.count + j] = remap[index.getX(j)]! + k * count;
    out.setIndex(new BufferAttribute(I, 1));
  }
  const drawn = index?.count ?? count;
  for (const group of g.groups) for (let k = 0; k < instances; k++) out.addGroup(group.start + k * drawn, group.count, group.materialIndex);
  if (!N) out.computeVertexNormals();
  return out;
}

/** The skinning matrix of one vertex (mesh space → mesh space), as the GPU blends it. */
function skinMatrix(mesh: SkinnedMesh, i: number, target: Matrix4): Matrix4 {
  const g = mesh.geometry as BufferGeometry;
  const si = g.getAttribute('skinIndex');
  const sw = g.getAttribute('skinWeight');
  const { bones, boneInverses } = mesh.skeleton;
  const e = target.elements.fill(0);
  for (let c = 0; c < 4; c++) {
    const w = sw.getComponent(i, c);
    if (w === 0) continue;
    const b = si.getComponent(i, c);
    const bone = bones[b];
    if (!bone) continue;
    _bone.multiplyMatrices(bone.matrixWorld, boneInverses[b]!);
    const be = _bone.elements;
    for (let j = 0; j < 16; j++) e[j]! += be[j]! * w;
  }
  // Mesh space → bind space → blended bones (world) → back to mesh space.
  return target.multiply(mesh.bindMatrix).premultiply(mesh.bindMatrixInverse);
}

/** An attribute's values for the vertices in use, repeated once per instance. */
function pick(attr: BufferGeometry['attributes'][string], used: readonly number[], times: number): BufferAttribute {
  const size = attr.itemSize;
  const n = used.length;
  const out = new Float32Array(n * size * times);
  for (let k = 0; k < times; k++) for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) out[(k * n + i) * size + c] = attr.getComponent(used[i]!, c);
  return new BufferAttribute(out, size);
}

/** Hair ribbons widened towards `viewFrom` (as the strand shader does on screen), with the root-to-tip shading as vertex colours. */
function bakeStrands(mesh: Mesh, viewFrom: Vector3): BufferGeometry {
  const g = mesh.geometry as BufferGeometry;
  const material = mesh.material as ShaderMaterial;
  const width = (material.uniforms.uWidth?.value as number | undefined) ?? 1;
  const colour = (material.uniforms.uColor?.value as Color | undefined) ?? new Color('#222');
  const root = (material.uniforms.uRoot?.value as number | undefined) ?? 0.45;
  // Strands skinned to a body (its fur, Phase 13.7): carried by their bones as the shader carries them.
  const skinned = mesh instanceof SkinnedMesh && mesh.geometry.getAttribute('skinIndex') ? mesh : null;
  const carry = new Matrix4();
  const position = g.getAttribute('position');
  const tangent = g.getAttribute('aTangent');
  const side = g.getAttribute('aSide');
  const t = g.getAttribute('aT');
  const w = g.getAttribute('aWidth');
  const count = position.count;
  const P = new Float32Array(count * 3);
  const C = new Float32Array(count * 3);
  const N = new Float32Array(count * 3);
  const normal = new Matrix3().getNormalMatrix(mesh.matrixWorld);
  const T = new Vector3();
  const V = new Vector3();
  const S = new Vector3();
  for (let i = 0; i < count; i++) {
    if (skinned) {
      carry.multiplyMatrices(mesh.matrixWorld, skinMatrix(skinned, i, _skin));
      _p.fromBufferAttribute(position, i).applyMatrix4(carry);
      T.fromBufferAttribute(tangent, i).transformDirection(carry);
    } else {
      _p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      T.fromBufferAttribute(tangent, i).applyMatrix3(normal).normalize();
    }
    V.subVectors(viewFrom, _p).normalize();
    S.crossVectors(T, V);
    if (S.lengthSq() < 1e-8) S.set(1, 0, 0);
    S.normalize();
    const at = t.getX(i);
    _p.addScaledVector(S, side.getX(i) * width * w.getX(i) * (1 - 0.8 * at));
    _p.toArray(P, i * 3);
    // The ribbon faces the view: its normal is the view direction.
    V.toArray(N, i * 3);
    const shade = root + (1 - root) * Math.min(1, Math.max(0, at / 0.35)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, at / 0.35)));
    C[i * 3] = colour.r * shade;
    C[i * 3 + 1] = colour.g * shade;
    C[i * 3 + 2] = colour.b * shade;
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(P, 3));
  out.setAttribute('normal', new BufferAttribute(N, 3));
  out.setAttribute('color', new BufferAttribute(C, 3));
  const index = g.getIndex();
  if (index) out.setIndex(new BufferAttribute(Uint32Array.from(index.array as ArrayLike<number>), 1));
  return out;
}

/**
 * Vertex colours for skin with part colours: the skin's colour mixed towards
 * each part's colour by the part's weight, as the shader does (linear). False
 * when no part has a colour.
 */
function bakePartColours(geo: BufferGeometry, skin: Color, parts: BodyColourUniforms): boolean {
  const tints = parts.akritiTint.value;
  if (!tints.some((t) => t.w > 0)) return false;
  const region = geo.getAttribute(REGION_ATTRIBUTE);
  const bareFace = geo.getAttribute(FACE_REGION_ATTRIBUTE);
  const out = new Float32Array(region.count * 3);
  // The face first, then the lips, lids, palms and soles over it (as the shader lays them).
  const order = [4, 0, 1, 2, 3];
  for (let v = 0; v < region.count; v++) {
    let r = skin.r;
    let g = skin.g;
    let b = skin.b;
    const weights = [region.getX(v), region.getY(v), region.getZ(v), 1 - region.getW(v), bareFace ? bareFace.getX(v) : 0];
    order.forEach((i) => {
      const t = tints[i]!;
      const w = Math.min(1, Math.max(0, weights[i]!)) * t.w;
      r += (t.x - r) * w;
      g += (t.y - g) * w;
      b += (t.z - b) * w;
    });
    out[v * 3] = r;
    out[v * 3 + 1] = g;
    out[v * 3 + 2] = b;
  }
  geo.setAttribute('color', new BufferAttribute(out, 3));
  return true;
}

/** The exported skin material, white and coloured by its vertices (one per source material per export). */
function partColourMaterial(exported: MeshStandardMaterial, cache: Map<Material, Material>, source: Material): Material {
  let m = cache.get(source);
  if (!m) {
    const c = exported.clone();
    c.color.set(0xffffff);
    c.vertexColors = true;
    cache.set(source, c);
    m = c;
  }
  return m;
}

const WHITE = new Color(1, 1, 1);

/** Texels of a baked textile along each edge distance (TEXTILE_REACH / TEXELS: 1 mm). */
const TEXELS = 200;

/**
 * A textile as glTF can carry it: the cloth's colour, its gold border and the
 * zari's shine baked into textures (one pair per material), read at uv =
 * (distance from the hem, distance from the top edge) / TEXTILE_REACH.
 */
function textileExport(geo: BufferGeometry, source: MeshPhysicalMaterial, cache: Map<Material, Material>): Material {
  const place = geo.getAttribute(GARMENT_ATTRIBUTE);
  const uv = new Float32Array(place.count * 2);
  for (let v = 0; v < place.count; v++) {
    uv[v * 2] = Math.min(place.getX(v), TEXTILE_REACH) / TEXTILE_REACH;
    uv[v * 2 + 1] = Math.min(place.getY(v), TEXTILE_REACH) / TEXTILE_REACH;
  }
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  // A hide's marks (Phase 13) are drawn where the cloth was at rest, not along its edges: baked into
  // the vertices' colours, over a white texture.
  const hide = source.userData.hide as TextileLook['hide'] | null;
  const rest = geo.getAttribute(REST_ATTRIBUTE);
  if (hide && rest) {
    const marks = (source.userData.textile as { uHideColour: { value: Color } }).uHideColour.value;
    const colours = new Float32Array(rest.count * 3);
    const c = new Color();
    const r = [0, 0, 0];
    for (let v = 0; v < rest.count; v++) {
      r[0] = rest.getX(v);
      r[1] = rest.getY(v);
      r[2] = rest.getZ(v);
      c.copy(source.color).lerp(marks, hideAt(hide, r));
      colours.set([c.r, c.g, c.b], v * 3);
    }
    geo.setAttribute('color', new BufferAttribute(colours, 3));
  }
  let m = cache.get(source);
  if (m) return m;
  const colour = new Uint8Array(TEXELS * TEXELS * 4);
  const shine = new Uint8Array(TEXELS * TEXELS * 4);
  const at = { color: new Color(), metalness: 0, roughness: 0 };
  const srgb = new Color();
  for (let y = 0; y < TEXELS; y++)
    for (let x = 0; x < TEXELS; x++) {
      textileAt(source, ((x + 0.5) / TEXELS) * TEXTILE_REACH, ((y + 0.5) / TEXELS) * TEXTILE_REACH, at, hide && rest ? WHITE : undefined);
      const o = (y * TEXELS + x) * 4;
      srgb.copy(at.color).convertLinearToSRGB();
      colour.set([srgb.r * 255, srgb.g * 255, srgb.b * 255, 255].map((c) => Math.round(Math.min(255, Math.max(0, c)))), o);
      // glTF's metallic-roughness texture: roughness in green, metalness in blue.
      shine.set([0, Math.round(at.roughness * 255), Math.round(at.metalness * 255), 255], o);
    }
  const texture = (data: Uint8Array, srgbData: boolean) => {
    const t = new DataTexture(data, TEXELS, TEXELS, RGBAFormat);
    t.colorSpace = srgbData ? SRGBColorSpace : NoColorSpace;
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  };
  const out = source.clone();
  out.onBeforeCompile = () => {};
  out.customProgramCacheKey = () => 'akriti-textile-export';
  out.userData = {};
  out.color.set(0xffffff);
  out.vertexColors = !!(hide && rest);
  out.map = texture(colour, true);
  const mr = texture(shine, false);
  out.metalnessMap = mr;
  out.roughnessMap = mr;
  out.metalness = 1;
  out.roughness = 1;
  cache.set(source, out);
  m = out;
  return m;
}

function strandExportMaterial(source: ShaderMaterial): Material {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, side: DoubleSide });
  m.name = source.name;
  return m;
}

/** A material glTF can carry: standard and unlit materials as they are (without shader hooks), anything else as a standard material of its colour. */
function exportMaterial(source: Material, cache: Map<Material, Material>): Material {
  const cached = cache.get(source);
  if (cached) return cached;
  let out: Material;
  if (source instanceof MeshStandardMaterial || source instanceof MeshBasicMaterial) {
    out = source.clone();
    out.onBeforeCompile = () => {};
  } else {
    const colour = (source as Material & { color?: Color }).color;
    out = new MeshStandardMaterial({ color: colour ?? new Color('#cccccc'), roughness: 0.8, metalness: 0 });
    out.name = source.name;
  }
  out.visible = true;
  cache.set(source, out);
  return out;
}

/** The baked composition as a binary glTF (GLB). */
export async function toGlb(root: Object3D): Promise<ArrayBuffer> {
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  const result = await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: true });
  if (!(result instanceof ArrayBuffer)) throw new Error('The 3D model could not be written.');
  return result;
}
