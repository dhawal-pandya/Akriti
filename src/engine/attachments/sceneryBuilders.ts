import { BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Euler, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3, type Group as GroupT, type Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mat } from './assetKit';
import { swayFromHeight, windSway } from '../materials/foliageWind';

/**
 * Scenery (Phase 13.9): things that stand in the scene on their own, not on a
 * figure. Their origin is on the ground at their middle, +Y up.
 *
 * A bush is a mound of leafy clumps: each clump a dark core (so the light
 * does not show through) covered in leaves, every leaf a small bent blade
 * facing out, its shade varied, lighter at the top and the tips. Built from a
 * fixed seed, so a bush is the same every time it is built.
 */

/**
 * Leaves are lit as the surface of the clump they cover (their normals point out of it), from
 * whichever side a leaf is seen: not turned round, as two-sided faces are, which lit the leaves
 * under a crown, seen from below, as if they faced the sky. A leaf seen from its back is darker
 * (its underside, in its own shade). For standing trees; a bush, seen from its side, keeps the
 * plain two-sided lighting, darker and more dappled.
 */
export function leafLighting<T extends MeshStandardMaterial>(material: T): T {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize( vNormal );')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif ( ! gl_FrontFacing ) diffuseColor.rgb *= 0.55;');
  };
  material.customProgramCacheKey = () => 'akriti-leaf-lighting';
  return material;
}

/** Leaves: one vertex-coloured material for every leaf (a bush is one draw). */
export const FOLIAGE = windSway(Object.assign(new MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, side: DoubleSide }), { name: 'foliage' }), true);

/** A standing tree's leaves, lit from outside its crown (seen from under it too). */
export const TREE_FOLIAGE = windSway(leafLighting(Object.assign(new MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, side: DoubleSide }), { name: 'tree-foliage' })), true);
/** A clump's dark core: it sways with its leaves. */
export const CORE = windSway(mat('#1d2a16', 0.95));
export const TWIG = mat('#3b2c1f', 0.9);

/** A small, fast seeded generator (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Clump {
  centre: Vector3;
  radii: Vector3;
}

export interface BushSpec {
  /** Overall size (m): across (X), high (Y), deep (Z). */
  width: number;
  height: number;
  depth: number;
  /** Leafy clumps in the mound. */
  clumps: number;
  /** Leaves per square metre of clump surface. */
  density: number;
  seed: number;
}

const DARK = [0.12, 0.2, 0.09];
const LIGHT = [0.36, 0.5, 0.2];

/** The clumps: the tallest in the middle, lower towards the edges, all resting on the ground. */
function clumpsOf(spec: BushSpec, rand: () => number): Clump[] {
  const out: Clump[] = [];
  for (let i = 0; i < spec.clumps; i++) {
    // Spread over the footprint, more of them towards the middle.
    const a = rand() * Math.PI * 2;
    const r = i === 0 ? 0 : Math.sqrt(rand()) * 0.62;
    const x = Math.cos(a) * r * spec.width * 0.5;
    const z = Math.sin(a) * r * spec.depth * 0.5;
    const middle = 1 - r / 0.62;
    const top = spec.height * (0.55 + 0.45 * middle) * (0.88 + 0.12 * rand());
    const ry = top * (0.5 + 0.08 * rand());
    const rx = Math.min(spec.width, spec.depth) * (0.26 + 0.1 * rand());
    out.push({ centre: new Vector3(x, top - ry, z), radii: new Vector3(rx, ry, rx * (0.85 + 0.25 * rand())) });
  }
  return out;
}

/** A fixed number in 0–1 for the cell of a grid this wide that a point falls in. */
function cellHash(p: Vector3, size: number): number {
  const x = Math.floor(p.x / size), y = Math.floor(p.y / size), z = Math.floor(p.z / size);
  let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** How far inside a clump a point is (< 1 inside). */
const inside = (c: Clump, p: Vector3) => Math.hypot((p.x - c.centre.x) / c.radii.x, (p.y - c.centre.y) / c.radii.y, (p.z - c.centre.z) / c.radii.z);

/** A tree's leaves: their colours in shade and in the light, and its blossom among them. */
export interface LeafLook {
  palette?: { dark: readonly number[]; light: readonly number[] };
  /** A share of the leaves in the blossom's colour (an ashoka's red clusters, a kadamba's golden balls). */
  bloom?: { colour: readonly number[]; share: number; /** In clusters this wide (m), not leaf by leaf. */ patch?: number };
  /** How the leaves hang: 0 standing out of the crown, 1 hanging down from it (an ashoka's). */
  droop?: number;
}

/**
 * The leaves over the clumps' outer surface, as one geometry (shaded by height up to `spec.height`;
 * `leafScale` for bigger leaves, a sal's; `tint` to wither them, a broken tree's).
 */
export function leaves(clumps: Clump[], spec: Pick<BushSpec, 'density' | 'height'> & { leafScale?: number; tint?: [number, number, number] } & LeafLook, rand: () => number): BufferGeometry {
  const dark = spec.palette?.dark ?? DARK;
  const light = spec.palette?.light ?? LIGHT;
  const down = new Vector3(0, -1, 0);
  const pos: number[] = [];
  const nrm: number[] = [];
  const col: number[] = [];
  const p = new Vector3();
  const n = new Vector3();
  const along = new Vector3();
  const across = new Vector3();
  const up = new Vector3(0, 1, 0);
  for (const c of clumps) {
    // The ellipsoid's area, roughly (Knud Thomsen's formula).
    const { x: a, y: b, z: d } = c.radii;
    const k = 1.6075;
    const area = 4 * Math.PI * Math.pow((Math.pow(a * b, k) + Math.pow(a * d, k) + Math.pow(b * d, k)) / 3, 1 / k);
    const count = Math.round(area * spec.density);
    for (let i = 0; i < count; i++) {
      // A point on the clump's surface, its outward normal.
      const u = rand() * 2 - 1;
      const t = rand() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      n.set(s * Math.cos(t), u, s * Math.sin(t));
      const depth = 1 + (rand() - 0.35) * 0.16;
      p.set(c.centre.x + n.x * a * depth, c.centre.y + n.y * b * depth, c.centre.z + n.z * d * depth);
      if (p.y < 0.03) continue;
      // Not buried in a neighbouring clump.
      if (clumps.some((o) => o !== c && inside(o, p) < 0.92)) continue;
      n.set(n.x / a, n.y / b, n.z / d).normalize();
      // The leaf points outwards and a little up, at a random turn about its normal.
      across.crossVectors(n, up);
      if (across.lengthSq() < 1e-4) across.set(1, 0, 0);
      across.normalize();
      along.crossVectors(across, n).normalize();
      const spin = (rand() - 0.5) * Math.PI * 1.4;
      const ca = Math.cos(spin), sa = Math.sin(spin);
      const ax = along.clone().multiplyScalar(ca).addScaledVector(across, sa);
      const cx = across.clone().multiplyScalar(ca).addScaledVector(along, -sa);
      // Tilted out of the surface, as leaves stand off their twigs.
      const tilt = 0.35 + rand() * 0.5;
      const dir = ax.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(n, Math.sin(tilt)).normalize();
      if (spec.droop) dir.lerp(down, spec.droop * (0.5 + 0.5 * rand())).normalize();
      const face = new Vector3().crossVectors(cx, dir).normalize();
      const len = (0.05 + rand() * 0.035) * (spec.leafScale ?? 1);
      const half = len * (0.28 + rand() * 0.1);
      // Base, the two sides (raised a little off the midrib: the leaf folds along it), the tip.
      const base = p.clone();
      const mid = p.clone().addScaledVector(dir, len * 0.45);
      const left = mid.clone().addScaledVector(cx, half).addScaledVector(face, half * 0.35);
      const right = mid.clone().addScaledVector(cx, -half).addScaledVector(face, half * 0.35);
      const tip = p.clone().addScaledVector(dir, len);
      // Shade: darker low and inside, lighter high and outside; the tip a touch lighter.
      const height = Math.min(1, p.y / spec.height);
      const shade = Math.min(1, Math.max(0, 0.05 + 0.4 * height + 0.5 * rand() + 0.15 * n.y));
      // Lit mostly as the clump's rounded surface, a little as the leaf itself: a soft mass with a
      // leafy edge, not a heap of facets.
      const lit = face.clone().multiplyScalar(face.dot(n) < 0 ? -0.35 : 0.35).addScaledVector(n, 0.65).normalize();
      const bloom = spec.bloom && (spec.bloom.patch ? cellHash(p, spec.bloom.patch) < spec.bloom.share * 2.5 && rand() < 0.45 : rand() < spec.bloom.share);
      const c0 = bloom ? spec.bloom!.colour.map((v) => v * (0.75 + 0.35 * shade)) : dark.map((v, j) => (v + (light[j]! - v) * shade) * (spec.tint?.[j] ?? 1));
      const c1 = c0.map((v) => Math.min(1, v * 1.12));
      for (const [q, cc] of [
        [base, c0],
        [left, c0],
        [tip, c1],
        [base, c0],
        [tip, c1],
        [right, c0],
      ] as const) {
        pos.push(q.x, q.y, q.z);
        nrm.push(lit.x, lit.y, lit.z);
        col.push(cc[0]!, cc[1]!, cc[2]!);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nrm), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  return g;
}

/** One mesh from many placed pieces (a bush is three draws: cores, stems, leaves). */
export function merged(pieces: { geometry: BufferGeometry; at: Vector3; turn?: Euler; size?: Vector3 }[], material: Material): Mesh {
  const parts = pieces.map(({ geometry, at, turn, size }) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.deleteAttribute('uv');
    return g.applyMatrix4(new Matrix4().compose(at, new Quaternion().setFromEuler(turn ?? new Euler()), size ?? new Vector3(1, 1, 1)));
  });
  const mesh = new Mesh(mergeGeometries(parts)!, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildBush(spec: BushSpec): GroupT {
  const rand = seeded(spec.seed);
  const clumps = clumpsOf(spec, rand);
  // The dark cores, a little inside the leaves.
  const cores = merged(
    clumps.map((c) => ({ geometry: new SphereGeometry(1, 14, 10), at: c.centre, size: c.radii.clone().multiplyScalar(0.9) })),
    CORE,
  );
  // A few stems at the base, where the leaves thin out.
  const stems = merged(
    Array.from({ length: 6 }, () => {
      const a = rand() * Math.PI * 2;
      const r = rand() * Math.min(spec.width, spec.depth) * 0.18;
      const h = spec.height * (0.3 + rand() * 0.2);
      return { geometry: new CylinderGeometry(0.008, 0.014, h, 6), at: new Vector3(Math.cos(a) * r, h / 2, Math.sin(a) * r), turn: new Euler((rand() - 0.5) * 0.5, 0, (rand() - 0.5) * 0.5) };
    }),
    TWIG,
  );
  const foliage = new Mesh(leaves(clumps, spec, rand), FOLIAGE);
  foliage.castShadow = true;
  foliage.receiveShadow = true;
  // Its shades are in its vertex colours: kept as built.
  foliage.userData.akritiKeepAttributes = true;
  // It leans a little downwind from its foot, its leaves ruffled.
  const sway = { foot: 0, top: spec.height, lean: spec.height * 0.1 };
  swayFromHeight(cores.geometry, sway);
  swayFromHeight(foliage.geometry, { ...sway, flutter: 0.05 });
  const g = new Group();
  g.add(cores, stems, foliage);
  return g;
}

export const SCENERY_BUILDERS: Record<string, () => GroupT> = {
  /** A leafy bush about chest high on a man, 1.6 m across: enough to hide an archer down on one knee. */
  bush: () => buildBush({ width: 1.6, height: 1.15, depth: 1.0, clumps: 9, density: 1100, seed: 7 }),
  /** A low, spreading bush, knee to hip high. */
  'bush-low': () => buildBush({ width: 1.4, height: 0.7, depth: 0.9, clumps: 7, density: 1100, seed: 19 }),
};
