import {
  Bone,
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
  Skeleton,
  SkinnedMesh,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { GARMENT_ATTRIBUTE, PUSH_ATTRIBUTE, REST_ATTRIBUTE, TEXTILE_REACH, hideAt, textileAt, type TextileLook } from '../engine/garments/textiles';
import { FLOOR_NAME } from '../engine/rendering/capture';
import { SCENE_WIND, SWAY_ATTRIBUTE, windShift } from '../engine/materials/foliageWind';
import { bakeSet, inSet } from '../engine/sets/setExport';
import { bakeCrowd, inCrowd } from '../engine/crowd/crowdExport';
import type { BodyColourUniforms } from '../engine/materials/bodyColourShading';
import { FACE_REGION_ATTRIBUTE, REGION_ATTRIBUTE } from '../engine/rigging/bodyRegions';

/**
 * 3D model export (Phase 7). The scene is baked as it is shown: every visible
 * mesh becomes a static mesh in world space, with skinning, body-shape
 * morphs, extra arms and the hair's camera-facing ribbons applied, so any
 * glTF viewer shows exactly the posed composition. Cloth keeps its borders
 * (baked into textures) and the give where the body presses on it. Helpers (floor, grid,
 * gizmos, guides) are left out. The rig itself is not exported here; the
 * rigged export (`rigScene`) keeps it.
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
const _shift = new Vector3();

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
  const bake = meshBaker();
  let meshes = 0;
  let vertices = 0;

  scene.traverse((o) => {
    if (!(o instanceof Mesh) || inCrowd(o)) return;
    const baked = bake(o, options.viewFrom);
    if (!baked) return;
    const mesh = new Mesh(baked.geometry, baked.material);
    const source = o.material as Material | Material[];
    mesh.name = o.name || (Array.isArray(source) ? source[0]?.name : source.name) || 'mesh';
    groupFor(o).add(mesh);
    meshes++;
    vertices += baked.geometry.getAttribute('position').count;
  });
  // Crowds of light copies (Phase 15.9): kept as instances, one copy's mesh drawn many times.
  const crowd = bakeCrowd(scene);
  if (crowd) {
    root.add(crowd.root);
    meshes += crowd.meshes;
    vertices += crowd.vertices;
  }
  // The set behind (Phase 15), in its own group.
  const set = bakeSet(scene);
  if (set) {
    root.add(set.root);
    meshes += set.meshes;
    vertices += set.vertices;
  }
  return { root, meshes, vertices };
}

/** How hair is baked for a light copy (Phase 15.9): every `every`th strand, its ribbon `widen` times as wide. */
export interface StrandThinning {
  every: number;
  widen: number;
}

export interface BakedMesh {
  geometry: BufferGeometry;
  material: Material | Material[];
  /** Hair or fur ribbons, baked to face `viewFrom`. */
  strand: boolean;
}

/**
 * Bakes one mesh as the export does: in world space, as drawn, with its
 * exported look; null for what the export leaves out (the floor, the set,
 * helpers, anything hidden). Each baker shares its exported materials between
 * the meshes it bakes. Light copies of figures (Phase 15.9) use it too.
 */
export function meshBaker(): (o: Mesh, viewFrom: Vector3, thin?: StrandThinning) => BakedMesh | null {
  const looks = newLooks();
  return (o, viewFrom, thin) => {
    if (o.name === FLOOR_NAME || !shown(o) || inSet(o)) return null;
    const source = o.material as Material | Material[];
    const strand = isStrand(source);
    // Other shader materials are helpers (the grid) or screen effects.
    if (!strand && (Array.isArray(source) ? source : [source]).some((m) => m instanceof ShaderMaterial)) return null;
    if (!(o.geometry as BufferGeometry).getAttribute('position')) return null;
    const baked = strand ? bakeStrands(o, viewFrom, thin) : bakeMesh(o);
    if (!baked || baked.getAttribute('position').count === 0) return null;
    return { geometry: baked, material: lookOf(source, baked, looks), strand };
  };
}

/** The materials made for an export (shared between meshes that share a source). */
interface Looks {
  materials: Map<Material, Material>;
  parts: Map<Material, Material>;
  textiles: Map<Material, Material>;
}

const newLooks = (): Looks => ({ materials: new Map(), parts: new Map(), textiles: new Map() });

const isStrand = (source: Material | Material[]) => !Array.isArray(source) && source instanceof ShaderMaterial && source.name === 'strand-hair';

/**
 * The exported material of a mesh, from its geometry as written (face and
 * body colours into its vertex colours, cloth borders into a texture); the
 * app's own attributes are then taken off the geometry.
 */
function lookOf(source: Material | Material[], geo: BufferGeometry, looks: Looks): Material | Material[] {
  if (isStrand(source)) return strandExportMaterial(source as ShaderMaterial);
  let material = Array.isArray(source) ? source.map((m) => exportMaterial(m, looks.materials)) : exportMaterial(source, looks.materials);
  // Face and body colours (Phase 9.5) on plain-colour skin: written into the vertex colours.
  const parts = !Array.isArray(source) ? (source.userData.akritiParts as BodyColourUniforms | undefined) : undefined;
  const region = geo.getAttribute(REGION_ATTRIBUTE);
  if (parts && region && source instanceof MeshStandardMaterial && !source.map && bakePartColours(geo, source.color, parts)) material = partColourMaterial(material as MeshStandardMaterial, looks.parts, source);
  geo.deleteAttribute(REGION_ATTRIBUTE);
  geo.deleteAttribute(FACE_REGION_ATTRIBUTE);
  // Cloth (Roadmap 2, Phase 10): its border painted into a texture, placed by the distance to each edge.
  if (!Array.isArray(source) && source instanceof MeshPhysicalMaterial && source.userData.textile && geo.getAttribute(GARMENT_ATTRIBUTE)) material = textileExport(geo, source, looks.textiles);
  geo.deleteAttribute(GARMENT_ATTRIBUTE);
  geo.deleteAttribute(REST_ATTRIBUTE);
  return material;
}

/**
 * The rigged export (post-roadmap review #14): each figure keeps its
 * skeleton, posed as shown, so it can be posed again in Blender. Its skinned
 * meshes (the body, fitted cloth, extra arms and heads, the eyes) stay
 * skinned to a copy of its bones: body shape, face and the cloth's give
 * baked in (no morph targets), only the vertices each draws. Everything else
 * (items, hair, hanging cloth, the fur) is baked as shown and hung from the
 * nearest bone, so it follows that bone when the figure is posed again.
 * Free-standing items are baked as in `bakeScene`.
 */
export function rigScene(scene: Object3D, options: BakeOptions): BakeResult {
  scene.updateMatrixWorld(true);
  const root = new Group();
  root.name = 'akriti-composition';
  const looks = newLooks();
  let meshes = 0;
  let vertices = 0;
  let free: Group | null = null;
  const add = (mesh: Mesh, to: Object3D) => {
    to.add(mesh);
    meshes++;
    vertices += (mesh.geometry as BufferGeometry).getAttribute('position').count;
  };

  const figures: Object3D[] = [];
  const findFigures = (o: Object3D) => {
    if (typeof o.userData.figureId === 'string' && o.name.startsWith('figure:')) figures.push(o);
    else for (const c of o.children) findFigures(c);
  };
  findFigures(scene);
  for (const figure of figures) {
    if (!shown(figure)) continue;
    const figureId = figure.userData.figureId as string;
    // The figure's frame: its bones and what holds them, copied with their transforms as posed.
    const mirror = new Map<Object3D, Object3D>();
    const mirrorOf = (o: Object3D): Object3D => {
      const known = mirror.get(o);
      if (known) return known;
      const copy = o instanceof Bone ? new Bone() : new Group();
      copy.name = o.name;
      if (o === figure) {
        o.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale);
        copy.name = options.figureName?.(figureId) ?? 'Figure';
        root.add(copy);
      } else {
        // Its local matrix as drawn (some nodes set the matrix itself, not position, rotation and scale).
        o.matrix.decompose(copy.position, copy.quaternion, copy.scale);
        mirrorOf(o.parent!).add(copy);
      }
      mirror.set(o, copy);
      return copy;
    };
    /** The nearest bone above an object (else the figure itself): what a baked part hangs from. */
    const holder = (o: Object3D): Object3D => {
      for (let p = o.parent; p && p !== figure; p = p.parent) if (p instanceof Bone) return p;
      return figure;
    };
    mirrorOf(figure);
    figure.traverse((o) => {
      if (!(o instanceof Mesh) || o.name === FLOOR_NAME || !shown(o)) return;
      const source = o.material as Material | Material[];
      const strand = isStrand(source);
      if (!strand && (Array.isArray(source) ? source : [source]).some((m) => m instanceof ShaderMaterial)) return;
      if (!(o.geometry as BufferGeometry).getAttribute('position')) return;
      if (o instanceof SkinnedMesh && !strand && o.geometry.getAttribute('skinIndex')) {
        const geo = rigGeometry(o);
        if (!geo) return;
        const mesh = new SkinnedMesh(geo, lookOf(source, geo, looks));
        // A skinned item (a creature's trappings) is named after its asset, as baked items are.
        const item = itemOf(o, figure);
        mesh.name = item ? `${item}:${o.name || 'skin'}` : o.name || 'skin';
        o.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
        mesh.bindMode = o.bindMode;
        add(mesh, mirrorOf(o.parent!));
        mesh.bind(new Skeleton(o.skeleton.bones.map((b) => mirrorOf(b) as Bone), o.skeleton.boneInverses.map((m) => m.clone())), o.bindMatrix.clone());
        return;
      }
      const baked = strand ? bakeStrands(o, options.viewFrom) : bakeMesh(o);
      if (!baked || baked.getAttribute('position').count === 0) return;
      const at = holder(o);
      baked.applyMatrix4(at.matrixWorld.clone().invert());
      const mesh = new Mesh(baked, lookOf(source, baked, looks));
      // Named after the item it belongs to (trishul, trishul:shaft), so it can be found in Blender.
      const asset = itemOf(o, figure);
      mesh.name = asset ? (o.name && !o.name.startsWith('attachment:') ? `${asset}:${o.name}` : asset) : o.name || 'mesh';
      add(mesh, mirrorOf(at));
    });
  }

  // Items standing on their own in the scene, as in the posed export.
  scene.traverse((o) => {
    if (!(o instanceof Mesh) || o.name === FLOOR_NAME || !shown(o) || figureOf(o) || inSet(o) || inCrowd(o)) return;
    const source = o.material as Material | Material[];
    if ((Array.isArray(source) ? source : [source]).some((m) => m instanceof ShaderMaterial) && !isStrand(source)) return;
    if (!(o.geometry as BufferGeometry).getAttribute('position')) return;
    const baked = isStrand(source) ? bakeStrands(o, options.viewFrom) : bakeMesh(o);
    if (!baked || baked.getAttribute('position').count === 0) return;
    if (!free) {
      free = new Group();
      free.name = 'Scene items';
      root.add(free);
    }
    const mesh = new Mesh(baked, lookOf(source, baked, looks));
    mesh.name = o.name || 'mesh';
    add(mesh, free);
  });
  root.updateMatrixWorld(true);
  // The set behind (Phase 15), in its own group.
  const set = bakeSet(scene);
  if (set) {
    root.add(set.root);
    meshes += set.meshes;
    vertices += set.vertices;
  }
  // Crowds (Phase 15.9): light copies, not rigged, kept as instances.
  const crowd = bakeCrowd(scene);
  if (crowd) {
    root.add(crowd.root);
    meshes += crowd.meshes;
    vertices += crowd.vertices;
  }
  root.updateMatrixWorld(true);
  return { root, meshes, vertices };
}

/** The asset an item's part belongs to (its object carries `assetId`), if any, below `figure`. */
function itemOf(o: Object3D, figure: Object3D): string | undefined {
  for (let p: Object3D | null = o; p && p !== figure; p = p.parent) if (typeof p.userData.assetId === 'string') return p.userData.assetId as string;
  return undefined;
}

/**
 * A skinned mesh's geometry for the rigged export: only the vertices its
 * triangles use; morphs (body shape, face) and the cloth's give applied, but
 * not the skinning, which the copied skeleton does.
 */
function rigGeometry(mesh: SkinnedMesh): BufferGeometry | null {
  const g = mesh.geometry as BufferGeometry;
  const total = g.getAttribute('position').count;
  const index = g.getIndex();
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
  // Mesh's own vertex reading: morphs, not the SkinnedMesh override, which skins.
  const read = (Mesh.prototype as unknown as { getVertexAttribute(this: Mesh, name: string, i: number, out: Vector3): Vector3 }).getVertexAttribute;
  const push = g.getAttribute(PUSH_ATTRIBUTE);
  const normals = g.getAttribute('normal');
  const P = new Float32Array(count * 3);
  const N = normals ? new Float32Array(count * 3) : null;
  for (let i = 0; i < count; i++) {
    read.call(mesh, 'position', used[i]!, _p);
    if (push) _p.add(_n.fromBufferAttribute(push, used[i]!));
    _p.toArray(P, i * 3);
    if (N) {
      read.call(mesh, 'normal', used[i]!, _n);
      _n.normalize().toArray(N, i * 3);
    }
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(P, 3));
  if (N) out.setAttribute('normal', new BufferAttribute(N, 3));
  else out.computeVertexNormals();
  const keep = (name: string) => {
    const a = g.getAttribute(name);
    // Joint indices as glTF wants them: unsigned integers (a loaded body may hold them as floats).
    if (a) out.setAttribute(name, pickTyped(a, used, name === 'skinIndex' ? Uint16Array : undefined));
  };
  keep('uv');
  keep('skinIndex');
  keep('skinWeight');
  if ((Array.isArray(mesh.material) ? mesh.material : [mesh.material]).some((m) => m.vertexColors)) keep('color');
  keep(REGION_ATTRIBUTE);
  keep(FACE_REGION_ATTRIBUTE);
  keep(GARMENT_ATTRIBUTE);
  if (g.getAttribute(GARMENT_ATTRIBUTE)) keep(REST_ATTRIBUTE);
  if (index) {
    const I = new Uint32Array(index.count);
    for (let j = 0; j < index.count; j++) I[j] = remap[index.getX(j)]!;
    out.setIndex(new BufferAttribute(I, 1));
  }
  for (const group of g.groups) out.addGroup(group.start, group.count, group.materialIndex);
  return out;
}

/** An attribute's values for the vertices in use, in the attribute's own number type unless `as` is given. */
function pickTyped(attr: BufferGeometry['attributes'][string], used: readonly number[], as?: new (n: number) => Uint16Array): BufferAttribute {
  const size = attr.itemSize;
  const Type = as ?? (attr.array as unknown as { constructor: new (n: number) => Float32Array | Uint16Array | Uint8Array | Uint32Array }).constructor;
  const out = new Type(used.length * size);
  for (let i = 0; i < used.length; i++) for (let c = 0; c < size; c++) out[i * size + c] = attr.getComponent(used[i]!, c);
  return new BufferAttribute(out, size, attr.normalized);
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

  // Trees and bushes lean in the scene's wind as they are drawn (the shader moves them): the same here.
  const sway = g.getAttribute(SWAY_ATTRIBUTE);
  const windy = sway && SCENE_WIND.value.lengthSq() > 1e-10;
  for (let k = 0; k < instances; k++) {
    const world = new Matrix4().copy(mesh.matrixWorld);
    if (mesh instanceof InstancedMesh) {
      mesh.getMatrixAt(k, _m);
      world.multiply(_m);
    }
    if (!skinned && N) _normal.getNormalMatrix(world);
    for (let i = 0; i < count; i++) {
      _p.fromArray(local, i * 3).applyMatrix4(world);
      if (windy) _p.add(windShift(_n.fromArray(local, i * 3), sway.getX(used[i]!), sway.getY(used[i]!), SCENE_WIND.value, _shift));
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

/**
 * Hair ribbons widened towards `viewFrom` (as the strand shader does on screen), with the root-to-tip
 * shading as vertex colours; for a light copy, only some strands, wider (`thin`).
 */
function bakeStrands(mesh: Mesh, viewFrom: Vector3, thin: StrandThinning = { every: 1, widen: 1 }): BufferGeometry {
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
  const ribbons = g.userData.ribbons as { count: number; n: number } | undefined;
  const layout = ribbons && ribbons.count * ribbons.n * 2 === count ? ribbons : null;
  // Thinned (a light copy): every `every`th strand, whole.
  const every = layout ? Math.max(1, Math.round(thin.every)) : 1;
  const strands = layout ? Math.ceil(layout.count / every) : 0;
  const total = layout ? strands * layout.n * 2 : count;
  const P = new Float32Array(total * 3);
  const C = new Float32Array(total * 3);
  const N = new Float32Array(total * 3);
  const normal = new Matrix3().getNormalMatrix(mesh.matrixWorld);
  const T = new Vector3();
  const V = new Vector3();
  const S = new Vector3();
  const picked = layout ? Array.from({ length: total }, (_, k) => Math.floor(k / (layout.n * 2)) * every * layout.n * 2 + (k % (layout.n * 2))) : null;
  for (let k = 0; k < total; k++) {
    const i = picked ? picked[k]! : k;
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
    _p.addScaledVector(S, side.getX(i) * width * thin.widen * w.getX(i) * (1 - 0.8 * at));
    _p.toArray(P, k * 3);
    // The ribbon faces the view: its normal is the view direction.
    V.toArray(N, k * 3);
    const shade = root + (1 - root) * Math.min(1, Math.max(0, at / 0.35)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, at / 0.35)));
    C[k * 3] = colour.r * shade;
    C[k * 3 + 1] = colour.g * shade;
    C[k * 3 + 2] = colour.b * shade;
  }
  if (layout) return thinRibbons(P, N, C, strands, layout.n);
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(P, 3));
  out.setAttribute('normal', new BufferAttribute(N, 3));
  out.setAttribute('color', new BufferAttribute(C, 3));
  const index = g.getIndex();
  if (index) out.setIndex(new BufferAttribute(Uint32Array.from(index.array as ArrayLike<number>), 1));
  return out;
}

/** A ribbon point this close to the line between the points kept either side of it is left out of the export (m). */
const RIBBON_STRAIGHT = 0.0012;
/** At most this many points left out in a row. */
const RIBBON_SKIP = 3;

/**
 * Baked ribbons (`count` strands of `n` point pairs) with the points left out
 * where a strand runs straight: from each point kept, the next kept is the
 * furthest (up to RIBBON_SKIP + 1 on) with every point between within
 * RIBBON_STRAIGHT of the line to it; a strand's ends are always kept. Long
 * hair is drawn in short segments for the drape and mostly hangs in gentle
 * curves, so the file is far smaller for the same look (curls keep their
 * points: they bend at every one).
 */
function thinRibbons(P: Float32Array, N: Float32Array, C: Float32Array, count: number, n: number): BufferGeometry {
  const keep: number[] = [];
  const index: number[] = [];
  const a = new Vector3();
  const b = new Vector3();
  const p = new Vector3();
  const ab = new Vector3();
  // The middle of a pair (both sides of the ribbon), point k of strand s.
  const centre = (s: number, k: number, into: Vector3) => {
    const v = (s * n + k) * 2;
    return into.set((P[v * 3]! + P[v * 3 + 3]!) / 2, (P[v * 3 + 1]! + P[v * 3 + 4]!) / 2, (P[v * 3 + 2]! + P[v * 3 + 5]!) / 2);
  };
  const straight = (s: number, from: number, to: number) => {
    centre(s, from, a);
    ab.subVectors(centre(s, to, b), a);
    const len2 = Math.max(ab.lengthSq(), 1e-12);
    for (let k = from + 1; k < to; k++) {
      centre(s, k, p).sub(a);
      const t = Math.max(0, Math.min(1, p.dot(ab) / len2));
      if (p.addScaledVector(ab, -t).length() >= RIBBON_STRAIGHT) return false;
    }
    return true;
  };
  for (let s = 0; s < count; s++) {
    let last = -1;
    for (let k = 0; k < n; ) {
      const at = keep.length;
      keep.push((s * n + k) * 2);
      if (last >= 0) index.push(last, last + 1, at * 2, last + 1, at * 2 + 1, at * 2);
      last = at * 2;
      if (k === n - 1) break;
      let next = k + 1;
      for (let j = Math.min(n - 1, k + RIBBON_SKIP + 1); j > k + 1; j--)
        if (straight(s, k, j)) {
          next = j;
          break;
        }
      k = next;
    }
  }
  const pick = (src: Float32Array) => {
    const out = new Float32Array(keep.length * 6);
    keep.forEach((v, i) => out.set(src.subarray(v * 3, v * 3 + 6), i * 6));
    return out;
  };
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(pick(P), 3));
  out.setAttribute('normal', new BufferAttribute(pick(N), 3));
  out.setAttribute('color', new BufferAttribute(pick(C), 3));
  out.setIndex(new BufferAttribute(Uint32Array.from(index), 1));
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
