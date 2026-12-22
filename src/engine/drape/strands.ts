import type { HairParams } from '../../types/figure';
import { pushOutPosed, type PosedColliders } from './bodyColliders';
import type { StrandLayout } from './hairGuides';
import { invertAffine, keepOffFace, transform, type FaceZone, type Mat4 } from './softChain';

/**
 * Drawn strands grown between settled guides (Phase 5.8). Each strand starts
 * at its own root and follows the weighted average of its three nearest
 * guides, fanned out by volume, waved, curled and, for a few, lifted into
 * flyaways. Strands are drawn finer than the guides (a smooth curve through
 * them, about 1.5 cm a segment), so no segment cuts across a shoulder that
 * the guide points only touch. All in figure space, so every point can be
 * kept out of the posed body. Deterministic: the layout's random numbers are
 * fixed per style.
 */

export interface StrandInput {
  layout: StrandLayout;
  params: Required<HairParams>;
  /** Hanging length (metres), for the wave and curl periods. */
  length: number;
  tieIndex: number;
  /** Head centre in the item frame (flyaways lift away from it). */
  centre: [number, number, number];
  /** Drawn segments per guide segment. */
  subdiv: number;
  /** Keep-out zone in front of the face (item frame), or null. */
  face: FaceZone | null;
  /** x of the parting (item frame): strands keep to their side of it round the face. */
  partX: number;
}

/** Points per drawn strand for guides of `n` points. */
export const strandPoints = (n: number, subdiv: number) => (n - 1) * subdiv + 1;

/** Strand points in figure space: count × strandPoints × 3. */
export function growStrands(input: StrandInput, guides: Float64Array[], toFigure: Mat4, body: PosedColliders | null): Float64Array {
  const { layout, params, length, tieIndex, subdiv } = input;
  const n = guides[0]!.length / 3;
  const m = strandPoints(n, subdiv);
  const out = new Float64Array(layout.count * m * 3);
  const root = new Float64Array(3);
  const centre = new Float64Array(3);
  transform(toFigure, input.centre[0], input.centre[1], input.centre[2], centre, 0);
  const toItem = input.face ? invertAffine(toFigure) : null;
  const G = new Float64Array(n * 3);
  const C = new Float64Array(m * 3);
  const S = new Float64Array(m * 3);
  const tied = tieIndex > 0;
  const tieAt = tieIndex * subdiv;
  for (let s = 0; s < layout.count; s++) {
    G.fill(0);
    for (let j = 0; j < 3; j++) {
      const g = guides[layout.guides[s * 3 + j]!]!;
      const w = layout.weights[s * 3 + j]!;
      for (let i = 0; i < n * 3; i++) G[i] = G[i]! + g[i]! * w;
    }
    // A smooth curve through the averaged guide (Catmull–Rom).
    for (let j = 0; j < m; j++) {
      const u = j / subdiv;
      const k = Math.min(n - 2, Math.floor(u));
      const f = u - k;
      const a = Math.max(0, k - 1), b = k, c = k + 1, d = Math.min(n - 1, k + 2);
      const f2 = f * f, f3 = f2 * f;
      for (let x = 0; x < 3; x++) {
        const p0 = G[a * 3 + x]!, p1 = G[b * 3 + x]!, p2 = G[c * 3 + x]!, p3 = G[d * 3 + x]!;
        C[j * 3 + x] = 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (-p0 + 3 * p1 - 3 * p2 + p3) * f3);
      }
    }
    const rx = layout.roots[s * 3]!, ry = layout.roots[s * 3 + 1]!, rz = layout.roots[s * 3 + 2]!;
    transform(toFigure, rx, ry, rz, root, 0);
    const side = rx >= input.partX ? 1 : -1;
    const dx = root[0]! - C[0]!;
    const dy = root[1]! - C[1]!;
    const dz = root[2]! - C[2]!;
    const phase = layout.rand[s * 3]! * Math.PI * 2;
    const fly = layout.rand[s * 3 + 1]! < params.flyaways * 0.35 ? 0.5 + layout.rand[s * 3 + 1]! : 0;
    // A ponytail's strands gather into a bundle round the tie, then spread a little below it.
    const bx = Math.cos(phase) * 0.014 * layout.rand[s * 3 + 2]!;
    const bz = Math.sin(phase) * 0.014 * layout.rand[s * 3 + 2]!;
    for (let k = 0; k < m; k++) {
      const t = k / (m - 1);
      const o = (s * m + k) * 3;
      const fan = tied ? (k <= tieAt ? 1 - k / tieAt : 0) : 1 + params.volume * 2.5 * t;
      let x = C[k * 3]! + dx * fan;
      let y = C[k * 3 + 1]! + dy * fan;
      let z = C[k * 3 + 2]! + dz * fan;
      if (tied && k > tieAt) {
        const spread = 1 + (2 + params.volume * 4) * ((k - tieAt) / (m - 1 - tieAt));
        x += bx * spread;
        z += bz * spread;
      }
      if (k > 0) {
        // A frame across the strand.
        const a = Math.max(0, k - 1);
        const b = Math.min(m - 1, k + 1);
        let tx = C[b * 3]! - C[a * 3]!;
        let ty = C[b * 3 + 1]! - C[a * 3 + 1]!;
        let tz = C[b * 3 + 2]! - C[a * 3 + 2]!;
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl;
        ty /= tl;
        tz /= tl;
        // A = T × ref, B = T × A.
        const [qx, qy, qz] = Math.abs(ty) < 0.9 ? [0, 1, 0] : [1, 0, 0];
        let ax = ty * qz - tz * qy;
        let ay = tz * qx - tx * qz;
        let az = tx * qy - ty * qx;
        const al = Math.hypot(ax, ay, az) || 1;
        ax /= al;
        ay /= al;
        az /= al;
        const bxx = ty * az - tz * ay;
        const byy = tz * ax - tx * az;
        const bzz = tx * ay - ty * ax;
        const arc = t * length;
        const ramp = Math.sqrt(t);
        const wave = params.wave * 0.022 * ramp * Math.sin((arc / 0.11) * Math.PI * 2 + phase);
        // Curls: a helix round the strand, wider and tighter as curl rises.
        const curlAmp = params.curl * 0.02 * ramp;
        const turn = (arc / (0.018 + 0.05 * (1 - params.curl))) * Math.PI * 2 + phase;
        x += ax * (wave + curlAmp * Math.cos(turn)) + bxx * curlAmp * Math.sin(turn);
        y += ay * (wave + curlAmp * Math.cos(turn)) + byy * curlAmp * Math.sin(turn);
        z += az * (wave + curlAmp * Math.cos(turn)) + bzz * curlAmp * Math.sin(turn);
        if (fly) {
          const ox = x - centre[0]!;
          const oy = y - centre[1]!;
          const oz = z - centre[2]!;
          const ol = Math.hypot(ox, oy, oz) || 1;
          const f = fly * 0.06 * t * t;
          x += (ox / ol) * f;
          y += (oy / ol) * f;
          z += (oz / ol) * f;
        }
      }
      out[o] = x;
      out[o + 1] = y;
      out[o + 2] = z;
      if (k > 0 && input.face && toItem) keepOffFace(input.face, side, toItem, toFigure, out, o);
      // Repeated: where two surfaces meet (head and neck, neck and shoulders) one push can land in the other.
      if (body) for (let pass = 0; pass < 4 && pushOutPosed(body, out, o, 0.003) < 0.0025; pass++);
    }
    // Smooth out the kinks single pushes leave, then keep the smoothed strand clear again.
    if (body || input.face) {
      const base = s * m * 3;
      for (let k = 1; k < m - 1; k++) {
        const o = base + k * 3;
        for (let x = 0; x < 3; x++) S[k * 3 + x] = 0.5 * out[o + x]! + 0.25 * (out[o - 3 + x]! + out[o + 3 + x]!);
      }
      for (let k = 1; k < m - 1; k++) {
        const o = base + k * 3;
        out[o] = S[k * 3]!;
        out[o + 1] = S[k * 3 + 1]!;
        out[o + 2] = S[k * 3 + 2]!;
        if (input.face && toItem) keepOffFace(input.face, side, toItem, toFigure, out, o);
        if (body) for (let pass = 0; pass < 4 && pushOutPosed(body, out, o, 0.003) < 0.0025; pass++);
      }
    }
  }
  return out;
}
