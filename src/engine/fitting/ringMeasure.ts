import { RING_COUNT, RING_STEP, type EarFit, type RingFit } from '../../data/assets/ringFits';

type V3 = [number, number, number];

/**
 * A ring fit from a cross-section of the skin (`points`: flat x, y, z on
 * the section, in the joint's frame): the skin's distance from `centre` per
 * angle (the nearest crossing in each sector: the limb itself, not a fold of
 * skin further out), gaps filled from their neighbours and lightly smoothed.
 */
export function measureRing(points: Float64Array, station: V3, axis: V3, ref: V3): RingFit {
  // Centred on the section itself (a bone runs off-centre in a limb): the middle of its extent across.
  const centre: V3 = [...station];
  if (points.length >= 9) {
    const n = points.length / 3;
    const lo: V3 = [Infinity, Infinity, Infinity];
    const hi: V3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k]!, points[i * 3 + k]!);
        hi[k] = Math.max(hi[k]!, points[i * 3 + k]!);
      }
    const mid: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    // Keep it on the station's plane.
    const off = (mid[0] - station[0]) * axis[0] + (mid[1] - station[1]) * axis[1] + (mid[2] - station[2]) * axis[2];
    for (let k = 0; k < 3; k++) centre[k] = mid[k]! - axis[k]! * off;
  }
  const side: V3 = [axis[1] * ref[2] - axis[2] * ref[1], axis[2] * ref[0] - axis[0] * ref[2], axis[0] * ref[1] - axis[1] * ref[0]];
  const best = new Array<number>(RING_COUNT).fill(Infinity);
  for (let i = 0; i + 2 < points.length; i += 3) {
    const d: V3 = [points[i]! - centre[0], points[i + 1]! - centre[1], points[i + 2]! - centre[2]];
    const x = d[0] * ref[0] + d[1] * ref[1] + d[2] * ref[2];
    const y = d[0] * side[0] + d[1] * side[1] + d[2] * side[2];
    const r = Math.hypot(x, y);
    const a = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
    const k = Math.round(a / RING_STEP) % RING_COUNT;
    if (r > 0.004) best[k] = Math.min(best[k]!, r);
  }
  // Fill empty sectors from the nearest filled ones on each side.
  const filled = best.map((r) => Number.isFinite(r));
  if (!filled.some(Boolean)) return { centre, axis, ref, radii: best.map(() => 0.05) };
  const radii = best.map((r, k) => {
    if (Number.isFinite(r)) return r;
    let a = k;
    let b = k;
    let da = 0;
    let db = 0;
    do {
      a = (a + RING_COUNT - 1) % RING_COUNT;
      da++;
    } while (!filled[a]);
    do {
      b = (b + 1) % RING_COUNT;
      db++;
    } while (!filled[b]);
    return (best[a]! * db + best[b]! * da) / (da + db);
  });
  const smooth = radii.map((r, k) => (radii[(k + RING_COUNT - 1) % RING_COUNT]! + 2 * r + radii[(k + 1) % RING_COUNT]!) / 4);
  const mm = (v: number) => Math.round(v * 10000) / 10000;
  return { centre: centre.map(mm) as V3, axis: axis.map(mm) as V3, ref: ref.map(mm) as V3, radii: smooth.map(mm) };
}

/**
 * The ear lobes from the head's skin (`headVerts`: flat, head frame): on each
 * side, the ear is the skin furthest out between the jaw and the brow; its
 * lobe is that ear's lowest point.
 */
export function measureEars(headVerts: Float64Array): EarFit {
  const lobe = (s: 1 | -1): V3 => {
    const ear: V3[] = [];
    for (let i = 0; i + 2 < headVerts.length; i += 3) {
      const x = headVerts[i]! * s;
      const y = headVerts[i + 1]!;
      const z = headVerts[i + 2]!;
      if (x > 0.05 && y > 0.02 && y < 0.15 && z > -0.06 && z < 0.06) ear.push([headVerts[i]!, y, z]);
    }
    if (!ear.length) return [0.07 * s, 0.05, 0];
    const out = Math.max(...ear.map((p) => p[0] * s));
    const outer = ear.filter((p) => p[0] * s > out - 0.022);
    const low = outer.reduce((a, b) => (b[1] < a[1] ? b : a));
    const mm = (v: number) => Math.round(v * 10000) / 10000;
    return low.map(mm) as V3;
  };
  return { L: lobe(1), R: lobe(-1) };
}
