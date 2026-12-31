import { ellipsoid, smax } from '../geometry/sdfMesh';
import type { BoneWeights, P3 } from './creatureRig';
import { LION_EAR_LENGTH, LION_FRONT_X as FX, LION_HEAD as H, LION_HIND_X as HX, LION_POLL, LION_TAIL } from './lionRig';
import { alongLine, alongPath, cap, capFlat, capS, ell, ellS, one, shared, side, onCurve, tent, tube, withSide, type Shape, type Stops } from './shapeKit';

/**
 * The lion (Roadmap 2, Phase 14), Durga's mount, built on a grown male's
 * proportions (lionRig.ts): a deep chest and a drawn-up waist, heavy
 * forequarters and forearms, a broad short head with a wide muzzle, the
 * mouth's corners far back (so the jaw opens wide), paws as big as a hand.
 * Like the horse, its body is a sum of muscle and bone shapes, each carried
 * by its bones.
 */

const SPINE: Stops = [
  ['pelvis', -0.62],
  ['spine1', -0.32],
  ['spine2', -0.02],
  ['spine3', 0.3],
];
const spine = (_x: number, _y: number, z: number) => tent(z, SPINE);

const NECK_BASE: P3 = [0, 0.94, 0.42];
const neck = alongLine(NECK_BASE, LION_POLL, [
  ['spine3', -0.05],
  ['neck1', 0.2],
  ['neck2', 0.62],
  ['head', 0.98],
]);

/** Along the tail, each bone's share peaking between its joints. */
const tailBones = alongPath(LION_TAIL, [
  ['pelvis', -0.06],
  ['tail1', 0.11],
  ['tail2', 0.36],
  ['tail3', 0.61],
  ['tail4', 0.84],
]);

const jawShare =
  (j: number) =>
  (): BoneWeights => [
    ['head', 1 - j],
    ['jaw', j],
  ];

/** A paw's toes: four pads in a curve at the front, the outer ones a little back. */
function toes(cx: number, y: number, z: number, bone: string, big: number): Shape[] {
  const xs = [-0.038, -0.013, 0.013, 0.038].map((d) => d * big);
  const zs = [0.0, 0.018, 0.018, 0.0].map((d) => d * big);
  return xs.map((dx, i) => ({ d: ellS([cx + dx, y, z + zs[i]!], [0.021 * big, 0.028 * big, 0.03 * big]), k: 0.012, bones: side(bone) }));
}

export const LION_SHAPES: readonly Shape[] = [
  // --- the trunk: a deep chest, the belly drawn up behind it ---
  { d: ell([0, 0.8, 0.1], [0.215, 0.27, 0.38]), k: 0.12, bones: spine },
  { d: cap([0, 1.0, 0.0], [0, 1.03, 0.32], 0.09), k: 0.1, bones: spine },
  { d: ell([0, 0.88, -0.32], [0.17, 0.15, 0.3]), k: 0.14, bones: spine },
  { d: ell([0, 0.96, -0.15], [0.14, 0.07, 0.45]), k: 0.1, bones: spine },
  // The loose skin of the belly, low between the legs.
  { d: ell([0, 0.73, -0.2], [0.13, 0.11, 0.26]), k: 0.12, bones: spine },
  // The brisket, between the forelegs.
  { d: ell([0, 0.7, 0.42], [0.17, 0.22, 0.15]), k: 0.1, bones: one('spine3') },
  // --- the hindquarters ---
  { d: ellS([0.075, 0.9, -0.6], [0.13, 0.14, 0.18]), k: 0.12, bones: one('pelvis') },
  { d: ellS([0.08, 0.81, -0.72], [0.1, 0.14, 0.1]), k: 0.1, bones: withSide('pelvis', 'thigh') },
  // The thigh, and the hamstrings behind it.
  { d: capS([0.13, 0.86, -0.57], [0.15, 0.62, -0.44], 0.155, 0.105), k: 0.12, bones: side('thigh') },
  { d: capS([0.1, 0.84, -0.72], [0.13, 0.56, -0.6], 0.12, 0.08), k: 0.1, bones: (x, y) => (y > 0.76 ? withSide('pelvis', 'thigh', 0.6)(x) : side('thigh')(x)) },
  { d: ellS([0.145, 0.6, -0.4], [0.05, 0.055, 0.05]), k: 0.05, bones: shared('thigh', 'shin') },
  // The gaskin to the hock, and the tendon to its point.
  { d: capS([0.14, 0.6, -0.45], [0.12, 0.42, -0.68], 0.095, 0.056), k: 0.08, bones: side('shin') },
  { d: capS([0.13, 0.54, -0.6], [HX, 0.4, -0.75], 0.036, 0.027), k: 0.05, bones: side('shin') },
  { d: ellS([HX, 0.38, -0.72], [0.048, 0.052, 0.052]), k: 0.04, bones: shared('shin', 'hindFoot') },
  // The hind foot, the hock down, to the paw.
  { d: capS([HX, 0.36, -0.71], [HX, 0.09, -0.61], 0.054, 0.05), k: 0.05, bones: side('hindFoot') },
  { d: ellS([HX, 0.047, -0.535], [0.064, 0.049, 0.085]), k: 0.03, bones: side('hindToes') },
  ...toes(HX, 0.031, -0.485, 'hindToes', 0.98),
  // --- the forehand: big shoulders and forearms ---
  { d: capS([0.1, 1.03, 0.25], [0.15, 0.8, 0.46], 0.1, 0.115), k: 0.14, bones: side('scapula') },
  { d: ellS([0.15, 0.78, 0.52], [0.09, 0.095, 0.085]), k: 0.08, bones: side('upperArm') },
  { d: capS([0.13, 0.93, 0.3], [0.155, 0.56, 0.32], 0.1, 0.085), k: 0.1, bones: (x, y) => (y > 0.85 ? shared('scapula', 'upperArm')(x) : side('upperArm')(x)) },
  { d: ellS([0.155, 0.52, 0.31], [0.052, 0.056, 0.05]), k: 0.05, bones: side('forearm') },
  { d: capS([0.155, 0.54, 0.38], [0.145, 0.21, 0.42], 0.09, 0.06), k: 0.08, bones: side('forearm') },
  { d: ellS([FX, 0.16, 0.42], [0.056, 0.056, 0.054]), k: 0.04, bones: shared('forearm', 'paw') },
  { d: capS([FX, 0.15, 0.43], [FX, 0.07, 0.47], 0.055), k: 0.04, bones: side('paw') },
  { d: ellS([FX, 0.048, 0.52], [0.068, 0.05, 0.088]), k: 0.03, bones: side('toes') },
  ...toes(FX, 0.032, 0.575, 'toes', 1),
  // --- the neck, short and thick (the mane hides most of it) ---
  { d: capFlat(NECK_BASE, [0, 1.1, 0.74], 0.21, 0.16, 0.82), k: 0.12, bones: neck },
  { d: capFlat([0, 1.02, 0.36], [0, 1.16, 0.7], 0.08, 0.07, 0.7), k: 0.1, bones: neck },
  // --- the head, after photographs of grown males from the side, front and three-quarters ---
  // Long and broad: from the front a tall shield, widest at the cheekbones, the bridge of the
  // nose a broad flat band from the forehead to the nose; from the side the forehead running
  // to the nose in one long, slightly arched line, the muzzle's front nearly upright, the chin
  // small and set back under the whisker pads. The ears sit at the skull's back corners, wide apart.
  // The cranium, kept low (the crown is flat), and the temple muscles each side under the ears.
  { d: H.ell([0.07, 0.0, 0], [0.14, 0.105, 0.126]), k: 0.07, bones: one('head') },
  { d: H.ell([0.06, 0.035, 0.085], [0.1, 0.068, 0.06], true), k: 0.06, bones: one('head') },
  // The forehead, broad and flat, and the bridge of the nose: a wide band, flat on top.
  { d: H.ell([0.13, 0.045, 0], [0.11, 0.046, 0.11]), k: 0.06, bones: one('head') },
  { d: H.ell([0.28, 0.028, 0], [0.13, 0.04, 0.072]), k: 0.05, bones: one('head') },
  // Under the eyes, either side of the bridge: the upper jaw, filling the face out to one broad plane
  // from eye to eye (a lion's bridge hardly stands out from it).
  { d: H.ell([0.26, -0.012, 0], [0.1, 0.058, 0.098]), k: 0.05, bones: one('head') },
  // The cheekbones, widest just behind and below the eyes.
  { d: H.ell([0.14, -0.015, 0.105], [0.09, 0.07, 0.07], true), k: 0.05, bones: one('head') },
  // The jaw muscles behind the cheeks.
  { d: H.ell([0.06, -0.08, 0.085], [0.08, 0.075, 0.052], true), k: 0.06, bones: jawShare(0.35) },
  // The muzzle, deep and square, and the whisker pads each side of the upper lip, their fronts
  // level with the nose.
  { d: H.ell([0.29, -0.056, 0], [0.11, 0.074, 0.072]), k: 0.05, bones: one('head') },
  { d: H.ell([0.338, -0.074, 0.045], [0.056, 0.048, 0.048], true), k: 0.035, bones: one('head') },
  // The nose leather: broad, its front flat.
  { d: H.ell([0.39, 0.004, 0], [0.022, 0.03, 0.055]), k: 0.02, bones: one('head') },
  // The brows over the eyes.
  { d: H.ell([0.19, 0.084, 0.072], [0.036, 0.016, 0.034], true), k: 0.03, bones: one('head') },
  // The lower jaw and the chin, small and set back; the throat under them.
  { d: H.cap([0.1, -0.13, 0.052], [0.29, -0.142, 0.026], 0.035, 0.024, true), k: 0.04, bones: one('jaw') },
  { d: H.ell([0.29, -0.142, 0], [0.028, 0.024, 0.032]), k: 0.03, bones: one('jaw') },
  { d: H.ell([0.08, -0.155, 0], [0.1, 0.065, 0.07]), k: 0.06, bones: jawShare(0.5) },
  // Carved: the mouth, its corners far back, so the jaw opens wide; the eyes' openings, almonds wider than they are tall; the nostrils.
  { d: H.ell([0.27, -0.126, 0], [0.12, 0.0045, 0.08]), k: 0.004, sub: true },
  { d: H.ell([0.215, 0.042, 0.075], [0.029, 0.0145, 0.026], true), k: 0.006, sub: true },
  { d: H.ell([0.402, -0.006, 0.019], [0.012, 0.01, 0.009], true), k: 0.006, sub: true },
  // --- the tail ---
  // One smooth tube along the tail's curve, tapering, its root flaring into the rump.
  { d: cap([0, 1.0, -0.78], onCurve(LION_TAIL, 0.1), 0.055, 0.036), k: 0.05, bones: tailBones },
  { d: tube(LION_TAIL, (t) => 0.036 - 0.012 * t), k: 0.012, bones: tailBones },
];

/** The lion's ear in its own frame (e along it, f to its hollow, g across): short and round. */
export function lionEarSdf(e: number, f: number, g: number): number {
  const L = LION_EAR_LENGTH;
  const outer = ellipsoid(e - L * 0.42, f, g, [0, 0, 0], [L * 0.6, 0.013, 0.043]);
  const d = Math.max(outer, -e);
  const inner = ellipsoid(e - L * 0.5, f - 0.012, g, [0, 0, 0], [L * 0.5, 0.011, 0.034]);
  return smax(d, -inner, 0.004);
}

/** Each eye: its centre, radius, and the way it looks (forward and a little out). */
export function lionEyes(): Array<{ centre: P3; radius: number; look: P3 }> {
  return [1, -1].map((s) => {
    const centre = H.point(0.212, 0.043, 0.075 * s);
    // Level and a little out, whatever the face's tilt.
    const look: P3 = [0.3 * s, -0.08, 0.95];
    return { centre, radius: 0.02, look };
  });
}

/** The canines: two above (from the upper jaw into the mouth) and two below, hidden until the jaw opens. */
export const LION_FANGS: ReadonlyArray<{ root: P3; tip: P3; bone: 'head' | 'jaw' }> = [1, -1].flatMap((s) => [
  { root: H.point(0.335, -0.085, 0.036 * s), tip: H.point(0.343, -0.115, 0.033 * s), bone: 'head' as const },
  { root: H.point(0.31, -0.16, 0.03 * s), tip: H.point(0.318, -0.136, 0.028 * s), bone: 'jaw' as const },
]);

/** The box the lion's body lies in (two cells clear of the skin on every side). */
export const LION_BOUNDS = { min: [-0.36, -0.06, -1.24] as P3, max: [0.36, 1.48, 1.34] as P3 };
