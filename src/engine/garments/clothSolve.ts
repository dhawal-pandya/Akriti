import { poseColliders, pushOutPosed, type Colliders, type PosedColliders } from '../drape/bodyColliders';
import { invertAffine, transform, type Mat4, type SolveOptions } from '../drape/softChain';

/**
 * Hanging cloth (Roadmap 2, Phase 10): a sheet of points settled by
 * position-based dynamics against the posed body, like the soft chains
 * (hair, malas) and in the same worker.
 *
 * The body moves into its pose during the solve: the sheet starts hanging
 * from the figure at rest (a T-pose, legs straight) and the bones are
 * blended from rest to the pose over the first part of the solve, so a
 * rising thigh lifts the cloth onto the lap instead of starting inside it.
 * Then the sheet settles on the posed body and the floor.
 *
 * Deterministic: every solve starts from the sheet's rest shape, runs a
 * fixed number of steps in a fixed order and uses no randomness, so the same
 * pose always gives the same drape.
 */

export interface ClothSpec {
  /** Grid size: columns across, rows down (row 0 is the top). */
  cols: number;
  rows: number;
  /** Rest shape in the item's frame (cols × rows × 3, row by row). */
  rest: Float32Array;
  /** Pinned points (indices); their places come with each request. */
  pins: number[];
  /** Clearance kept from the skin, past any garment it covers (m). */
  radius: number;
  /** 0 (limp) … 1 (holds its rest folds): pleats keep their creases by this. */
  bend: number;
  /** A tube (a skirt): the last column is the first again, welded to it row by row. */
  seam?: boolean;
  /**
   * Further clearance for some points (m, one per point): a wrapped cloth's outer layer keeps this
   * much more room from the skin than the layer under it, so it lies over it.
   */
  clear?: Float32Array;
  /**
   * Cloth lying over cloth (a wrapped cloth's outer layer over its inner one): pairs of points (the
   * one over, the one under), each kept `gap` outside the cloth under it while they lie over one
   * another, so the layers do not pass through each other where no skin holds them apart.
   */
  over?: { pairs: Int32Array; gap: number };
  /** Pairs of points that are one (a dhoti's hem, front and back, joined between the legs). */
  joins?: Int32Array;
  /** A skirt: settled first, and the other hanging cloth lies over it (a pleat fan, a cloth's end). */
  base?: boolean;
}

export interface ClothRequest {
  id: string;
  /** Item frame → figure space (column-major 4×4). */
  toFigure: number[];
  /** The skeleton bone that carries the item frame (index into the skin matrices). */
  bone: number;
  spec: ClothSpec;
  /** The pinned points' places now, in the item frame (pins × 3). */
  pinned: Float32Array;
}

/** The posed body the cloth meets: colliders, bone matrices now and at rest, capsules, the floor. */
export interface ClothBody {
  colliders: Colliders;
  skin: ArrayLike<number>;
  capsules: Float32Array;
  /** A point on the floor (figure space); the floor faces against gravity. */
  floor: [number, number, number] | null;
  /** Skirts already settled, which this cloth lies over: each as it lay at every stage of the pose (`record`). */
  under?: { spec: ClothSpec; stages: Float64Array[] }[];
}

/**
 * Within this of the skin (m) a point is pushed out after every pass of the links, not only once a
 * step: cloth drawn taut over a limb (a skirt across the lap) is otherwise dragged into it by the
 * links between pushes, past where the skin is looked for, and falls through.
 */
const CONTACT = 0.04;
/** How often (in passes) those points are pushed out between the full pushes at the end of each step. */
const CONTACT_EVERY = 4;

/** Share of the steps spent moving from rest into the pose, and in how many stages. */
const MOVE = 0.6;
const STAGES = { fine: 24, full: 10, coarse: 4 };

/** Cloth over cloth: how far to the side (m) a point of the outer layer may be from its partner and still lie over it. */
const OVER_REACH = 0.05;

/** Friction of cloth on skin: how much sliding a push out of the skin can hold back (its share of the push). */
const GRIP = 0.8;

/** Pull per step at gravity 1, as for chains. */
const G = 0.0006;
const DAMPING = 0.92;

interface Link {
  a: number;
  b: number;
  rest: number;
  k: number;
}

function links(spec: ClothSpec): Link[] {
  const { cols, rows, rest } = spec;
  const out: Link[] = [];
  const add = (a: number, b: number, k: number) =>
    out.push({ a, b, k, rest: Math.hypot(rest[b * 3]! - rest[a * 3]!, rest[b * 3 + 1]! - rest[a * 3 + 1]!, rest[b * 3 + 2]! - rest[a * 3 + 2]!) });
  const id = (c: number, r: number) => r * cols + c;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      // Stretch (along and across), shear, then bend (every other point).
      if (c + 1 < cols) add(id(c, r), id(c + 1, r), 1);
      if (r + 1 < rows) add(id(c, r), id(c, r + 1), 1);
      if (c + 1 < cols && r + 1 < rows) {
        add(id(c, r), id(c + 1, r + 1), 0.5);
        add(id(c + 1, r), id(c, r + 1), 0.5);
      }
      if (spec.bend > 0) {
        if (c + 2 < cols) add(id(c, r), id(c + 2, r), spec.bend * 0.5);
        if (r + 2 < rows) add(id(c, r), id(c, r + 2), spec.bend * 0.5);
      }
    }
  // Round a tube, bending across the seam as well (the welded columns are one).
  if (spec.seam && spec.bend > 0 && cols > 3) for (let r = 0; r < rows; r++) add(id(cols - 2, r), id(1, r), spec.bend * 0.5);
  return out;
}

/** A tube's seam: each row's last point and first point are one, at their middle. */
function weld(p: Float64Array, cols: number, rows: number): void {
  for (let r = 0; r < rows; r++) {
    const a = r * cols * 3, b = (r * cols + cols - 1) * 3;
    for (let k = 0; k < 3; k++) p[a + k] = p[b + k] = (p[a + k]! + p[b + k]!) / 2;
  }
}

/** The cloth's normal at a point of its grid, from its neighbours across and down. */
function gridNormal(q: ArrayLike<number>, cols: number, rows: number, i: number, out: Float64Array | number[], o = 0): void {
  const c = i % cols, r = (i - c) / cols;
  const a = r * cols + Math.max(0, c - 1), b = r * cols + Math.min(cols - 1, c + 1);
  const u = Math.max(0, r - 1) * cols + c, d = Math.min(rows - 1, r + 1) * cols + c;
  const ax = q[b * 3]! - q[a * 3]!, ay = q[b * 3 + 1]! - q[a * 3 + 1]!, az = q[b * 3 + 2]! - q[a * 3 + 2]!;
  const dx = q[d * 3]! - q[u * 3]!, dy = q[d * 3 + 1]! - q[u * 3 + 1]!, dz = q[d * 3 + 2]! - q[u * 3 + 2]!;
  const nx = ay * dz - az * dy, ny = az * dx - ax * dz, nz = ax * dy - ay * dx;
  const l = Math.hypot(nx, ny, nz) || 1;
  out[o] = nx / l;
  out[o + 1] = ny / l;
  out[o + 2] = nz / l;
}

/**
 * A skirt as other hanging cloth meets it: its points (figure space) and each point's normal turned
 * away from the body (the way its top row faced, out from the hips, at rest).
 */
export interface UnderCloth {
  points: Float64Array;
  normals: Float64Array;
  /** Its bounds, widened by how far it is felt. */
  lo: [number, number, number];
  hi: [number, number, number];
}

/** How far (m) from a skirt's points cloth over it is kept out, and how far out. */
const UNDER_REACH = 0.05;
const UNDER_GAP = 0.008;
const UNDER_SIDE = 0.02;

export function underCloth(spec: ClothSpec, points: Float64Array): UnderCloth {
  const { cols, rows } = spec;
  const normals = new Float64Array(cols * rows * 3);
  const n0 = [0, 0, 0];
  for (let c = 0; c < cols; c++) {
    // Outward: as the top row faced at rest, away from the frame's upright axis (the hips).
    gridNormal(spec.rest, cols, rows, c, n0);
    const sign = n0[0]! * spec.rest[c * 3]! + n0[2]! * spec.rest[c * 3 + 2]! >= 0 ? 1 : -1;
    for (let r = 0; r < rows; r++) {
      const i = r * cols + c;
      gridNormal(points, cols, rows, i, normals, i * 3);
      for (let k = 0; k < 3; k++) normals[i * 3 + k] = normals[i * 3 + k]! * sign;
    }
  }
  const lo: [number, number, number] = [Infinity, Infinity, Infinity], hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < cols * rows; i++)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k]!, points[i * 3 + k]! - UNDER_REACH);
      hi[k] = Math.max(hi[k]!, points[i * 3 + k]! + UNDER_REACH);
    }
  return { points, normals, lo, hi };
}

/** Joined points: each pair at its middle. */
function join(p: Float64Array, pairs: Int32Array): void {
  for (let j = 0; j < pairs.length; j += 2) {
    const a = pairs[j]! * 3, b = pairs[j + 1]! * 3;
    for (let k = 0; k < 3; k++) p[a + k] = p[b + k] = (p[a + k]! + p[b + k]!) / 2;
  }
}

/** Settles one sheet; returns its points in figure space. */
export function solveCloth(req: ClothRequest, world: ClothBody | null, opts: SolveOptions & { full: boolean; fine?: boolean }, record?: Float64Array[]): Float64Array {
  const { spec } = req;
  const n = spec.cols * spec.rows;
  // The item frame relative to its bone, so it can ride the bone from rest into the pose.
  const skin = world?.skin;
  const bone = req.bone;
  const local = skin && bone >= 0 ? multiply(invertAffine(Array.from({ length: 16 }, (_, k) => skin[bone * 16 + k]!)), req.toFigure) : null;
  const rest = world?.colliders.input.rest;
  const frameAt = (t: number): Mat4 => {
    if (!local || !rest || !skin || t >= 1) return req.toFigure;
    return multiply(blend(rest, skin, bone, t), local);
  };

  const p = new Float64Array(n * 3);
  const start = frameAt(world ? 0 : 1);
  for (let i = 0; i < n; i++) transform(start, spec.rest[i * 3]!, spec.rest[i * 3 + 1]!, spec.rest[i * 3 + 2]!, p, i * 3);
  const pinPos = new Float64Array(spec.pins.length * 3);
  const placePins = (m: Mat4) => spec.pins.forEach((_, k) => transform(m, req.pinned[k * 3]!, req.pinned[k * 3 + 1]!, req.pinned[k * 3 + 2]!, pinPos, k * 3));
  placePins(start);
  const pinned = new Int32Array(n).fill(-1);
  spec.pins.forEach((index, k) => (pinned[index] = k));
  const prev = Float64Array.from(p);
  const bonds = links(spec);
  const inv = new Float64Array(n).map((_, i) => (pinned[i]! >= 0 ? 0 : 1));
  const acc = [0, 1, 2].map((k) => G * (opts.gravity[k]! + opts.wind[k]!));

  const pinAll = () => {
    for (let i = 0; i < n; i++) {
      const k = pinned[i]!;
      if (k < 0) continue;
      p[i * 3] = pinPos[k * 3]!;
      p[i * 3 + 1] = pinPos[k * 3 + 1]!;
      p[i * 3 + 2] = pinPos[k * 3 + 2]!;
    }
  };
  let body: PosedColliders | null = null;
  const floor = world?.floor ?? null;
  const up = [-opts.gravity[0], -opts.gravity[1], -opts.gravity[2]] as const;
  // Points near the skin at the last full push: pushed after every pass.
  const close = new Uint8Array(n);
  const extra = spec.clear ?? null;
  const mid = new Float64Array(3);
  // Skirts under this cloth: each free point near one is kept outside it, along its outward normal,
  // as the skirt lay at the same stage of the pose (so this cloth is never left behind it).
  let under: UnderCloth[] = [];
  const underAt = (k: number) =>
    (under = (world?.under ?? []).flatMap((u) => {
      // The skirt at this stage, or the nearest stage before it that was recorded.
      let j = Math.min(k, u.stages.length - 1);
      while (j > 0 && !u.stages[j]) j--;
      const at = u.stages[j];
      return at ? [underCloth(u.spec, at)] : [];
    }));
  const overCloth = (u: UnderCloth) => {
    const m = u.points.length / 3;
    for (let i = 0; i < n; i++) {
      if (!inv[i]) continue;
      const x = p[i * 3]!, y = p[i * 3 + 1]!, z = p[i * 3 + 2]!;
      if (x < u.lo[0] || y < u.lo[1] || z < u.lo[2] || x > u.hi[0] || y > u.hi[1] || z > u.hi[2]) continue;
      let best = -1;
      let bd = UNDER_REACH * UNDER_REACH;
      for (let j = 0; j < m; j++) {
        const dx = x - u.points[j * 3]!, dy = y - u.points[j * 3 + 1]!, dz = z - u.points[j * 3 + 2]!;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < bd) [bd, best] = [d, j];
      }
      if (best < 0) continue;
      const nx = u.normals[best * 3]!, ny = u.normals[best * 3 + 1]!, nz = u.normals[best * 3 + 2]!;
      const ex = x - u.points[best * 3]!, ey = y - u.points[best * 3 + 1]!, ez = z - u.points[best * 3 + 2]!;
      const out = ex * nx + ey * ny + ez * nz;
      if (out >= UNDER_GAP) continue;
      // Only where it lies over the skirt, not off to one side of it (where its normal says nothing).
      if (Math.hypot(ex - nx * out, ey - ny * out, ez - nz * out) > UNDER_SIDE) continue;
      p[i * 3] = x + nx * (UNDER_GAP - out);
      p[i * 3 + 1] = y + ny * (UNDER_GAP - out);
      p[i * 3 + 2] = z + nz * (UNDER_GAP - out);
    }
  };
  const collide = (all = true, friction = false) => {
    if (body)
      for (let i = 0; i < n; i++) {
        if (!inv[i] || (!all && !close[i])) continue;
        const o = i * 3;
        const x = p[o]!, y = p[o + 1]!, z = p[o + 2]!;
        const gap = pushOutPosed(body, p, o, spec.radius + (extra ? extra[i]! : 0));
        if (all) close[i] = gap < CONTACT ? 1 : 0;
        if (!friction) continue;
        // Friction on the skin (at the end of a step): of the step's move along the skin, as much is
        // undone as the push out allows, so cloth rests on a sloping thigh instead of sliding off.
        const nx = p[o]! - x, ny = p[o + 1]! - y, nz = p[o + 2]! - z;
        const depth = Math.hypot(nx, ny, nz);
        if (depth < 1e-9) continue;
        const mx = p[o]! - prev[o]!, my = p[o + 1]! - prev[o + 1]!, mz = p[o + 2]! - prev[o + 2]!;
        const along = (mx * nx + my * ny + mz * nz) / (depth * depth);
        const tx = mx - nx * along, ty = my - ny * along, tz = mz - nz * along;
        const slide = Math.hypot(tx, ty, tz);
        if (slide < 1e-12) continue;
        const undo = Math.min(1, (GRIP * depth) / slide);
        p[o] = p[o]! - tx * undo;
        p[o + 1] = p[o + 1]! - ty * undo;
        p[o + 2] = p[o + 2]! - tz * undo;
      }
    // Cloth drawn taut over a limb (a knee) rests on points either side of it, and the limb shows
    // through between them: each stretch of cloth between two points near the skin is lifted clear
    // at its middle too.
    if (body && all)
      for (const { a, b, k } of bonds) {
        if (k < 1 || !close[a] || !close[b] || (!inv[a] && !inv[b])) continue;
        for (let q = 0; q < 3; q++) mid[q] = (p[a * 3 + q]! + p[b * 3 + q]!) / 2;
        const x = mid[0]!, y = mid[1]!, z = mid[2]!;
        const r = spec.radius + (extra ? Math.max(extra[a]!, extra[b]!) : 0);
        if (pushOutPosed(body, mid, 0, r) >= r) continue;
        const dx = mid[0]! - x, dy = mid[1]! - y, dz = mid[2]! - z;
        for (const i of [a, b]) {
          if (!inv[i]) continue;
          p[i * 3] = p[i * 3]! + dx;
          p[i * 3 + 1] = p[i * 3 + 1]! + dy;
          p[i * 3 + 2] = p[i * 3 + 2]! + dz;
        }
      }
    if (all) for (const u of under) overCloth(u);
    if (floor)
      for (let i = 0; i < n; i++) {
        if (!inv[i]) continue;
        const h = (p[i * 3]! - floor[0]) * up[0] + (p[i * 3 + 1]! - floor[1]) * up[1] + (p[i * 3 + 2]! - floor[2]) * up[2] - spec.radius;
        if (h >= 0) continue;
        for (let k = 0; k < 3; k++) {
          p[i * 3 + k] = p[i * 3 + k]! - up[k]! * h;
          // Friction: cloth on the floor stays put.
          prev[i * 3 + k] = p[i * 3 + k]!;
        }
      }
  };

  // Layers: which way the cloth under each pair faces outward (its grid normal against the pair's
  // rest offset), and how far apart counts as lying over one another.
  const over = spec.over ?? null;
  const facing = over ? new Int8Array(over.pairs.length / 2) : null;
  const normalAt = (q: ArrayLike<number>, i: number, out: Float64Array) => gridNormal(q, spec.cols, spec.rows, i, out);
  const nrm = new Float64Array(3);
  if (over && facing)
    for (let k = 0; k < facing.length; k++) {
      const o = over.pairs[k * 2]!, u = over.pairs[k * 2 + 1]!;
      normalAt(spec.rest, u, nrm);
      const d = (spec.rest[o * 3]! - spec.rest[u * 3]!) * nrm[0]! + (spec.rest[o * 3 + 1]! - spec.rest[u * 3 + 1]!) * nrm[1]! + (spec.rest[o * 3 + 2]! - spec.rest[u * 3 + 2]!) * nrm[2]!;
      facing[k] = d >= 0 ? 1 : -1;
    }
  /** Keeps each point of the outer layer outside the cloth under it (half the correction each). */
  const layer = () => {
    if (!over || !facing) return;
    for (let k = 0; k < facing.length; k++) {
      const o = over.pairs[k * 2]!, u = over.pairs[k * 2 + 1]!;
      normalAt(p, u, nrm);
      const f = facing[k]!;
      const ex = p[o * 3]! - p[u * 3]!, ey = p[o * 3 + 1]! - p[u * 3 + 1]!, ez = p[o * 3 + 2]! - p[u * 3 + 2]!;
      const d = (ex * nrm[0]! + ey * nrm[1]! + ez * nrm[2]!) * f;
      if (d >= over.gap) continue;
      // Only while one lies over the other: slid apart (the front opening), they are free.
      const side = Math.hypot(ex - nrm[0]! * f * d, ey - nrm[1]! * f * d, ez - nrm[2]! * f * d);
      if (side > OVER_REACH) continue;
      const fix = (over.gap - d) * f;
      const wo = inv[o]!, wu = inv[u]!;
      if (wo + wu === 0) continue;
      for (let q = 0; q < 3; q++) {
        p[o * 3 + q] = p[o * 3 + q]! + (nrm[q]! * fix * wo) / (wo + wu);
        p[u * 3 + q] = p[u * 3 + q]! - (nrm[q]! * fix * wu) / (wo + wu);
      }
    }
  };

  // Stages: the body blended from rest into the pose, then the pose held while the sheet settles.
  const stages = world ? (opts.fine ? STAGES.fine : opts.full ? STAGES.full : STAGES.coarse) : 0;
  const moving = stages ? Math.floor(opts.steps * MOVE) : 0;
  const stageOf = (step: number) => (step < moving ? Math.floor((step / moving) * stages) + 1 : stages + 1);
  let stage = -1;
  const enter = (k: number) => {
    stage = k;
    const t = Math.min(1, k / Math.max(1, stages));
    if (record && k > 0) record[k - 1] = p.slice();
    underAt(k);
    if (world) body = poseColliders(world.colliders, t >= 1 ? world.skin : blendAll(world.colliders.input.rest, world.skin, t), t >= 1 ? world.capsules : new Float32Array(0));
    placePins(frameAt(t));
    // The body has moved: which points are near it now.
    if (body) collide();
  };
  enter(world ? 0 : 1);
  pinAll();
  collide();
  prev.set(p);
  for (let step = 0; step < opts.steps; step++) {
    if (world && stageOf(step) !== stage) enter(stageOf(step));
    for (let i = 0; i < n; i++) {
      if (!inv[i]) continue;
      for (let k = 0; k < 3; k++) {
        const v = (p[i * 3 + k]! - prev[i * 3 + k]!) * DAMPING;
        prev[i * 3 + k] = p[i * 3 + k]!;
        p[i * 3 + k] = p[i * 3 + k]! + v + acc[k]!;
      }
    }
    for (let it = 0; it < opts.iterations; it++) {
      for (const { a, b, rest, k } of bonds) {
        const wa = inv[a]!, wb = inv[b]!;
        if (wa + wb === 0) continue;
        const dx = p[b * 3]! - p[a * 3]!, dy = p[b * 3 + 1]! - p[a * 3 + 1]!, dz = p[b * 3 + 2]! - p[a * 3 + 2]!;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
        const c = ((d - rest) / d / (wa + wb)) * k;
        p[a * 3] = p[a * 3]! + dx * c * wa;
        p[a * 3 + 1] = p[a * 3 + 1]! + dy * c * wa;
        p[a * 3 + 2] = p[a * 3 + 2]! + dz * c * wa;
        p[b * 3] = p[b * 3]! - dx * c * wb;
        p[b * 3 + 1] = p[b * 3 + 1]! - dy * c * wb;
        p[b * 3 + 2] = p[b * 3 + 2]! - dz * c * wb;
      }
      if (spec.seam) weld(p, spec.cols, spec.rows);
      if (spec.joins) join(p, spec.joins);
      layer();
      pinAll();
      if (it === opts.iterations - 1) collide(true, true);
      else if ((it + 1) % CONTACT_EVERY === 0) collide(false);
    }
  }
  for (let k = 0; k < 3; k++) {
    layer();
    collide();
  }
  if (record) record[Math.max(0, stage)] = p.slice();
  return p;
}

// ---- bones between rest and pose ---------------------------------------------

/** a × b (column-major 4×4). */
function multiply(a: ArrayLike<number>, b: ArrayLike<number>): Float64Array {
  const out = new Float64Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + r]! * b[c * 4 + k]!;
      out[c * 4 + r] = sum;
    }
  return out;
}

type Q = [number, number, number, number];

function quatOf(m: ArrayLike<number>, o: number, s: number): Q {
  const m00 = m[o]! / s, m10 = m[o + 1]! / s, m20 = m[o + 2]! / s;
  const m01 = m[o + 4]! / s, m11 = m[o + 5]! / s, m21 = m[o + 6]! / s;
  const m02 = m[o + 8]! / s, m12 = m[o + 9]! / s, m22 = m[o + 10]! / s;
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const k = 0.5 / Math.sqrt(tr + 1);
    return [(m21 - m12) * k, (m02 - m20) * k, (m10 - m01) * k, 0.25 / k];
  }
  if (m00 > m11 && m00 > m22) {
    const k = 2 * Math.sqrt(1 + m00 - m11 - m22);
    return [0.25 * k, (m01 + m10) / k, (m02 + m20) / k, (m21 - m12) / k];
  }
  if (m11 > m22) {
    const k = 2 * Math.sqrt(1 + m11 - m00 - m22);
    return [(m01 + m10) / k, 0.25 * k, (m12 + m21) / k, (m02 - m20) / k];
  }
  const k = 2 * Math.sqrt(1 + m22 - m00 - m11);
  return [(m02 + m20) / k, (m12 + m21) / k, 0.25 * k, (m10 - m01) / k];
}

function slerp(a: Q, b: Q, t: number): Q {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const bb: Q = d < 0 ? [-b[0], -b[1], -b[2], -b[3]] : b;
  d = Math.abs(d);
  if (d > 0.9995) {
    const q = a.map((v, i) => v + (bb[i]! - v) * t) as Q;
    const l = Math.hypot(...q) || 1;
    return q.map((v) => v / l) as Q;
  }
  const th = Math.acos(d);
  const sa = Math.sin((1 - t) * th) / Math.sin(th);
  const sb = Math.sin(t * th) / Math.sin(th);
  return a.map((v, i) => v * sa + bb[i]! * sb) as Q;
}

/** One bone's matrix `t` of the way from rest to the pose (rotation slerped, place and size blended). */
function blend(rest: ArrayLike<number>, pose: ArrayLike<number>, b: number, t: number, out = new Float64Array(16), o = 0): Float64Array {
  const ro = b * 16;
  const sa = Math.hypot(rest[ro]!, rest[ro + 1]!, rest[ro + 2]!) || 1;
  const sb = Math.hypot(pose[ro]!, pose[ro + 1]!, pose[ro + 2]!) || 1;
  const s = sa + (sb - sa) * t;
  const [x, y, z, w] = slerp(quatOf(rest, ro, sa), quatOf(pose, ro, sb), t);
  out[o] = (1 - 2 * (y * y + z * z)) * s;
  out[o + 1] = 2 * (x * y + z * w) * s;
  out[o + 2] = 2 * (x * z - y * w) * s;
  out[o + 3] = 0;
  out[o + 4] = 2 * (x * y - z * w) * s;
  out[o + 5] = (1 - 2 * (x * x + z * z)) * s;
  out[o + 6] = 2 * (y * z + x * w) * s;
  out[o + 7] = 0;
  out[o + 8] = 2 * (x * z + y * w) * s;
  out[o + 9] = 2 * (y * z - x * w) * s;
  out[o + 10] = (1 - 2 * (x * x + y * y)) * s;
  out[o + 11] = 0;
  for (let k = 12; k < 15; k++) out[o + k] = rest[ro + k]! + (pose[ro + k]! - rest[ro + k]!) * t;
  out[o + 15] = 1;
  return out;
}

/** Every bone `t` of the way from rest to the pose. */
function blendAll(rest: ArrayLike<number>, pose: ArrayLike<number>, t: number): Float64Array {
  const out = new Float64Array(pose.length);
  for (let b = 0; b < pose.length / 16; b++) blend(rest, pose, b, t, out, b * 16);
  return out;
}
