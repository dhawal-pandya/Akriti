import { TORSO_COLS, TORSO_STEP, type TorsoFit } from '../../data/assets/torsoFits';

/**
 * Measures the torso for skin marks and scars (see `data/assets/torsoFits.ts`):
 * from a vertical axis through the chest, a ray out every TORSO_STEP degrees
 * in rows of height, keeping the nearest skin.
 */

const round = (v: number) => Math.round(v * 10000) / 10000 + 0;

/** `tris`: the torso's skin triangles, 9 numbers each, spine3 frame, chest units. `from`, `to`: the heights to cover. */
export function measureTorso(tris: Float64Array, from: number, to: number, rowStep = 0.012): TorsoFit {
  // The axis: midway through the chest's depth at spine3's height, on the middle line.
  let zMin = Infinity;
  let zMax = -Infinity;
  for (let i = 0; i < tris.length; i += 3) {
    if (Math.abs(tris[i]!) < 0.02 && Math.abs(tris[i + 1]!) < 0.02) {
      zMin = Math.min(zMin, tris[i + 2]!);
      zMax = Math.max(zMax, tris[i + 2]!);
    }
  }
  const axisZ = Number.isFinite(zMin) ? (zMin + zMax) / 2 : 0;
  const rows = Math.max(2, Math.round((to - from) / rowStep) + 1);
  const radii: number[] = [];
  for (let r = 0; r < rows; r++) {
    const y = from + r * rowStep;
    // The triangles this row's plane crosses.
    const near: number[] = [];
    for (let t = 0; t + 8 < tris.length; t += 9) {
      const ys = [tris[t + 1]!, tris[t + 4]!, tris[t + 7]!];
      if (Math.min(...ys) <= y && Math.max(...ys) >= y) near.push(t);
    }
    for (let c = 0; c < TORSO_COLS; c++) {
      const a = (c * TORSO_STEP * Math.PI) / 180;
      const dx = Math.sin(a);
      const dz = Math.cos(a);
      // Nearest crossing of the horizontal ray with the row's triangles (their cut through the plane).
      let best = Infinity;
      for (const t of near) {
        const pts: [number, number][] = [];
        for (let e = 0; e < 3; e++) {
          const p = t + e * 3;
          const q = t + ((e + 1) % 3) * 3;
          const ya = tris[p + 1]! - y;
          const yb = tris[q + 1]! - y;
          if ((ya < 0) === (yb < 0) && ya !== 0) continue;
          const f = ya === yb ? 0 : ya / (ya - yb);
          pts.push([tris[p]! + (tris[q]! - tris[p]!) * f, tris[p + 2]! + (tris[q + 2]! - tris[p + 2]!) * f - axisZ]);
        }
        if (pts.length < 2) continue;
        const [p0, p1] = pts as [[number, number], [number, number]];
        // Ray (0,0) + s (dx, dz) against the segment p0 → p1.
        const ex = p1[0] - p0[0];
        const ez = p1[1] - p0[1];
        const den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-12) continue;
        const s = (p0[0] * ez - p0[1] * ex) / den;
        const u = (p0[0] * dz - p0[1] * dx) / den;
        if (s > 0.01 && u >= 0 && u <= 1 && s < best) best = s;
      }
      radii.push(best === Infinity ? NaN : best);
    }
  }
  // Gaps take their neighbours' average.
  const get = (r: number, c: number) => (r < 0 || r >= rows ? NaN : radii[r * TORSO_COLS + ((c + TORSO_COLS) % TORSO_COLS)]!);
  for (let pass = 0; pass < 30 && radii.some(Number.isNaN); pass++) {
    const next = [...radii];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < TORSO_COLS; c++) {
        if (!Number.isNaN(get(r, c))) continue;
        const n = [get(r - 1, c), get(r + 1, c), get(r, c - 1), get(r, c + 1)].filter((v) => !Number.isNaN(v));
        if (n.length) next[r * TORSO_COLS + c] = n.reduce((s, v) => s + v, 0) / n.length;
      }
    radii.splice(0, radii.length, ...next);
  }
  return { axisZ: round(axisZ), bottom: round(from), rowStep, rows, radii: radii.map(round) };
}
