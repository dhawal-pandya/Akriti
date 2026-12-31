import type { P3 } from './creatureRig';
import { BOVINE_FORE, BOVINE_HIND, BOVINE_TAIL, BOVINE_UNDERLINE, NECK_BASE, neck, spine } from './bull';
import { BULL_HEAD as H } from './bullRig';
import { capFlat, ell, one, smoothstep, type Shape } from './shapeKit';
import type { BovineKit } from './bullBuild';

/**
 * The water buffalo (Roadmap 2, Phase 14.5), Mahisha's form, on the bull's
 * skeleton and legs: no hump and no dewlap; a long, broad barrel, the back
 * straight from the withers to the hips; a thick neck carried low; a long
 * head with a broad, square muzzle; and its horns, swept out and back from
 * the top of the head in great flat crescents, as the wild buffalo's (the
 * arna) are and as the pandals model Mahisha's. Its skin a dark slate, the
 * hair sparse.
 */

const TRUNK: Shape[] = [
  // The barrel: longer, broader and deeper than the bull's, the belly hanging a little.
  { d: ell([0, 1.0, -0.02], [0.37, 0.39, 0.82]), k: 0.14, bones: spine },
  { d: ell([0, 0.86, 0.02], [0.33, 0.25, 0.5]), k: 0.15, bones: spine },
  // The back, straight from the withers to the hips.
  { d: ell([0, 1.29, -0.12], [0.23, 0.09, 0.74]), k: 0.12, bones: spine },
  // The withers: a low rise over the shoulders, not a hump.
  { d: ell([0, 1.36, 0.34], [0.18, 0.09, 0.2]), k: 0.1, bones: one('spine3') },
];

const NECK: Shape[] = [
  { d: capFlat(NECK_BASE, [0, 1.3, 0.92], 0.26, 0.16, 0.74), k: 0.14, bones: neck },
  { d: capFlat([0, 1.12, 0.52], [0, 1.2, 0.76], 0.28, 0.22, 0.94), k: 0.15, bones: neck },
  // A low crest, running into the withers.
  { d: capFlat([0, 1.33, 0.5], [0, 1.36, 0.86], 0.09, 0.07, 0.72), k: 0.1, bones: neck },
  // A short fold of skin under the throat, not a dewlap.
  { d: capFlat([0, 1.1, 0.98], [0, 0.94, 0.8], 0.07, 0.07, 0.4), k: 0.06, bones: neck },
];

const HEAD: Shape[] = [
  // A broad skull to carry the horns, the poll's boss between their roots.
  { d: H.ell([0.11, 0.01, 0], [0.15, 0.09, 0.15]), k: 0.07, bones: one('head') },
  { d: H.ell([0.0, 0.04, 0], [0.07, 0.06, 0.13]), k: 0.05, bones: one('head') },
  // The long, straight face, a broad square muzzle.
  { d: H.cap([0.11, 0.0, 0], [0.47, 0.0, 0], 0.115, 0.085), k: 0.07, bones: one('head') },
  { d: H.ell([0.2, -0.07, 0.075], [0.13, 0.09, 0.058], true), k: 0.06, bones: one('head') },
  { d: H.cap([0.13, -0.13, 0.06], [0.49, -0.085, 0.045], 0.048, 0.038, true), k: 0.05, bones: one('head') },
  { d: H.ell([0.535, -0.015, 0], [0.065, 0.1, 0.125]), k: 0.05, bones: one('head') },
  // The eyes' rims.
  { d: H.ell([0.2, 0.02, 0.11], [0.05, 0.045, 0.034], true), k: 0.04, bones: one('head') },
  // Carved: the wide nostrils, the mouth, the eyes' sockets.
  { d: H.ell([0.59, 0.02, 0.05], [0.016, 0.022, 0.016], true), k: 0.008, sub: true },
  { d: H.ell([0.555, -0.09, 0], [0.07, 0.006, 0.085]), k: 0.006, sub: true },
  { d: H.ell([0.2, 0.025, 0.121], [0.028, 0.028, 0.028], true), k: 0.01, sub: true },
];

export const BUFFALO_SHAPES: readonly Shape[] = [...TRUNK, ...BOVINE_UNDERLINE, ...BOVINE_HIND, ...BOVINE_FORE, ...NECK, ...HEAD, ...BOVINE_TAIL];

/** The box the buffalo's body lies in. */
export const BUFFALO_BOUNDS = { min: [-0.52, -0.06, -1.16] as P3, max: [0.52, 1.7, 1.5] as P3 };

export function buffaloEyes(): Array<{ centre: P3; radius: number }> {
  return [1, -1].map((s) => ({ centre: H.point(0.2, 0.025, 0.12 * s), radius: 0.027 }));
}

/** A horn's line through these offsets from its root (left side; m): out, back, then up and in at the tip. */
const HORN_LINE: P3[] = [
  [0, 0, 0],
  [0.17, 0.04, -0.08],
  [0.32, 0.1, -0.24],
  [0.37, 0.22, -0.42],
  [0.28, 0.36, -0.53],
];

/** A horn: a great crescent from the top of the head, out and back, the point turning up and in; thick at the root. */
export function buffaloHorn(s: number): { path: P3[]; radius: (t: number) => number } {
  const root = H.point(0.03, 0.035, 0.095 * s);
  const pts = HORN_LINE.map((p): P3 => [root[0] + p[0] * s, root[1] + p[1], root[2] + p[2]]);
  // Catmull-Rom through the line, so the crescent is smooth.
  const path: P3[] = [];
  const n = pts.length - 1;
  for (let i = 0; i <= 16; i++) {
    const u = (i / 16) * n;
    const k = Math.min(n - 1, Math.floor(u));
    const t = u - k;
    const p0 = pts[Math.max(0, k - 1)]!;
    const p1 = pts[k]!;
    const p2 = pts[k + 1]!;
    const p3 = pts[Math.min(n, k + 2)]!;
    const c = (a: number, b: number, cc: number, d: number) => 0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t * t + (-a + 3 * b - 3 * cc + d) * t * t * t);
    path.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1]), c(p0[2], p1[2], p2[2], p3[2])]);
  }
  return { path, radius: (t) => 0.072 * Math.pow(1 - t, 0.85) + 0.007 };
}

export const BUFFALO_KIT: BovineKit = {
  species: 'buffalo',
  shapes: BUFFALO_SHAPES,
  bounds: BUFFALO_BOUNDS,
  horn: buffaloHorn,
  hornCell: 0.006,
  eyes: buffaloEyes,
  // The stockings: the legs paler below the knees and hocks (a swamp buffalo's grey; on the black, barely).
  shade: (_x, y, _z, onHead) => smoothstep(0.46, 0.3, y) * (1 - onHead),
};
