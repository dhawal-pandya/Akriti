import { gapPosed, type PosedColliders } from '../drape/bodyColliders';

/**
 * Fitted cloth gives way (Roadmap 2, Phase 10). A fitted garment follows its
 * own skin, so another part of the body can come through it: a hand resting
 * on the hip, a calf folded against the thigh when kneeling, the belly over
 * a cross-legged lap. Where that happens the cloth is pressed back towards
 * its own skin (never closer than 2 mm), just outside the part pressing on
 * it, as cloth is pressed under a hand. Solved with each drape, in the drape
 * worker; the result is an offset per vertex, added before skinning.
 */

/** What the worker keeps of a fitted garment (sent once per build). */
export interface FittedShape {
  key: string;
  /** The skin's bind matrix and each bone's inverse bind matrix (column-major; B × 16): it is posed as the GPU poses it. */
  bind: number[];
  boneInverses: Float32Array;
  /** Bind-space places of the cloth and of each vertex's own skin point (n × 3). */
  pos: Float32Array;
  skin: Float32Array;
  bones: Uint16Array;
  weights: Float32Array;
  /** The morph deltas the garment carries (each n × 3), in the order of `influences`. */
  morphPos: Float32Array[];
}

export interface YieldRequest {
  /** The garment on the figure. */
  id: string;
  /** Its shape, as sent. */
  key: string;
  /** The garment's morph influences now (sculpt). */
  influences: number[];
}

/** The closest pressed cloth comes to its own skin (m). */
const FLOOR = 0.002;
/** Clear of the part pressing on it (m). */
const CLEAR = 0.001;

/**
 * The offsets (bind space, n × 3) that move each vertex of the garment out of
 * any other part of the posed body, or null when nothing presses on it.
 * `skin`: the bones as posed (figure space, B × 16); `body`: the posed colliders.
 */
export function yieldFitted(shape: FittedShape, influences: readonly number[], skin: ArrayLike<number>, body: PosedColliders): Float32Array | null {
  const B = skin.length / 16;
  // Each bone's skinning matrix: posed × inverse bind.
  const D = new Float64Array(B * 16);
  const R = shape.boneInverses;
  for (let b = 0; b < B; b++) {
    const o = b * 16;
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += skin[o + k * 4 + r]! * R[o + c * 4 + k]!;
        D[o + c * 4 + r] = s;
      }
  }
  const T = shape.bind;
  const n = shape.pos.length / 3;
  const out = new Float32Array(n * 3);
  let moved = false;
  const M = new Float64Array(12);
  const q = [0, 0, 0];
  const c = [0, 0, 0];
  const sk = [0, 0, 0];
  const at = [0, 0, 0];
  // The bind matrix, then the blended skinning matrix.
  const place = (src: Float32Array, i: number, into: number[]) => {
    let x = src[i * 3]!, y = src[i * 3 + 1]!, z = src[i * 3 + 2]!;
    for (let m = 0; m < influences.length; m++) {
      const w = influences[m]!;
      if (!w) continue;
      const d = shape.morphPos[m]!;
      x += w * d[i * 3]!;
      y += w * d[i * 3 + 1]!;
      z += w * d[i * 3 + 2]!;
    }
    q[0] = T[0]! * x + T[4]! * y + T[8]! * z + T[12]!;
    q[1] = T[1]! * x + T[5]! * y + T[9]! * z + T[13]!;
    q[2] = T[2]! * x + T[6]! * y + T[10]! * z + T[14]!;
    for (let r = 0; r < 3; r++) into[r] = M[r]! * q[0]! + M[3 + r]! * q[1]! + M[6 + r]! * q[2]! + M[9 + r]!;
  };
  for (let i = 0; i < n; i++) {
    M.fill(0);
    for (let k = 0; k < 4; k++) {
      const w = shape.weights[i * 4 + k]!;
      if (!w) continue;
      const o = shape.bones[i * 4 + k]! * 16;
      for (let col = 0; col < 4; col++) for (let r = 0; r < 3; r++) M[col * 3 + r] = M[col * 3 + r]! + w * D[o + col * 4 + r]!;
    }
    place(shape.pos, i, c);
    if (gapPosed(body, c[0]!, c[1]!, c[2]!) >= -CLEAR) continue;
    place(shape.skin, i, sk);
    const dx = sk[0]! - c[0]!, dy = sk[1]! - c[1]!, dz = sk[2]! - c[2]!;
    const len = Math.hypot(dx, dy, dz);
    if (len <= FLOOR) continue;
    const reach = 1 - FLOOR / len;
    // The first place towards the skin that is clear of the part: coarse steps, then halving.
    const clear = (t: number) => {
      at[0] = c[0]! + dx * t;
      at[1] = c[1]! + dy * t;
      at[2] = c[2]! + dz * t;
      return gapPosed(body, at[0]!, at[1]!, at[2]!) >= CLEAR;
    };
    let hi = -1;
    for (let s = 1; s <= 6; s++)
      if (clear((reach * s) / 6)) {
        hi = (reach * s) / 6;
        break;
      }
    if (hi < 0) continue;
    let lo = hi - reach / 6;
    for (let k = 0; k < 5; k++) {
      const mid = (lo + hi) / 2;
      if (clear(mid)) hi = mid;
      else lo = mid;
    }
    // The move, figure space → bind space (the blended skinning matrix's inverse, then the bind matrix's).
    const v = [dx * hi, dy * hi, dz * hi];
    const r = solve3(M, v);
    const b = solve3([T[0]!, T[1]!, T[2]!, T[4]!, T[5]!, T[6]!, T[8]!, T[9]!, T[10]!], r);
    out.set(b, i * 3);
    moved = true;
  }
  return moved ? out : null;
}

/** The garment's points as drawn (figure space, n × 3): morphed, given way by `push` (bind space), then skinned. */
export function posedFitted(shape: FittedShape, influences: readonly number[], skin: ArrayLike<number>, push?: Float32Array | null): Float32Array {
  const B = skin.length / 16;
  const D = new Float64Array(B * 16);
  for (let b = 0; b < B; b++) {
    const o = b * 16;
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += skin[o + k * 4 + r]! * shape.boneInverses[o + c * 4 + k]!;
        D[o + c * 4 + r] = s;
      }
  }
  const T = shape.bind;
  const n = shape.pos.length / 3;
  const out = new Float32Array(n * 3);
  const M = new Float64Array(12);
  for (let i = 0; i < n; i++) {
    M.fill(0);
    for (let k = 0; k < 4; k++) {
      const w = shape.weights[i * 4 + k]!;
      if (!w) continue;
      const o = shape.bones[i * 4 + k]! * 16;
      for (let col = 0; col < 4; col++) for (let r = 0; r < 3; r++) M[col * 3 + r] = M[col * 3 + r]! + w * D[o + col * 4 + r]!;
    }
    let x = shape.pos[i * 3]! + (push?.[i * 3] ?? 0), y = shape.pos[i * 3 + 1]! + (push?.[i * 3 + 1] ?? 0), z = shape.pos[i * 3 + 2]! + (push?.[i * 3 + 2] ?? 0);
    for (let m = 0; m < influences.length; m++) {
      const w = influences[m]!;
      if (!w) continue;
      const d = shape.morphPos[m]!;
      x += w * d[i * 3]!;
      y += w * d[i * 3 + 1]!;
      z += w * d[i * 3 + 2]!;
    }
    const qx = T[0]! * x + T[4]! * y + T[8]! * z + T[12]!;
    const qy = T[1]! * x + T[5]! * y + T[9]! * z + T[13]!;
    const qz = T[2]! * x + T[6]! * y + T[10]! * z + T[14]!;
    for (let r = 0; r < 3; r++) out[i * 3 + r] = M[r]! * qx + M[3 + r]! * qy + M[6 + r]! * qz + M[9 + r]!;
  }
  return out;
}

/** Solves m x = v for a 3×3 m (column-major, its first 9 entries). */
function solve3(m: ArrayLike<number>, v: number[]): number[] {
  const a = m[0]!, b = m[3]!, c = m[6]!;
  const d = m[1]!, e = m[4]!, f = m[7]!;
  const g = m[2]!, h = m[5]!, k = m[8]!;
  const det = a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g);
  if (Math.abs(det) < 1e-12) return [0, 0, 0];
  const x = v[0]!, y = v[1]!, z = v[2]!;
  return [
    ((e * k - f * h) * x - (b * k - c * h) * y + (b * f - c * e) * z) / det,
    (-(d * k - f * g) * x + (a * k - c * g) * y - (a * f - c * d) * z) / det,
    ((d * h - e * g) * x - (a * h - b * g) * y + (a * e - b * d) * z) / det,
  ];
}
