import { minimise } from '../posing/minimise';
import type { V3 } from './fitInput';

/** The shaft a hand's Grip shape closes round (radius, metres). */
export const GRIP_SHAFT = 0.014;

export interface HandPoints {
  grip: V3;
  palm: V3;
  tip: V3;
}

const r4 = (v: number) => Math.round(v * 10000) / 10000 + 0;

/**
 * The left hand's reference points (hand frame): `palm` and `tip` as measured;
 * `grip`, the axis of the 14 mm shaft the closed Grip holds (the shaft runs
 * along the hand frame's Z): the axis the palm and every finger phalanx touch
 * without entering, as the Grip shape was solved for. Its Z (along the shaft)
 * is the middle of the fingers' width.
 */
export function measureHandPoints(hand: { palm: V3; tip: V3; grip: Record<string, Float64Array> }): HandPoints {
  const groups = Object.entries(hand.grip).filter(([g]) => g !== 'thumb1' && g !== 'thumb2');
  // Palm, every finger phalanx and the thumb tip touch the shaft (the finger roots less firmly).
  const weight = (g: string) => (g === 'thumb3' ? 0.5 : g.endsWith('1') ? 0.6 : 1);
  const cost = (x: number[]) => {
    let c = 0;
    for (const [g, a] of groups) {
      let min = Infinity;
      for (let i = 0; i < a.length; i += 3) {
        const d = Math.hypot(a[i]! - x[0]!, a[i + 1]! - x[1]!);
        if (d < GRIP_SHAFT) c += ((GRIP_SHAFT - d) * 1000) ** 2;
        if (d < min) min = d;
      }
      c += weight(g) * ((min - GRIP_SHAFT) * 1000) ** 2;
    }
    return c;
  };
  // Start inside the fist: the middle of the palm and the curled fingers.
  let sx = 0;
  let sy = 0;
  let n = 0;
  const zs: number[] = [];
  for (const [g, a] of groups) {
    if (g.startsWith('thumb')) continue;
    for (let i = 0; i < a.length; i += 3) {
      sx += a[i]!;
      sy += a[i + 1]!;
      zs.push(a[i + 2]!);
      n++;
    }
  }
  const start = [sx / n, sy / n];
  const bounds: [number, number][] = [
    [start[0]! - 0.06, start[0]! + 0.06],
    [start[1]! - 0.06, start[1]! + 0.06],
  ];
  let best = start;
  for (let k = 0; k < 3; k++) best = minimise(cost, best, bounds, 400);
  return {
    grip: [r4(best[0]!), r4(best[1]!), r4((Math.min(...zs) + Math.max(...zs)) / 2)],
    palm: hand.palm.map(r4) as V3,
    tip: hand.tip.map(r4) as V3,
  };
}
