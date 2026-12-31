import { capsule, ellipsoid } from '../geometry/sdfMesh';
import type { BoneWeights, P3 } from './creatureRig';

/**
 * The pieces a creature's body is summed from (Phase 14): smooth shapes, each
 * the mass of a muscle or the line of a bone, and the bones that carry it.
 * Shared by every species (horse.ts, lion.ts, bull.ts, elephant.ts).
 */

/** One of the shapes summed into a body. */
export interface Shape {
  /** Signed distance (m), negative inside. */
  d: (x: number, y: number, z: number) => number;
  /** How widely it blends into what came before (m). */
  k: number;
  /** Carved out of the body rather than added. */
  sub?: boolean;
  /** The bones carrying it at a point (added shapes only). */
  bones?: (x: number, y: number, z: number) => BoneWeights;
}

export type Stops = ReadonlyArray<readonly [string, number]>;

/** Shares between bones along a line: each bone's share peaks at its stop and falls off linearly to the next. */
export function tent(v: number, stops: Stops): BoneWeights {
  if (v <= stops[0]![1]) return [[stops[0]![0], 1]];
  for (let i = 0; i < stops.length - 1; i++) {
    const [a, va] = stops[i]!;
    const [b, vb] = stops[i + 1]!;
    if (v <= vb) {
      const t = (v - va) / (vb - va);
      return [
        [a, 1 - t],
        [b, t],
      ];
    }
  }
  return [[stops[stops.length - 1]![0], 1]];
}

/** Shares along a line from `a` to `b` (the stops in fractions of it). */
export function alongLine(a: P3, b: P3, stops: Stops): (x: number, y: number, z: number) => BoneWeights {
  const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l2 = dot(d, d);
  return (x, y, z) => tent(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l2, stops);
}

/** Shares along a polyline (a trunk, a tail): the stops in metres along it from its start. */
export function alongPath(path: readonly P3[], stops: Stops): (x: number, y: number, z: number) => BoneWeights {
  const lengths = [0];
  for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1], path[i]![2] - path[i - 1]![2]));
  return (x, y, z) => {
    let best = Infinity;
    let at = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i]!;
      const b = path[i + 1]!;
      const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const l2 = dot(d, d) || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l2));
      const q: P3 = [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t];
      const dist = Math.hypot(x - q[0], y - q[1], z - q[2]);
      if (dist < best) {
        best = dist;
        at = lengths[i]! + t * (lengths[i + 1]! - lengths[i]!);
      }
    }
    return tent(at, stops);
  };
}

export const one = (id: string) => () => [[id, 1]] as BoneWeights;
/** The bone of a side pair on the point's side (`thigh` → `thigh.L` for x ≥ 0). */
export const side = (base: string) => (x: number) => [[`${base}.${x >= 0 ? 'L' : 'R'}`, 1]] as BoneWeights;
/** Shared between two bones of the point's side. */
export const shared =
  (a: string, b: string, share = 0.5) =>
  (x: number) => {
    const s = x >= 0 ? 'L' : 'R';
    return [
      [`${a}.${s}`, 1 - share],
      [`${b}.${s}`, share],
    ] as BoneWeights;
  };
/** Shared between a centre bone and a side bone of the point's side. */
export const withSide =
  (centre: string, base: string, share = 0.5) =>
  (x: number) =>
    [
      [centre, 1 - share],
      [`${base}.${x >= 0 ? 'L' : 'R'}`, share],
    ] as BoneWeights;

/**
 * Graded down a limb: all `upper` above `top`, all `lower` below `bottom`,
 * blended between (so the skin bends at a joint instead of tearing). A name
 * ending in `.` is a side bone of the point's side (`thigh.` → `thigh.L`);
 * any other is a centre bone (`pelvis`).
 */
export const graded =
  (upper: string, lower: string, top: number, bottom: number) =>
  (x: number, y: number): BoneWeights => {
    const s = x >= 0 ? 'L' : 'R';
    const id = (b: string) => (b.endsWith('.') ? `${b}${s}` : b);
    const t = smoothstep(top, bottom, y);
    return [
      [id(upper), 1 - t],
      [id(lower), t],
    ];
  };

/** A capsule mirrored to both sides (given for the left). */
export const capS = (a: P3, b: P3, ra: number, rb = ra) => (x: number, y: number, z: number) => capsule(Math.abs(x), y, z, a, b, ra, rb);
export const cap = (a: P3, b: P3, ra: number, rb = ra) => (x: number, y: number, z: number) => capsule(x, y, z, a, b, ra, rb);
/** An ellipsoid mirrored to both sides (given for the left). */
export const ellS = (c: P3, r: P3) => (x: number, y: number, z: number) => ellipsoid(Math.abs(x), y, z, c, r);
export const ell = (c: P3, r: P3) => (x: number, y: number, z: number) => ellipsoid(x, y, z, c, r);
/** A capsule narrower across (x) than it is deep: a neck. */
export const capFlat = (a: P3, b: P3, ra: number, rb: number, across: number) => (x: number, y: number, z: number) => capsule(x / across, y, z, a, b, ra, rb) * Math.min(1, across * 1.25);

/** A point on the smooth curve through `path` (uniform Catmull-Rom, its ends held), `t` from 0 to 1. */
export function onCurve(path: readonly P3[], t: number): P3 {
  const n = path.length - 1;
  const u = Math.max(0, Math.min(1, t)) * n;
  const i = Math.min(n - 1, Math.floor(u));
  const f = u - i;
  const p0 = path[Math.max(0, i - 1)]!;
  const p1 = path[i]!;
  const p2 = path[i + 1]!;
  const p3 = path[Math.min(n, i + 2)]!;
  const f2 = f * f;
  const f3 = f2 * f;
  return [0, 1, 2].map((k) => 0.5 * (2 * p1[k]! + (-p0[k]! + p2[k]!) * f + (2 * p0[k]! - 5 * p1[k]! + 4 * p2[k]! - p3[k]!) * f2 + (-p0[k]! + 3 * p1[k]! - 3 * p2[k]! + p3[k]!) * f3)) as P3;
}

/**
 * A smooth tube along the curve through `path` (a tail, a horn, a trunk), its
 * radius `radius(t)` from root (0) to tip (1): the distance to the curve's
 * nearest point less the radius there, so it bends and tapers without a
 * ridge or a ripple. Far from it the distance is its box's, so it costs
 * little where it is not.
 */
export function tube(path: readonly P3[], radius: (t: number) => number, samples = 64): (x: number, y: number, z: number) => number {
  const pts = Array.from({ length: samples + 1 }, (_, i) => onCurve(path, i / samples));
  const rs = pts.map((_, i) => radius(i / samples));
  const pad = Math.max(...rs);
  const lo = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]!)) - pad);
  const hi = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k]!)) + pad);
  return (x, y, z) => {
    const ox = Math.max(lo[0]! - x, 0, x - hi[0]!);
    const oy = Math.max(lo[1]! - y, 0, y - hi[1]!);
    const oz = Math.max(lo[2]! - z, 0, z - hi[2]!);
    const box = Math.hypot(ox, oy, oz);
    // Only well clear of it: nearer, a shape blended with it must see its true distance, or the blend leaves a seam.
    if (box > 0.3) return box;
    let best = Infinity;
    let d = Infinity;
    for (let i = 0; i < samples; i++) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      const ex = b[0] - a[0];
      const ey = b[1] - a[1];
      const ez = b[2] - a[2];
      const px = x - a[0];
      const py = y - a[1];
      const pz = z - a[2];
      const h = Math.max(0, Math.min(1, (px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez)));
      const qx = px - ex * h;
      const qy = py - ey * h;
      const qz = pz - ez * h;
      const dist = qx * qx + qy * qy + qz * qz;
      if (dist < best) {
        best = dist;
        d = Math.sqrt(dist) - (rs[i]! + (rs[i + 1]! - rs[i]!) * h);
      }
    }
    return d;
  };
}

/** A cone cut flat at both ends, from a circle of radius ra round a to one of rb round b (exact distance). */
export function cappedCone(px: number, py: number, pz: number, a: P3, b: P3, ra: number, rb: number): number {
  const bax = b[0] - a[0];
  const bay = b[1] - a[1];
  const baz = b[2] - a[2];
  const pax = px - a[0];
  const pay = py - a[1];
  const paz = pz - a[2];
  const rba = rb - ra;
  const baba = bax * bax + bay * bay + baz * baz;
  const papa = pax * pax + pay * pay + paz * paz;
  const paba = (pax * bax + pay * bay + paz * baz) / baba;
  const x = Math.sqrt(Math.max(0, papa - paba * paba * baba));
  const cax = Math.max(0, x - (paba < 0.5 ? ra : rb));
  const cay = Math.abs(paba - 0.5) - 0.5;
  const k = rba * rba + baba;
  const f = Math.max(0, Math.min(1, (rba * (x - ra) + paba * baba) / k));
  const cbx = x - ra - f * rba;
  const cby = paba - f;
  const s = cbx < 0 && cay < 0 ? -1 : 1;
  return s * Math.sqrt(Math.min(cax * cax + cay * cay * baba, cbx * cbx + cby * cby * baba));
}

/**
 * A head's own frame: `a` along the head from the poll towards the muzzle, `b`
 * to the face's front (up, for a level head), `c` to the creature's left.
 */
export interface HeadFrame {
  poll: P3;
  U: P3;
  F: P3;
  point: (a: number, b: number, c: number) => P3;
  local: (x: number, y: number, z: number) => P3;
  ell: (c: P3, r: P3, mirrored?: boolean) => (x: number, y: number, z: number) => number;
  cap: (p: P3, q: P3, ra: number, rb: number, mirrored?: boolean) => (x: number, y: number, z: number) => number;
}

/** The head's frame from the poll to the muzzle (both on the mid-line). */
export function headFrame(poll: P3, muzzle: P3): HeadFrame {
  const U = norm([muzzle[0] - poll[0], muzzle[1] - poll[1], muzzle[2] - poll[2]]);
  const F: P3 = [0, U[2], -U[1]];
  const point = (a: number, b: number, c: number): P3 => [poll[0] + a * U[0] + b * F[0] + c, poll[1] + a * U[1] + b * F[1], poll[2] + a * U[2] + b * F[2]];
  const local = (x: number, y: number, z: number): P3 => {
    const px = x - poll[0];
    const py = y - poll[1];
    const pz = z - poll[2];
    return [px * U[0] + py * U[1] + pz * U[2], px * F[0] + py * F[1] + pz * F[2], x];
  };
  return {
    poll,
    U,
    F,
    point,
    local,
    ell: (c, r, mirrored = false) => (x, y, z) => {
      const [a, b, cc] = local(x, y, z);
      return ellipsoid(a, b, mirrored ? Math.abs(cc) : cc, c, r);
    },
    cap: (p, q, ra, rb, mirrored = false) => (x, y, z) => {
      const [a, b, cc] = local(x, y, z);
      return capsule(a, b, mirrored ? Math.abs(cc) : cc, p, q, ra, rb);
    },
  };
}

export function norm(v: P3): P3 {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

export function dot(a: P3, b: P3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
