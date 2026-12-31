import { Vector3 } from 'three';
import type { BodyProbe } from '../rigging/bodyProbe';

/**
 * The posed body as soft items see it (Phase 5.8).
 *
 * The skin itself, not a stand-in: a ~1 cm subsample of the body mesh with
 * its skin weights is read once per body key (at rest, sculpt included), then
 * every solve skins it to the current pose (linear blend, as the renderer
 * does) and hashes it in space. A point is kept out by its nearest skin
 * point's normal. Rigid per-bone pieces disagree at bent joints (a shoulder's
 * skin is half clavicle, half arm); the skinned subsample does not.
 *
 * The skin is only searched a few centimetres round a point; where none is
 * near, posed capsules (the body's collision model) catch points that start
 * deep inside.
 *
 * Plain arrays only, so the input can be posted to a Web Worker.
 */

export interface ColliderInput {
  bodyKey: string;
  /** Skin points at rest, figure space (n × 3), and their outward normals. */
  points: Float32Array;
  normals: Float32Array;
  /** Four skeleton-bone indices and weights per point. */
  bones: Uint16Array;
  weights: Float32Array;
  /** Each skeleton bone's matrix at rest, figure space (B × 16). */
  rest: Float32Array;
  /** How far out each point's skin is covered by fitted garments (m; Phase 10), or absent. */
  clear?: Float32Array;
}

export interface Colliders {
  input: ColliderInput;
  /** Inverse rest matrices (B × 16). */
  restInverse: Float64Array;
}

/** One capsule of the body's collision model, posed: a, b, radius at a, radius at b. */
export type CapsuleData = Float32Array; // 8 per capsule: ax ay az bx by bz r rb

export interface PosedColliders {
  points: Float32Array;
  normals: Float32Array;
  start: Int32Array;
  items: Int32Array;
  capsules: CapsuleData;
  /** Garment cover per point (m), or null: kept clear of as well as the skin. */
  clear: Float32Array | null;
  /** Some cloth stands further off than one search reaches (a bunched pallu): points with no skin near look further. */
  far?: boolean;
}

const SPACING = 0.011;
const CELL = 0.025;
const TABLE = 1 << 15;
/** Beyond this, a nearest skin point says nothing about a point. */
const REACH = 0.05;

const invert = (m: ArrayLike<number>, out: Float64Array, o: number) => {
  // Inverse of an affine 4×4 (column-major) with uniform scale: R⁻¹ = Rᵀ/s².
  const s2 = m[o]! * m[o]! + m[o + 1]! * m[o + 1]! + m[o + 2]! * m[o + 2]!;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out[o + c * 4 + r] = m[o + r * 4 + c]! / s2;
  for (let r = 0; r < 3; r++) out[o + 12 + r] = -(out[o + r]! * m[o + 12]! + out[o + 4 + r]! * m[o + 13]! + out[o + 8 + r]! * m[o + 14]!);
  out[o + 15] = 1;
};

/**
 * Reads the body's skin at rest (the probe's skeleton is left at rest).
 * `cover`: per body-mesh vertex, how far out fitted garments cover it (m).
 */
export function extractColliders(probe: BodyProbe, bodyKey: string, cover?: Float32Array | null): ColliderInput {
  probe.set({}, [0, 0, 0]);
  const mesh = probe.body;
  const geometry = mesh.geometry;
  const count = geometry.getAttribute('position').count;
  const all = probe.vertices(Array.from({ length: count }, (_, i) => i));
  // Normals from the skinned rest shape (the sculpt's morphs move the skin; stored normals do not follow).
  const nrm = Array.from({ length: count }, () => new Vector3());
  const index = geometry.getIndex();
  const tri = index ? index.count / 3 : count / 3;
  const e1 = new Vector3();
  const e2 = new Vector3();
  const fn = new Vector3();
  for (let t = 0; t < tri; t++) {
    const a = index ? index.getX(t * 3) : t * 3;
    const b = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const c = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    e1.subVectors(all[b]!, all[a]!);
    e2.subVectors(all[c]!, all[a]!);
    fn.crossVectors(e1, e2);
    nrm[a]!.add(fn);
    nrm[b]!.add(fn);
    nrm[c]!.add(fn);
  }
  // Welded seams: vertices at the same place share a normal.
  const weld = new Map<string, Vector3>();
  const wkey = (v: Vector3) => `${Math.round(v.x * 1e4)},${Math.round(v.y * 1e4)},${Math.round(v.z * 1e4)}`;
  all.forEach((v, i) => {
    const k = wkey(v);
    const n = weld.get(k);
    if (n) n.add(nrm[i]!);
    else weld.set(k, nrm[i]!.clone());
  });
  // One point per ~1 cm cell.
  const taken = new Set<string>();
  const keep: number[] = [];
  all.forEach((v, i) => {
    const k = `${Math.floor(v.x / SPACING)},${Math.floor(v.y / SPACING)},${Math.floor(v.z / SPACING)}`;
    if (taken.has(k)) return;
    taken.add(k);
    keep.push(i);
  });
  const si = geometry.getAttribute('skinIndex');
  const sw = geometry.getAttribute('skinWeight');
  const points = new Float32Array(keep.length * 3);
  const normals = new Float32Array(keep.length * 3);
  const bones = new Uint16Array(keep.length * 4);
  const weights = new Float32Array(keep.length * 4);
  keep.forEach((v, i) => {
    const p = all[v]!;
    const n = weld.get(wkey(p))!.clone().normalize();
    points.set([p.x, p.y, p.z], i * 3);
    normals.set([n.x, n.y, n.z], i * 3);
    let total = 0;
    for (let k = 0; k < 4; k++) total += sw.getComponent(v, k);
    for (let k = 0; k < 4; k++) {
      bones[i * 4 + k] = si.getComponent(v, k);
      weights[i * 4 + k] = total > 0 ? sw.getComponent(v, k) / total : 0;
    }
  });
  const clear = cover ? Float32Array.from(keep, (v) => cover[v] ?? 0) : undefined;
  return { bodyKey, points, normals, bones, weights, rest: skinMatrices(probe), ...(clear ? { clear } : {}) };
}

/** The body's skeleton bones' matrices as posed now, figure space (B × 16). */
export function skinMatrices(probe: BodyProbe): Float32Array {
  const bones = probe.body.skeleton.bones;
  const out = new Float32Array(bones.length * 16);
  bones.forEach((b, i) => out.set(probe.figureMatrixOf(b).elements, i * 16));
  return out;
}

export function buildColliders(input: ColliderInput): Colliders {
  const restInverse = new Float64Array(input.rest.length);
  for (let o = 0; o < input.rest.length; o += 16) invert(input.rest, restInverse, o);
  return { input, restInverse };
}

const hash = (x: number, y: number, z: number) => (((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0) & (TABLE - 1);

/** Skins the subsample to the pose (`skin`: B × 16 figure-space bone matrices) and hashes it. */
export function poseColliders(colliders: Colliders, skin: ArrayLike<number>, capsules: CapsuleData = new Float32Array(0)): PosedColliders {
  const { points: P, normals: N, bones, weights } = colliders.input;
  const B = skin.length / 16;
  // Each bone's move from rest: posed × rest⁻¹.
  const D = new Float64Array(B * 16);
  const R = colliders.restInverse;
  for (let b = 0; b < B; b++) {
    const o = b * 16;
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += skin[o + k * 4 + r]! * R[o + c * 4 + k]!;
        D[o + c * 4 + r] = s;
      }
  }
  const n = P.length / 3;
  const points = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3]!, y = P[i * 3 + 1]!, z = P[i * 3 + 2]!;
    const nx = N[i * 3]!, ny = N[i * 3 + 1]!, nz = N[i * 3 + 2]!;
    let px = 0, py = 0, pz = 0, qx = 0, qy = 0, qz = 0;
    for (let k = 0; k < 4; k++) {
      const w = weights[i * 4 + k]!;
      if (!w) continue;
      const o = bones[i * 4 + k]! * 16;
      px += w * (D[o]! * x + D[o + 4]! * y + D[o + 8]! * z + D[o + 12]!);
      py += w * (D[o + 1]! * x + D[o + 5]! * y + D[o + 9]! * z + D[o + 13]!);
      pz += w * (D[o + 2]! * x + D[o + 6]! * y + D[o + 10]! * z + D[o + 14]!);
      qx += w * (D[o]! * nx + D[o + 4]! * ny + D[o + 8]! * nz);
      qy += w * (D[o + 1]! * nx + D[o + 5]! * ny + D[o + 9]! * nz);
      qz += w * (D[o + 2]! * nx + D[o + 6]! * ny + D[o + 10]! * nz);
    }
    const ql = Math.hypot(qx, qy, qz) || 1;
    points[i * 3] = px;
    points[i * 3 + 1] = py;
    points[i * 3 + 2] = pz;
    normals[i * 3] = qx / ql;
    normals[i * 3 + 1] = qy / ql;
    normals[i * 3 + 2] = qz / ql;
  }
  // Counting sort into hashed cells.
  const cellOf = new Int32Array(n);
  const start = new Int32Array(TABLE + 1);
  for (let i = 0; i < n; i++) {
    const h = hash(Math.floor(points[i * 3]! / CELL), Math.floor(points[i * 3 + 1]! / CELL), Math.floor(points[i * 3 + 2]! / CELL));
    cellOf[i] = h;
    start[h + 1]!++;
  }
  for (let h = 0; h < TABLE; h++) start[h + 1] = start[h + 1]! + start[h]!;
  const fill = start.slice(0, TABLE);
  const items = new Int32Array(n);
  for (let i = 0; i < n; i++) items[fill[cellOf[i]!]!++] = i;
  return { points, normals, start, items, capsules, clear: colliders.input.clear ?? null };
}

/**
 * Pushes the point at `p[o..o+2]` (figure space) out of the posed body until
 * it is `radius` clear of the skin. Returns the gap found before pushing
 * (Infinity when no skin is near and no capsule holds it).
 */
export function pushOutPosed(body: PosedColliders, p: Float32Array | Float64Array, o: number, radius: number): number {
  const x = p[o]!, y = p[o + 1]!, z = p[o + 2]!;
  let best = nearestSkin(body, x, y, z, 1);
  // Over cloth that stands far off, the skin under it is further than one search reaches.
  if (best < 0 && body.far && radius !== -Infinity) best = nearestSkin(body, x, y, z, FAR_CELLS);
  if (best < 0) {
    // No skin close by: outside, unless a capsule holds the point (deep inside). Then look further.
    const deep = capsuleDepth(body, x, y, z);
    if (deep === null) return Infinity;
    best = nearestSkin(body, x, y, z, 3);
    if (best < 0) {
      if (radius !== -Infinity) {
        const [cx, cy, cz, push] = deep;
        p[o] = x + cx * push;
        p[o + 1] = y + cy * push;
        p[o + 2] = z + cz * push;
      }
      return -deep[3];
    }
  }
  // Along the nearest skin point's normal.
  const P = body.points;
  const N = body.normals;
  const i0 = near[0]!;
  let nx = N[i0 * 3]!, ny = N[i0 * 3 + 1]!, nz = N[i0 * 3 + 2]!;
  const gap = (x - P[i0 * 3]!) * nx + (y - P[i0 * 3 + 1]!) * ny + (z - P[i0 * 3 + 2]!) * nz;
  // Over a garment, the clearance counts from the cloth, not the skin.
  const C = body.clear;
  if (C && radius !== -Infinity) radius += C[i0]!;
  if (gap >= radius) return gap;
  let push = radius - gap;
  // In a crease (a near point on a surface facing another way, also too close): out along both normals,
  // or the point bounces from one side to the other.
  for (let k = 1; k < K; k++) {
    const i = near[k]!;
    if (i < 0) break;
    const mx = N[i * 3]!, my = N[i * 3 + 1]!, mz = N[i * 3 + 2]!;
    if (mx * nx + my * ny + mz * nz > 0.3) continue;
    // Concave only: each point outside the other's tangent plane (on a convex curve they are inside).
    const ex = P[i * 3]! - P[i0 * 3]!, ey = P[i * 3 + 1]! - P[i0 * 3 + 1]!, ez = P[i * 3 + 2]! - P[i0 * 3 + 2]!;
    if (ex * nx + ey * ny + ez * nz < 0.002 || -(ex * mx + ey * my + ez * mz) < 0.002) continue;
    const g = (x - P[i * 3]!) * mx + (y - P[i * 3 + 1]!) * my + (z - P[i * 3 + 2]!) * mz;
    const ri = C ? radius - C[i0]! + C[i]! : radius;
    if (g >= ri) break;
    let sx = nx + mx, sy = ny + my, sz = nz + mz;
    const sl = Math.hypot(sx, sy, sz);
    if (sl < 0.2) break;
    sx /= sl;
    sy /= sl;
    sz /= sl;
    // Far enough along the bisector to clear both surfaces.
    push = Math.max((radius - gap) / Math.max(0.3, sx * nx + sy * ny + sz * nz), (ri - g) / Math.max(0.3, sx * mx + sy * my + sz * mz));
    nx = sx;
    ny = sy;
    nz = sz;
    break;
  }
  p[o] = x + nx * push;
  p[o + 1] = y + ny * push;
  p[o + 2] = z + nz * push;
  return gap;
}

/** The K nearest skin points of the last search (index, squared distance), nearest first; -1 past the found ones (creases look past the first). */
const K = 8;
const near = new Int32Array(K);
const nearD = new Float64Array(K);

/** Finds the K nearest skin points within `cells` cells (into `near`); returns the nearest, or -1. */
function nearestSkin(body: PosedColliders, x: number, y: number, z: number, cells: number): number {
  const ix = Math.floor(x / CELL), iy = Math.floor(y / CELL), iz = Math.floor(z / CELL);
  near.fill(-1);
  nearD.fill((REACH * cells) ** 2);
  const P = body.points;
  for (let dx = -cells; dx <= cells; dx++)
    for (let dy = -cells; dy <= cells; dy++)
      for (let dz = -cells; dz <= cells; dz++) {
        const h = hash(ix + dx, iy + dy, iz + dz);
        for (let s = body.start[h]!, e = body.start[h + 1]!; s < e; s++) {
          const i = body.items[s]!;
          const qx = P[i * 3]! - x, qy = P[i * 3 + 1]! - y, qz = P[i * 3 + 2]! - z;
          const d = qx * qx + qy * qy + qz * qz;
          if (d >= nearD[K - 1]!) continue;
          // Hashed cells can repeat (collisions): skip a point already kept.
          let dup = false;
          for (let k = 0; k < K; k++) if (near[k] === i) dup = true;
          if (dup) continue;
          let k = K - 1;
          while (k > 0 && nearD[k - 1]! > d) {
            near[k] = near[k - 1]!;
            nearD[k] = nearD[k - 1]!;
            k--;
          }
          near[k] = i;
          nearD[k] = d;
        }
      }
  return near[0]!;
}

/** The deepest capsule holding a point: the unit direction out and the depth, or null. */
function capsuleDepth(body: PosedColliders, x: number, y: number, z: number): [number, number, number, number] | null {
  let out: [number, number, number, number] | null = null;
  const C = body.capsules;
  for (let c = 0; c < C.length; c += 8) {
    const ax = C[c]!, ay = C[c + 1]!, az = C[c + 2]!;
    const ex = C[c + 3]! - ax, ey = C[c + 4]! - ay, ez = C[c + 5]! - az;
    const len2 = ex * ex + ey * ey + ez * ez || 1e-12;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey + (z - az) * ez) / len2));
    const cx = x - (ax + ex * t), cy = y - (ay + ey * t), cz = z - (az + ez * t);
    const d = Math.hypot(cx, cy, cz);
    const r = C[c + 6]! + (C[c + 7]! - C[c + 6]!) * t;
    if (d >= r || (out && r - d <= out[3])) continue;
    out = d > 1e-6 ? [cx / d, cy / d, cz / d, r - d] : [0, 0, 1, r];
  }
  return out;
}

/** Furthest a garment's posed cloth is counted as covering the skin (m): beyond it, cloth hangs free. */
const COVER_MOST = 0.1;
/** The longer search under far-standing cloth (cells each way: at least 7.5 cm, as the capsule fallback looks). */
const FAR_CELLS = 3;
/** Skin points this close beside a cloth point's nearest share its cover (the points are ~1.1 cm apart). */
const COVER_SPREAD = 0.016;

/**
 * The cover as the garments are posed (Phase 14.5): `into` (one per skin
 * point, the rest cover to start with) raised wherever posed cloth (figure
 * space, n × 3) stands further off the skin, as a pleated pallu does across
 * the chest or a band lifted by a raised arm. Necklaces and hair then lie on
 * the cloth as it is, not on where it was fitted. Returns the most cover.
 */
export function coverPosed(body: PosedColliders, cloth: ArrayLike<number>, into: Float32Array, stride = 1): number {
  const P = body.points;
  const N = body.normals;
  let most = 0;
  for (let o = 0; o < cloth.length; o += 3 * stride) {
    const x = cloth[o]!, y = cloth[o + 1]!, z = cloth[o + 2]!;
    if (nearestSkin(body, x, y, z, 1) < 0 && nearestSkin(body, x, y, z, FAR_CELLS) < 0) continue;
    for (let k = 0; k < K; k++) {
      const i = near[k]!;
      if (i < 0 || (k > 0 && nearD[k]! > (COVER_SPREAD + Math.sqrt(nearD[0]!)) ** 2)) break;
      const gap = (x - P[i * 3]!) * N[i * 3]! + (y - P[i * 3 + 1]!) * N[i * 3 + 1]! + (z - P[i * 3 + 2]!) * N[i * 3 + 2]!;
      if (gap > into[i]! && gap < COVER_MOST) into[i] = gap;
      if (into[i]! > most) most = into[i]!;
    }
  }
  return most;
}

/** Cover beyond this needs the longer search (m): one search reaches REACH, less the clearance kept. */
export const FAR_COVER = REACH - 0.015;

/** The skin gap of a point (figure space), without moving it. */
export function gapPosed(body: PosedColliders, x: number, y: number, z: number): number {
  return pushOutPosed(body, new Float64Array([x, y, z]), 0, -Infinity);
}
