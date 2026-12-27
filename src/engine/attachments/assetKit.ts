import { BufferAttribute, CatmullRomCurve3, Color, DoubleSide, Group, Matrix4, Mesh, TubeGeometry, Vector3, MeshPhysicalMaterial, MeshStandardMaterial, type BufferGeometry, type Material, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Shared building blocks for procedural assets: one set of materials reused by
 * every asset (few draw-state changes) and helpers to place primitives.
 */

export const mat = (color: string, roughness: number, metalness = 0, side?: typeof DoubleSide): MeshStandardMaterial =>
  new MeshStandardMaterial({ color, roughness, metalness, ...(side ? { side } : {}) });

export const ASSET_MATERIALS = {
  hair: Object.assign(mat('#2b221d', 0.85, 0, DoubleSide), { name: 'hair' }),
  // Metals are fully metallic: their colour is what they reflect (Phase 9 gives them surroundings to reflect).
  gold: Object.assign(mat('#dcae55', 0.3, 1, DoubleSide), { name: 'gold' }),
  steel: Object.assign(mat('#c2c7cc', 0.26, 1), { name: 'steel' }),
  wood: mat('#6b4a2b', 0.7),
  /** Seasoned bamboo (bows, arrow shafts). */
  bamboo: mat('#8a6a3c', 0.6),
  /** Dark forged iron (clubs, bars). */
  iron: Object.assign(mat('#4a4a4e', 0.45, 0.9), { name: 'iron' }),
  /** Unbleached cotton thread (the sacred thread). */
  thread: mat('#efe4c8', 0.9),
  ivory: mat('#ece4cf', 0.5, 0, DoubleSide),
  bone: mat('#ddd2b8', 0.6, 0, DoubleSide),
  skin: mat('#b98a62', 0.6),
  lotus: mat('#e59ab4', 0.55, 0, DoubleSide),
  leaf: mat('#3f7a3a', 0.7),
  yellow: mat('#e6c44a', 0.5),
  rudraksha: mat('#5b3421', 0.75),
  marigold: mat('#f08a1c', 0.65),
  hibiscus: mat('#b3242b', 0.6),
  serpent: mat('#46553f', 0.45, 0.1),
  serpentBelly: mat('#b9ae86', 0.55),
  rope: mat('#9a6a3a', 0.85),
  copper: Object.assign(mat('#c7835a', 0.35, 1, DoubleSide), { name: 'copper' }),
  /** Set stones: polished, under a clear coat that catches the light. */
  ruby: new MeshPhysicalMaterial({ name: 'ruby', color: '#9e0f22', roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, ior: 1.76 }),
  emerald: new MeshPhysicalMaterial({ name: 'emerald', color: '#0c6b43', roughness: 0.1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, ior: 1.58 }),
  /** Pearls: a soft lustre, faintly iridescent. */
  pearl: new MeshPhysicalMaterial({ name: 'pearl', color: '#efe7da', roughness: 0.28, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.15, iridescence: 0.35, iridescenceIOR: 1.6, sheen: 0.4, sheenColor: '#f6e6ff' }),
  /** Worn in place of gold on a piece set to silver. */
  silver: Object.assign(mat('#d3d5d8', 0.24, 1, DoubleSide), { name: 'silver' }),
  leather: mat('#5a3a26', 0.8, 0, DoubleSide),
  cloth: mat('#b23a2e', 0.75, 0, DoubleSide),
  dark: mat('#221c18', 0.7),
  feather: mat('#1f6f6a', 0.5, 0.15, DoubleSide),
  featherEye: mat('#1b2f8a', 0.4, 0.2, DoubleSide),
  palmLeaf: mat('#d9c79a', 0.8),
  sweet: mat('#e9a53a', 0.85),
  horn: mat('#3b3330', 0.42, 0.05),
  flame: Object.assign(mat('#ff9a2e', 0.6, 0, DoubleSide), { emissive: new Color('#ff6a00'), emissiveIntensity: 0.9 }),
  flameCore: Object.assign(mat('#ffe08a', 0.5), { emissive: new Color('#ffc23d'), emissiveIntensity: 1 }),
  /** Marks painted on the skin (Phase 11): drawn a hair above it, never fighting it for depth. */
  ash: Object.assign(mat('#e6e2da', 1), { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  kumkum: Object.assign(mat('#b0141c', 0.7), { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
  sandalRed: Object.assign(mat('#a5361f', 0.85), { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  /** Old scars: a raised seam, paler and redder than the skin round it. */
  scar: mat('#a06a60', 0.5),
  /** Fresh wounds and blood (Phase 13.5): dark, wet red, drawn over the skin. */
  wound: Object.assign(mat('#4a080b', 0.55), { name: 'wound', polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
  blood: Object.assign(mat('#7a0d12', 0.4), { name: 'blood', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
  missing: new MeshStandardMaterial({ color: '#d9468f', roughness: 0.6, wireframe: true }),
};

export function part(geometry: BufferGeometry, material: Material, position: [number, number, number] = [0, 0, 0], rotation: [number, number, number] = [0, 0, 0], scale?: [number, number, number]) {
  const m = new Mesh(geometry, material);
  m.position.set(...position);
  m.rotation.set(...rotation);
  if (scale) m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export const group = (...children: Object3D[]) => {
  const g = new Group();
  // add() with nothing logs an error in three.js; builders often start empty.
  if (children.length) g.add(...children);
  return g;
};

export const DEG = Math.PI / 180;


type P3 = [number, number, number];

/** A tube along a smooth curve through `points`. */
export function tube(points: P3[], radius: number, material: Material, closed = false, segments = 48, radial = 8) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed, 'centripetal');
  return part(new TubeGeometry(curve, segments, radius, radial, closed), material);
}

/** A tube narrowing from `radius` at the start to `radius × end` at the tip (locks, tails). */
export function taperedTube(points: P3[], radius: number, end: number, material: Material, segments = 32, radial = 7) {
  return profiledTube(points, radius, (u) => 1 + (end - 1) * u, material, segments, radial);
}

/** A tube whose radius is `radius × profile(u)` along it (u from 0 at the start to 1 at the tip). */
export function profiledTube(points: P3[], radius: number, profile: (u: number) => number, material: Material, segments = 32, radial = 7) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const geometry = new TubeGeometry(curve, segments, radius, radial, false);
  const pos = geometry.getAttribute('position');
  const c = new Vector3();
  for (let i = 0; i <= segments; i++) {
    curve.getPointAt(i / segments, c);
    const k = profile(i / segments);
    for (let j = 0; j <= radial; j++) {
      const v = i * (radial + 1) + j;
      pos.setXYZ(v, c.x + (pos.getX(v) - c.x) * k, c.y + (pos.getY(v) - c.y) * k, c.z + (pos.getZ(v) - c.z) * k);
    }
  }
  geometry.computeVertexNormals();
  return part(geometry, material);
}

/** Evenly spaced points along a smooth curve through `points`. */
export function spaced(points: P3[], spacing: number, closed = false): { at: Vector3; tangent: Vector3 }[] {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed, 'centripetal');
  const n = Math.max(2, Math.round(curve.getLength() / spacing));
  const out: { at: Vector3; tangent: Vector3 }[] = [];
  for (let i = 0; i < (closed ? n : n + 1); i++) {
    const u = i / n;
    out.push({ at: curve.getPointAt(u), tangent: curve.getTangentAt(u) });
  }
  return out;
}

const hairMaterials = new Map<string, MeshStandardMaterial>();
/**
 * Hair material in a colour (shared per colour; never disposed). With
 * `painted`, the mesh's vertex colours shade it (a mask's paint over the
 * item's colour).
 */
export function hairMaterial(colour: string, painted = false): MeshStandardMaterial {
  const key = painted ? `${colour}|painted` : colour;
  let m = hairMaterials.get(key);
  if (!m) hairMaterials.set(key, (m = Object.assign(mat(colour, 0.85, 0, DoubleSide), { name: 'hair', vertexColors: painted })));
  return m;
}

/**
 * One mesh per material (and shadow setting): an item drawn from dozens of
 * primitives (beads, rims, plates) costs a few draw calls instead of one per
 * part. Positions and normals are kept; texture coordinates are not (the
 * procedural items have no textures). Anything other than plain meshes
 * (skinned, instanced, lines) is left as built.
 */
export function mergeByMaterial(root: Object3D): Object3D {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const groups = new Map<string, { material: Material; cast: boolean; receive: boolean; parts: BufferGeometry[] }>();
  let plain = true;
  root.traverse((o) => {
    const m = o as Mesh & { isSkinnedMesh?: boolean; isInstancedMesh?: boolean };
    if (m.isSkinnedMesh || m.isInstancedMesh || (o as { isLine?: boolean }).isLine || (o as { isPoints?: boolean }).isPoints) plain = false;
    // Strand hair (its own shader and attributes) is drawn as built, as is a mesh that keeps its own attributes (a vanara's head: its face regions).
    if (m.isMesh && ((m.material as { isShaderMaterial?: boolean }).isShaderMaterial || m.userData.akritiKeepAttributes)) plain = false;
    if (!m.isMesh || !plain) return;
    if (Array.isArray(m.material) || !m.visible) {
      plain = false;
      return;
    }
    const matrix = new Matrix4().multiplyMatrices(toRoot, m.matrixWorld);
    const g = m.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.morphAttributes = {};
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
    g.applyMatrix4(matrix);
    // A mirrored part turns its triangles inside out: wind them back.
    if (matrix.determinant() < 0) {
      const index = g.index!;
      for (let i = 0; i + 2 < index.count; i += 3) {
        const b = index.getX(i + 1);
        index.setX(i + 1, index.getX(i + 2));
        index.setX(i + 2, b);
      }
    }
    const key = `${m.material.uuid}:${m.castShadow}:${m.receiveShadow}`;
    let entry = groups.get(key);
    if (!entry) groups.set(key, (entry = { material: m.material, cast: m.castShadow, receive: m.receiveShadow, parts: [] }));
    entry.parts.push(g);
  });
  if (!plain || !groups.size) return root;
  const out = new Group();
  out.name = root.name;
  out.userData = root.userData;
  out.position.copy(root.position);
  out.quaternion.copy(root.quaternion);
  out.scale.copy(root.scale);
  for (const { material, cast, receive, parts } of groups.values()) {
    // Indices wide enough for the merged count.
    const merged = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    if (!merged) return root;
    const count = merged.getAttribute('position').count;
    if (count > 65535 && merged.index && !(merged.index.array instanceof Uint32Array)) merged.setIndex(new BufferAttribute(Uint32Array.from(merged.index.array), 1));
    const mesh = new Mesh(merged, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    out.add(mesh);
  }
  return out;
}
