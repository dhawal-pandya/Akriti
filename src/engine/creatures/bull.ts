import { ellipsoid, smax } from '../geometry/sdfMesh';
import type { P3 } from './creatureRig';
import { BULL_EAR_LENGTH, BULL_FRONT_HOOF_Z, BULL_FRONT_X as FX, BULL_HEAD as H, BULL_HIND_HOOF_Z, BULL_HIND_X as HX, BULL_POLL, BULL_TAIL } from './bullRig';
import { alongLine, alongPath, cap, capFlat, capS, ell, ellS, one, shared, side, onCurve, tent, tube, withSide, graded, smoothstep, type Shape, type Stops } from './shapeKit';

/**
 * The bull (Roadmap 2, Phase 14), Nandi, on a zebu bull's build, heavily
 * muscled: a deep, broad body; the hump, a mass of muscle over the shoulders
 * leaning back; the dewlap, a fold of skin hanging from the chin down the
 * neck to the brisket; a long face with a broad forehead; drooping ears;
 * cloven hooves with their dewclaws behind.
 */

const SPINE: Stops = [
  ['pelvis', -0.66],
  ['spine1', -0.32],
  ['spine2', 0.0],
  ['spine3', 0.34],
];
export const spine = (_x: number, _y: number, z: number) => tent(z, SPINE);

export const NECK_BASE: P3 = [0, 1.1, 0.6];
export const neck = alongLine(NECK_BASE, BULL_POLL, [
  ['spine3', -0.05],
  ['neck1', 0.22],
  ['neck2', 0.62],
  ['head', 0.98],
]);

const tailBones = alongPath(BULL_TAIL, [
  ['pelvis', -0.05],
  ['tail1', 0.11],
  ['tail2', 0.37],
  ['tail3', 0.66],
  ['tail4', 0.92],
]);

/** The dewclaws: two small horny knobs behind each fetlock, painted as hoof. */
export const BULL_DEWCLAWS: readonly P3[] = [
  [FX + 0.022, 0.115, 0.57 - 0.056],
  [FX - 0.022, 0.115, 0.57 - 0.056],
  [HX + 0.022, 0.115, -0.76 - 0.056],
  [HX - 0.022, 0.115, -0.76 - 0.056],
];

/** A cloven hoof: two claws, flat on the ground, the cleft between them; the dewclaws behind the fetlock. */
function clovenFoot(cannon: string, pastern: string, hoofBone: string, hx: number, zc: number, fetlockZ: number): Shape[] {
  return [
    { d: ellS([hx, 0.15, fetlockZ], [0.052, 0.054, 0.057]), k: 0.03, bones: shared(cannon, pastern, 0.5) },
    { d: capS([hx, 0.145, fetlockZ + 0.004], [hx, 0.07, zc - 0.02], 0.038, 0.04), k: 0.03, bones: side(pastern) },
    { d: ellS([hx + 0.022, 0.115, fetlockZ - 0.056], [0.012, 0.014, 0.015]), k: 0.01, bones: side(pastern) },
    { d: ellS([hx - 0.022, 0.115, fetlockZ - 0.056], [0.012, 0.014, 0.015]), k: 0.01, bones: side(pastern) },
    ...[hx - 0.026, hx + 0.026].map((cx) => ({
      d: (x: number, y: number, z: number) => smax(ellipsoid(Math.abs(x), y, z, [cx, 0.035, zc + 0.012], [0.03, 0.047, 0.068]), -y, 0.003),
      k: 0.012,
      bones: side(hoofBone),
    })),
    // The cleft.
    { d: ellS([hx, 0.03, zc + 0.03], [0.0035, 0.06, 0.07]), k: 0.004, sub: true },
  ];
}

// --- the trunk: long, deep and broad, a bull in his prime, the underline straight ---
const TRUNK: Shape[] = [
  { d: ell([0, 1.04, 0.0], [0.33, 0.37, 0.78]), k: 0.14, bones: spine },
  { d: ell([0, 0.92, 0.05], [0.3, 0.22, 0.45]), k: 0.15, bones: spine },
  { d: ell([0, 1.3, -0.15], [0.22, 0.1, 0.66]), k: 0.12, bones: spine },
];

const HUMP: Shape[] = [
  // The hump over the withers: a lump standing up, rounded on top, leaning back a little.
  { d: ell([0, 1.47, 0.4], [0.14, 0.15, 0.18]), k: 0.08, bones: one('spine3') },
  { d: ell([0, 1.56, 0.36], [0.12, 0.1, 0.13]), k: 0.07, bones: one('spine3') },
];

/** The brisket and the sheath (the buffalo's too). */
export const BOVINE_UNDERLINE: Shape[] = [
  // The brisket, deep between the forelegs.
  { d: ell([0, 0.88, 0.58], [0.24, 0.28, 0.24]), k: 0.12, bones: one('spine3') },
  // The sheath under the belly.
  { d: ell([0, 0.67, 0.14], [0.04, 0.06, 0.12]), k: 0.07, bones: one('spine2') },
];

/** The hindquarters and hind legs (the buffalo's too, on the same skeleton). */
export const BOVINE_HIND: Shape[] = [
  // --- the hindquarters: long, the hooks and pins showing, the rump sloping a little ---
  { d: ell([0, 1.27, -0.74], [0.25, 0.16, 0.28]), k: 0.12, bones: one('pelvis') },
  { d: ellS([0.23, 1.29, -0.54], [0.07, 0.065, 0.07]), k: 0.08, bones: one('pelvis') },
  { d: ellS([0.1, 1.3, -0.96], [0.055, 0.065, 0.055]), k: 0.06, bones: one('pelvis') },
  // The thigh, the round of the quarters and the hamstrings: heavy muscle, the hip's skin shared with the pelvis.
  { d: capS([0.19, 1.14, -0.72], [0.21, 0.84, -0.54], 0.15, 0.11), k: 0.16, bones: graded('pelvis', 'thigh.', 1.22, 0.98) },
  { d: ellS([0.2, 1.04, -0.8], [0.1, 0.18, 0.15]), k: 0.12, bones: graded('pelvis', 'thigh.', 1.2, 0.98) },
  // The hamstrings: from the pin bone down the back of the thigh in one sweep to the point of the hock.
  { d: capS([0.13, 1.2, -0.92], [0.16, 0.74, -0.86], 0.115, 0.065), k: 0.12, bones: graded('pelvis', 'thigh.', 1.24, 1.02) },
  { d: capS([0.16, 0.8, -0.86], [HX, 0.53, -0.88], 0.05, 0.03), k: 0.08, bones: graded('thigh.', 'shin.', 0.82, 0.68) },
  // The stifle, and the flank's fold of skin from the belly to it.
  { d: ellS([0.21, 0.8, -0.47], [0.075, 0.08, 0.07]), k: 0.08, bones: graded('thigh.', 'shin.', 0.88, 0.76) },
  { d: capS([0.17, 0.86, -0.26], [0.2, 0.83, -0.44], 0.06, 0.06), k: 0.1, bones: (x, _y, z) => withSide('spine1', 'shin', smoothstep(-0.28, -0.44, z) * 0.7)(x) },
  // The gaskin: a heavy muscle sloping back from the stifle to the hock.
  { d: capS([0.2, 0.84, -0.56], [HX, 0.56, -0.79], 0.11, 0.06), k: 0.12, bones: graded('thigh.', 'shin.', 0.86, 0.74) },
  { d: ellS([HX, 0.5, -0.82], [0.05, 0.06, 0.056]), k: 0.04, bones: shared('shin', 'hindCannon') },
  { d: capS([HX, 0.48, -0.81], [HX, 0.17, -0.76], 0.046, 0.042), k: 0.04, bones: side('hindCannon') },
  ...clovenFoot('hindCannon', 'hindPastern', 'hindHoof', HX, BULL_HIND_HOOF_Z, -0.76),
];

/** The forehand and forelegs (the buffalo's too). */
export const BOVINE_FORE: Shape[] = [
  // --- the forehand ---
  { d: capS([0.16, 1.32, 0.4], [0.21, 1.02, 0.72], 0.13, 0.12), k: 0.18, bones: side('scapula') },
  // The muscle over the shoulder blade, under the hump.
  { d: ellS([0.21, 1.2, 0.55], [0.08, 0.15, 0.13]), k: 0.12, bones: side('scapula') },
  { d: ellS([0.22, 0.98, 0.76], [0.085, 0.09, 0.08]), k: 0.07, bones: side('upperArm') },
  { d: capS([0.2, 1.15, 0.46], [0.21, 0.8, 0.48], 0.12, 0.1), k: 0.09, bones: graded('scapula.', 'upperArm.', 1.14, 0.96) },
  { d: ellS([0.19, 0.76, 0.46], [0.058, 0.06, 0.056]), k: 0.05, bones: side('forearm') },
  { d: capS([0.19, 0.78, 0.52], [FX, 0.46, 0.56], 0.11, 0.06), k: 0.07, bones: side('forearm') },
  { d: ellS([FX, 0.42, 0.56], [0.052, 0.06, 0.054]), k: 0.035, bones: shared('forearm', 'cannon') },
  { d: capS([FX, 0.4, 0.56], [FX, 0.17, 0.57], 0.046, 0.042), k: 0.04, bones: side('cannon') },
  ...clovenFoot('cannon', 'pastern', 'hoof', FX, BULL_FRONT_HOOF_Z, 0.57),
];

const NECK: Shape[] = [
  // --- the neck, short and deep, its crest rising into the hump ---
  { d: capFlat(NECK_BASE, [0, 1.3, 0.92], 0.26, 0.16, 0.72), k: 0.14, bones: neck },
  { d: capFlat([0, 1.12, 0.52], [0, 1.2, 0.76], 0.27, 0.22, 0.92), k: 0.15, bones: neck },
  { d: capFlat([0, 1.4, 0.5], [0, 1.4, 0.88], 0.1, 0.08, 0.7), k: 0.1, bones: neck },
];

const DEWLAP: Shape[] = [
  // The dewlap: a fold of skin from the throat to the brisket, hanging between the forelegs.
  { d: capFlat([0, 1.15, 0.99], [0, 0.68, 0.7], 0.1, 0.1, 0.34), k: 0.06, bones: neck },
  { d: capFlat([0, 0.98, 0.9], [0, 0.72, 0.76], 0.07, 0.06, 0.4), k: 0.05, bones: neck },
];

const HEAD: Shape[] = [
  // --- the head: a broad flat forehead, a long face, a wide flat muzzle ---
  { d: H.ell([0.11, 0.0, 0], [0.15, 0.085, 0.13]), k: 0.07, bones: one('head') },
  { d: H.ell([0.0, 0.03, 0], [0.065, 0.055, 0.115]), k: 0.05, bones: one('head') },
  { d: H.cap([0.11, 0.0, 0], [0.47, 0.0, 0], 0.11, 0.075), k: 0.07, bones: one('head') },
  { d: H.ell([0.2, -0.07, 0.07], [0.13, 0.09, 0.055], true), k: 0.06, bones: one('head') },
  { d: H.cap([0.13, -0.13, 0.055], [0.49, -0.08, 0.035], 0.045, 0.034, true), k: 0.05, bones: one('head') },
  { d: H.ell([0.535, -0.01, 0], [0.055, 0.09, 0.1]), k: 0.05, bones: one('head') },
  // The eyes' bony rims, standing out from the sides of the face.
  { d: H.ell([0.21, 0.02, 0.105], [0.05, 0.045, 0.034], true), k: 0.04, bones: one('head') },
  // Carved: the nostrils, the mouth, the eyes' sockets.
  { d: H.ell([0.585, 0.025, 0.038], [0.014, 0.019, 0.012], true), k: 0.008, sub: true },
  { d: H.ell([0.55, -0.085, 0], [0.065, 0.006, 0.072]), k: 0.006, sub: true },
  { d: H.ell([0.21, 0.025, 0.116], [0.028, 0.028, 0.028], true), k: 0.01, sub: true },
];

/** The tail (the buffalo's too). */
export const BOVINE_TAIL: Shape[] = [
  // --- the tail, long and thin: one smooth tube along its curve ---
  { d: cap([0, 1.36, -0.9], onCurve(BULL_TAIL, 0.08), 0.065, 0.042), k: 0.05, bones: tailBones },
  { d: tube(BULL_TAIL, (t) => 0.042 - 0.026 * Math.sqrt(t)), k: 0.03, bones: tailBones },
];

export const BULL_SHAPES: readonly Shape[] = [...TRUNK, ...HUMP, ...BOVINE_UNDERLINE, ...BOVINE_HIND, ...BOVINE_FORE, ...NECK, ...DEWLAP, ...HEAD, ...BOVINE_TAIL];

/** The bull's ear in its own frame (e along it, f to its hollow, g across): long, a rounded leaf. */
export function bullEarSdf(e: number, f: number, g: number): number {
  const L = BULL_EAR_LENGTH;
  const t = Math.max(0, Math.min(1, e / L));
  const width = 0.055 * Math.sin(Math.PI * Math.pow(t, 0.6)) + 0.012;
  const thick = 0.014 * (1 - t) + 0.005;
  const outer = ellipsoid(0, f, g, [0, 0, 0], [1, thick, width]);
  let d = Math.max(outer, Math.max(-e, e - L));
  const inner = ellipsoid(0, f - thick * 0.9, g, [0, 0, 0], [1, thick * 0.8, width * 0.72]);
  d = smax(d, -Math.max(inner, 0.015 - e, e - L * 0.92), 0.004);
  return d;
}

/** Each eye: its centre and radius (dark eyes, no pupil shown). */
export function bullEyes(): Array<{ centre: P3; radius: number }> {
  return [1, -1].map((s) => ({ centre: H.point(0.21, 0.025, 0.115 * s), radius: 0.027 }));
}

/** A horn's line, from its root on the poll: out, then up and a little back, tapering to a point. */
export function bullHorn(s: number): { path: P3[]; radius: (t: number) => number } {
  // Nandi's are twice a working bull's: long, thick at the root, sweeping out and up.
  const root = H.point(0.02, 0.02, 0.1 * s);
  const path: P3[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    // Out first, curving up; back a little, the tip turning forward again.
    path.push([root[0] + 0.27 * s * (Math.sin(0.55 * Math.PI * t) / Math.sin(0.55 * Math.PI)), root[1] + 0.32 * Math.pow(t, 1.5), root[2] - 0.15 * t + 0.06 * t * t * t]);
  }
  return { path, radius: (t) => 0.064 * Math.pow(1 - t, 0.8) + 0.006 };
}

/** The box the bull's body lies in (two cells clear of the skin on every side). */
export const BULL_BOUNDS = { min: [-0.48, -0.06, -1.16] as P3, max: [0.48, 1.78, 1.5] as P3 };
