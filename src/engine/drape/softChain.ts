import { pushOutPosed, type PosedColliders } from './bodyColliders';

/**
 * Soft chains (Phase 5.8): strands, garlands and ropes as point chains
 * settled by position-based dynamics against the posed body.
 *
 * Deterministic by construction: every solve starts from the chain's rest
 * shape carried into the current pose (never from a previous result), runs a
 * fixed number of steps in a fixed order, and uses no randomness. The same
 * body, pose, wind and item always give the same drape.
 */

export type Mat4 = ArrayLike<number>;

/** A point fixed to a frame: the item's own frame (`item`) or a joint's (`joint:<id>`). */
export interface SoftPin {
  index: number;
  frame: string;
  local: [number, number, number];
}

export interface SoftChainSpec {
  /** Rest shape in the item's frame, n × 3. */
  rest: Float32Array;
  closed: boolean;
  /** Clearance kept from the skin (metres). */
  radius: number;
  /** 0 (limp) … 1 (holds its rest bends). */
  bend: number;
  pins: SoftPin[];
  /** Points pulled towards their rest place in the item frame, each solver iteration (0…1). */
  hold?: { index: number; weight: number }[];
  /** Fraction of gravity countered (1: floats; Nataraja's flying locks). */
  lift?: number;
  /** Push away from the item frame's origin, as a fraction of gravity. */
  spread?: number;
  /** Start from the straight line between the first and last pins instead of the rest shape. */
  betweenPins?: boolean;
  /** Item-frame pins are first moved out of the posed skin (hair roots, garlands on the shoulders). */
  pinsOutside?: boolean;
  /** Hair: kept out of the space in front of the face, to this side (+1: the figure's left). */
  face?: FaceZone;
  side?: 1 | -1;
}

/**
 * The space in front of the face, in the head's item frame: hair that would
 * fall into it goes round the face to the side instead (hair falls past the
 * face, not over it). |x| < halfWidth, bottom < y < top, z > front.
 */
export interface FaceZone {
  halfWidth: number;
  top: number;
  bottom: number;
  front: number;
}

const _q = new Float64Array(3);
/** Moves the point at `p[o..]` (figure space) sideways out of the face zone. */
export function keepOffFace(face: FaceZone, side: number, toItem: Mat4, toFigure: Mat4, p: Float64Array | Float32Array, o: number): void {
  transform(toItem, p[o]!, p[o + 1]!, p[o + 2]!, _q, 0);
  const x = _q[0]!, y = _q[1]!, z = _q[2]!;
  if (z <= face.front || y >= face.top || y <= face.bottom || Math.abs(x) >= face.halfWidth) return;
  transform(toFigure, side * face.halfWidth, y, z, p, o);
}

export interface SolveOptions {
  /** Unit gravity direction in figure space. */
  gravity: [number, number, number];
  /** Wind in figure space, as a fraction of gravity's pull. */
  wind: [number, number, number];
  steps: number;
  iterations: number;
}

export const FULL: Pick<SolveOptions, 'steps' | 'iterations'> = { steps: 220, iterations: 8 };
export const COARSE: Pick<SolveOptions, 'steps' | 'iterations'> = { steps: 60, iterations: 4 };
/** For publishing (Roadmap 2, Phase 10): settled more finely, about five times the work of FULL. */
export const FINE: Pick<SolveOptions, 'steps' | 'iterations'> = { steps: 600, iterations: 16 };

/** Pull per step at gravity 1 (the fitters' value: settles a chain in a few hundred steps). */
const G = 0.0006;
const DAMPING = 0.9;

export const transform = (m: Mat4, x: number, y: number, z: number, out: Float64Array | Float32Array, o: number) => {
  out[o] = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!;
  out[o + 1] = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!;
  out[o + 2] = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!;
};

/** Inverse of an affine matrix with uniform scale (column-major). */
export function invertAffine(m: Mat4): Float64Array {
  const s2 = m[0]! * m[0]! + m[1]! * m[1]! + m[2]! * m[2]!;
  const out = new Float64Array(16);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out[c * 4 + r] = m[r * 4 + c]! / s2;
  for (let r = 0; r < 3; r++) out[12 + r] = -(out[r]! * m[12]! + out[4 + r]! * m[13]! + out[8 + r]! * m[14]!);
  out[15] = 1;
  return out;
}

/**
 * Settles one chain. `toFigure` carries the item frame into figure space;
 * `frames` holds the joints' matrices for joint pins. Returns the settled
 * points in figure space (n × 3).
 */
export function solveChain(spec: SoftChainSpec, toFigure: Mat4, frames: Record<string, Mat4>, body: PosedColliders | null, opts: SolveOptions): Float64Array {
  const n = spec.rest.length / 3;
  const p = new Float64Array(n * 3);
  const restFig = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) transform(toFigure, spec.rest[i * 3]!, spec.rest[i * 3 + 1]!, spec.rest[i * 3 + 2]!, restFig, i * 3);
  // Pinned positions.
  const pinPos = new Float64Array(spec.pins.length * 3);
  spec.pins.forEach((pin, k) => {
    const m = pin.frame === 'item' ? toFigure : frames[pin.frame.replace(/^joint:/, '')] ?? toFigure;
    transform(m, pin.local[0], pin.local[1], pin.local[2], pinPos, k * 3);
  });
  if (body && spec.pinsOutside)
    spec.pins.forEach((pin, k) => {
      if (pin.frame === 'item') for (let pass = 0; pass < 3; pass++) pushOutPosed(body, pinPos, k * 3, Math.min(spec.radius, 0.003));
    });
  const pinned = new Int32Array(n).fill(-1);
  spec.pins.forEach((pin, k) => (pinned[pin.index] = k));

  // Segment and bend lengths from the rest shape.
  const segs = spec.closed ? n : n - 1;
  const len = new Float64Array(segs);
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % n;
    len[i] = Math.hypot(spec.rest[j * 3]! - spec.rest[i * 3]!, spec.rest[j * 3 + 1]! - spec.rest[i * 3 + 1]!, spec.rest[j * 3 + 2]! - spec.rest[i * 3 + 2]!);
  }
  const bends = spec.bend > 0 ? (spec.closed ? n : n - 2) : 0;
  const bendLen = new Float64Array(Math.max(0, bends));
  for (let i = 0; i < bends; i++) {
    const j = (i + 2) % n;
    bendLen[i] = Math.hypot(spec.rest[j * 3]! - spec.rest[i * 3]!, spec.rest[j * 3 + 1]! - spec.rest[i * 3 + 1]!, spec.rest[j * 3 + 2]! - spec.rest[i * 3 + 2]!);
  }

  if (spec.betweenPins && spec.pins.length >= 2) {
    // A sagging line between the first and last pins.
    const a = spec.pins[0]!;
    const b = spec.pins[spec.pins.length - 1]!;
    const ia = spec.pins.indexOf(a) * 3;
    const ib = spec.pins.indexOf(b) * 3;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const sag = 4 * t * (1 - t) * 0.15;
      for (let k = 0; k < 3; k++) p[i * 3 + k] = pinPos[ia + k]! * (1 - t) + pinPos[ib + k]! * t - opts.gravity[k]! * sag;
    }
  } else p.set(restFig);
  const prev = Float64Array.from(p);

  const lift = 1 - (spec.lift ?? 0);
  const acc = [0, 1, 2].map((k) => G * (opts.gravity[k]! * lift + opts.wind[k]!));
  const spread = (spec.spread ?? 0) * G;
  const centre = new Float64Array(3);
  transform(toFigure, 0, 0, 0, centre, 0);
  const bendK = spec.bend * 0.5;
  const toItem = spec.face ? invertAffine(toFigure) : null;
  const side = spec.side ?? 1;
  const offFace = () => {
    if (!spec.face || !toItem) return;
    for (let i = 0; i < n; i++) if (pinned[i]! < 0) keepOffFace(spec.face, side, toItem, toFigure, p, i * 3);
  };

  const pinAll = () => {
    for (let i = 0; i < n; i++) {
      const k = pinned[i]!;
      if (k < 0) continue;
      p[i * 3] = pinPos[k * 3]!;
      p[i * 3 + 1] = pinPos[k * 3 + 1]!;
      p[i * 3 + 2] = pinPos[k * 3 + 2]!;
    }
  };
  const distance = (i: number, j: number, rest: number, k: number) => {
    const dx = p[j * 3]! - p[i * 3]!;
    const dy = p[j * 3 + 1]! - p[i * 3 + 1]!;
    const dz = p[j * 3 + 2]! - p[i * 3 + 2]!;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
    const wi = pinned[i]! >= 0 ? 0 : 1;
    const wj = pinned[j]! >= 0 ? 0 : 1;
    if (wi + wj === 0) return;
    const c = ((d - rest) / d) * k;
    const fi = (wi / (wi + wj)) * c;
    const fj = (wj / (wi + wj)) * c;
    p[i * 3] = p[i * 3]! + dx * fi;
    p[i * 3 + 1] = p[i * 3 + 1]! + dy * fi;
    p[i * 3 + 2] = p[i * 3 + 2]! + dz * fi;
    p[j * 3] = p[j * 3]! - dx * fj;
    p[j * 3 + 1] = p[j * 3 + 1]! - dy * fj;
    p[j * 3 + 2] = p[j * 3 + 2]! - dz * fj;
  };

  pinAll();
  for (let step = 0; step < opts.steps; step++) {
    for (let i = 0; i < n; i++) {
      if (pinned[i]! >= 0) continue;
      for (let k = 0; k < 3; k++) {
        const v = (p[i * 3 + k]! - prev[i * 3 + k]!) * DAMPING;
        prev[i * 3 + k] = p[i * 3 + k]!;
        p[i * 3 + k] = p[i * 3 + k]! + v + acc[k]!;
      }
      if (spread) {
        const dx = p[i * 3]! - centre[0]!;
        const dy = p[i * 3 + 1]! - centre[1]!;
        const dz = p[i * 3 + 2]! - centre[2]!;
        const d = Math.hypot(dx, dy, dz) || 1;
        p[i * 3] = p[i * 3]! + (dx / d) * spread;
        p[i * 3 + 1] = p[i * 3 + 1]! + (dy / d) * spread;
        p[i * 3 + 2] = p[i * 3 + 2]! + (dz / d) * spread;
      }
    }
    for (let it = 0; it < opts.iterations; it++) {
      for (let i = 0; i < segs; i++) distance(i, (i + 1) % n, len[i]!, 1);
      for (let i = 0; i < bends; i++) distance(i, (i + 2) % n, bendLen[i]!, bendK);
      if (spec.hold)
        for (const { index, weight } of spec.hold)
          for (let k = 0; k < 3; k++) p[index * 3 + k] = p[index * 3 + k]! + (restFig[index * 3 + k]! - p[index * 3 + k]!) * weight;
      pinAll();
      // Collision on the last pass of each step (the skin lookups are the cost).
      if (it === opts.iterations - 1) {
        offFace();
        if (body) for (let i = 0; i < n; i++) if (pinned[i]! < 0) pushOutPosed(body, p, i * 3, spec.radius);
      }
    }
  }
  // Final collision passes: whatever the last constraints reintroduced.
  offFace();
  if (body) for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) if (pinned[i]! < 0) pushOutPosed(body, p, i * 3, spec.radius);
  return p;
}

/** Points from figure space back into the item's frame. */
export function toItemFrame(points: Float64Array, toFigure: Mat4): Float32Array {
  const inv = invertAffine(toFigure);
  const out = new Float32Array(points.length);
  for (let i = 0; i < points.length; i += 3) transform(inv, points[i]!, points[i + 1]!, points[i + 2]!, out, i);
  return out;
}
