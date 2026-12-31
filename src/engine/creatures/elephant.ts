import { ellipsoid, smax } from '../geometry/sdfMesh';
import type { P3 } from './creatureRig';
import {
  ELEPHANT_EAR_LENGTH,
  ELEPHANT_FRONT_X as FX,
  ELEPHANT_FRONT_Z as FZ,
  ELEPHANT_HEAD as H,
  ELEPHANT_HIND_X as HX,
  ELEPHANT_HIND_Z as HZ,
  ELEPHANT_POLL,
  ELEPHANT_TAIL,
  ELEPHANT_TRUNK,
} from './elephantRig';
import { alongLine, alongPath, cap, capFlat, capS, ell, ellS, graded, one, side, tent, tube, type Shape, type Stops } from './shapeKit';

/**
 * The elephant (Roadmap 2, Phase 14), an Asian bull tusker: a deep barrel
 * on four columns, the back arched and highest in the middle, sloping to
 * the tail; a big head with two domes on the forehead and a hollow at the
 * temple; the trunk one smooth tube tapering to its tip; round feet,
 * flat-soled, their nails painted on. Its hide creases across its lie
 * (coatShading), ringing the trunk and the legs.
 */

const SPINE: Stops = [
  ['pelvis', -0.95],
  ['spine1', -0.5],
  ['spine2', 0.0],
  ['spine3', 0.5],
];
const spine = (_x: number, _y: number, z: number) => tent(z, SPINE);

const NECK_BASE: P3 = [0, 2.2, 0.75];
const neck = alongLine(NECK_BASE, ELEPHANT_POLL, [
  ['spine3', -0.1],
  ['neck', 0.45],
  ['head', 1.0],
]);

const trunkBones = alongPath(ELEPHANT_TRUNK, [
  ['head', -0.12],
  ['trunk1', 0.12],
  ['trunk2', 0.45],
  ['trunk3', 0.78],
  ['trunk4', 1.1],
  ['trunk5', 1.4],
  ['trunk6', 1.68],
]);

const tailBones = alongPath(ELEPHANT_TAIL, [
  ['pelvis', -0.08],
  ['tail1', 0.14],
  ['tail2', 0.45],
  ['tail3', 0.8],
  ['tail4', 1.08],
]);

/** A round foot: a column flaring to a flat sole. */
/**
 * A foot, from photographs of elephants' feet: the leg's column flaring smoothly into a broad round sole (no step where
 * the leg meets it: the flare starts at nothing and grows toward the ground), cut flat underneath with a rounded rim.
 */
function foot(x: number, top: number, z: number, rTop: number, rSole: number) {
  return (px: number, py: number, pz: number) => {
    const t = Math.min(1, Math.max(0, 1 - py / top));
    // Above the flare the shape narrows into the leg (no edge where it ends); below, it widens to the sole.
    const above = Math.max(0, py - top);
    const r = rTop + (rSole - rTop) * t ** 2.4 - 0.6 * above;
    const slope = above > 0 ? 0.6 : ((rSole - rTop) * 2.4 * t ** 1.4) / top;
    const sideways = (Math.hypot(Math.abs(px) - x, pz - z - 0.03 * t) - r) / Math.sqrt(1 + slope * slope);
    return smax(sideways, -py, 0.025);
  };
}

/** The feet's sizes: the column's radius where the flare starts, and the sole's. */
const FRONT_FOOT = { top: 0.62, rTop: 0.155, rSole: 0.235 };
const HIND_FOOT = { top: 0.58, rTop: 0.14, rSole: 0.215 };

/**
 * The nails, round the front of each foot on the sole's rim: five on a forefoot and four on a hind (the left side's;
 * the right mirrors them), each a short rounded plate a little proud of the skin.
 */
export const ELEPHANT_NAILS: ReadonlyArray<{ centre: P3; angle: number; bone: 'toes' | 'hindToes' }> = [
  ...[-0.95, -0.48, 0, 0.48, 0.95].map((a) => ({ centre: [FX + Math.sin(a) * (FRONT_FOOT.rSole - 0.02), 0.045, FZ + 0.01 + Math.cos(a) * (FRONT_FOOT.rSole - 0.02)] as P3, angle: a, bone: 'toes' as const })),
  ...[-0.75, -0.25, 0.25, 0.75].map((a) => ({ centre: [HX + Math.sin(a) * (HIND_FOOT.rSole - 0.02), 0.043, HZ + 0.01 + Math.cos(a) * (HIND_FOOT.rSole - 0.02)] as P3, angle: a, bone: 'hindToes' as const })),
];

/** A nail: a plate broad across the foot, short, and thin from the skin out (in its own frame round the foot). */
function nail(n: (typeof ELEPHANT_NAILS)[number], size: number) {
  const sa = Math.sin(n.angle);
  const ca = Math.cos(n.angle);
  return (px: number, py: number, pz: number) => {
    const dx = Math.abs(px) - n.centre[0];
    const dz = pz - n.centre[2];
    return ellipsoid(dx * ca - dz * sa, py - n.centre[1], dx * sa + dz * ca, [0, 0, 0], [0.042 * size, 0.03 * size, 0.024 * size]);
  };
}

/** The lower lip's root (in the mouth, under the trunk) and its point. */
const LIP_ROOT: P3 = H.point(0.84, -0.26, 0);
const LIP_TIP: P3 = [LIP_ROOT[0], LIP_ROOT[1] - 0.27, LIP_ROOT[2] + 0.07];

export const ELEPHANT_SHAPES: readonly Shape[] = [
  // --- the barrel: deep, the back arched highest in the middle ---
  { d: ell([0, 1.95, -0.05], [0.62, 0.74, 1.22]), k: 0.2, bones: spine },
  { d: ell([0, 2.42, -0.1], [0.42, 0.24, 1.0]), k: 0.2, bones: spine },
  { d: ell([0, 1.45, -0.1], [0.55, 0.3, 0.85]), k: 0.25, bones: spine },
  // The chest, deep and broad between the forelegs.
  { d: ell([0, 1.8, 0.72], [0.58, 0.58, 0.48]), k: 0.2, bones: one('spine3') },
  // The rump, sloping down to the tail.
  { d: ell([0, 2.02, -0.95], [0.54, 0.44, 0.5]), k: 0.2, bones: one('pelvis') },
  // --- the forelegs: the shoulder, the arm, the elbow, a column to the wrist, the foot ---
  { d: capS([0.34, 2.38, 0.75], [0.45, 1.85, 1.0], 0.24, 0.22), k: 0.22, bones: side('scapula') },
  { d: capS([0.44, 1.85, 1.0], [0.42, 1.25, 0.82], 0.24, 0.2), k: 0.16, bones: graded('scapula.', 'upperArm.', 2.0, 1.7) },
  { d: ellS([0.41, 1.22, 0.75], [0.15, 0.15, 0.13]), k: 0.1, bones: side('forearm') },
  { d: capS([0.41, 1.25, 0.84], [FX, 0.48, FZ - 0.01], 0.2, 0.165), k: 0.12, bones: graded('upperArm.', 'forearm.', 1.32, 1.12) },
  { d: foot(FX, FRONT_FOOT.top, FZ - 0.02, FRONT_FOOT.rTop, FRONT_FOOT.rSole), k: 0.06, bones: graded('forearm.', 'foot.', 0.55, 0.42) },
  ...ELEPHANT_NAILS.filter((n) => n.bone === 'toes').map((n): Shape => ({ d: nail(n, 1), k: 0.012, bones: side('toes') })),
  // --- the hind legs: the thigh, a low knee, the column to the ankle, the foot ---
  { d: capS([0.36, 2.05, -0.95], [0.4, 1.15, -0.82], 0.3, 0.2), k: 0.22, bones: graded('pelvis', 'thigh.', 2.2, 1.85) },
  { d: ellS([0.4, 1.12, -0.74], [0.14, 0.14, 0.12]), k: 0.1, bones: graded('thigh.', 'shin.', 1.2, 1.05) },
  { d: capS([0.4, 1.12, -0.82], [HX, 0.46, HZ - 0.03], 0.19, 0.15), k: 0.12, bones: graded('thigh.', 'shin.', 1.2, 1.02) },
  { d: foot(HX, HIND_FOOT.top, HZ - 0.02, HIND_FOOT.rTop, HIND_FOOT.rSole), k: 0.06, bones: graded('shin.', 'hindFoot.', 0.52, 0.4) },
  ...ELEPHANT_NAILS.filter((n) => n.bone === 'hindToes').map((n): Shape => ({ d: nail(n, 0.92), k: 0.012, bones: side('hindToes') })),
  // --- the neck, short and thick ---
  { d: capFlat(NECK_BASE, [0, 2.32, 1.35], 0.55, 0.5, 0.8), k: 0.2, bones: neck },
  // --- the head ---
  // The skull's mass, and the two domes of the forehead with the dip between them.
  { d: H.ell([0.34, 0.05, 0], [0.5, 0.46, 0.44]), k: 0.12, bones: one('head') },
  { d: H.ell([0.2, 0.36, 0.16], [0.28, 0.22, 0.22], true), k: 0.1, bones: one('head') },
  // The face, broad above and narrowing to the trunk's root.
  { d: H.ell([0.66, 0.22, 0], [0.34, 0.22, 0.33]), k: 0.12, bones: one('head') },
  { d: H.cap([0.66, 0.15, 0], [1.05, 0.05, 0], 0.26, 0.2), k: 0.12, bones: one('head') },
  // The cheeks below the eyes.
  { d: H.ell([0.6, -0.12, 0.26], [0.32, 0.26, 0.15], true), k: 0.1, bones: one('head') },
  // The lower lip, from photographs: a long pointed lobe hanging down and a little forward under the trunk's root.
  { d: cap(LIP_ROOT, LIP_TIP, 0.12, 0.028), k: 0.07, bones: one('head') },
  // The tusks' sheaths, where they leave the lip.
  { d: H.ell([0.92, -0.12, 0.17], [0.12, 0.1, 0.1], true), k: 0.06, bones: one('head') },
  // The temples' hollow behind the eyes, and the eyes' sockets (carved).
  { d: H.ell([0.36, 0.08, 0.5], [0.17, 0.15, 0.1], true), k: 0.08, sub: true },
  { d: H.ell([0.6, 0.1, 0.385], [0.035, 0.03, 0.03], true), k: 0.02, sub: true },
  // --- the trunk: one smooth tube from the face to its tip ---
  { d: tube(ELEPHANT_TRUNK, (t) => 0.2 - 0.17 * Math.pow(t, 0.8), 80), k: 0.1, bones: trunkBones },
  // The tip's lip, a finger at its front.
  { d: cap(ELEPHANT_TRUNK[ELEPHANT_TRUNK.length - 1]!, [0, 0.06, 2.3], 0.035, 0.02), k: 0.02, bones: () => [['trunk6', 1]] },
  // --- the tail: thin, from a root blended into the rump ---
  { d: cap([0, 2.15, -1.32], [0, 1.98, -1.46], 0.1, 0.07), k: 0.08, bones: tailBones },
  { d: tube(ELEPHANT_TAIL, (t) => 0.07 - 0.04 * t), k: 0.03, bones: tailBones },
];

/** An ear in its own frame (e down from its root, o out from the head, g back): a broad flap, its top edge folded over. */
export function elephantEarSdf(e: number, o: number, g: number): number {
  // Cupped round the neck: the farther back, the nearer the head.
  const oc = o + 0.32 * Math.max(0, g) * Math.max(0, g) + 0.08 * Math.max(0, e - 0.3);
  // The flap: a broad fan above, narrowing to a lobe below and behind; thick at the root, thinning to its edge.
  const fan = ellipsoid(e, oc, g, [0.32, 0, 0.28], [0.4, 0.028, 0.37]);
  const lobe = ellipsoid(e, oc, g, [0.66, 0, 0.18], [0.22, 0.022, 0.17]);
  let d = Math.max(Math.min(fan, lobe), -e - 0.02, -g - 0.04);
  // The top edge folded over, outwards and down.
  const roll = ellipsoid(e, oc - 0.02, g, [0.0, 0.0, 0.3], [0.055, 0.045, 0.35]);
  d = Math.min(d, Math.max(roll, -g - 0.04));
  return d;
}
export { ELEPHANT_EAR_LENGTH };

/** Each eye: small, at the side of the head, its look a little forward. */
export function elephantEyes(): Array<{ centre: P3; radius: number }> {
  return [1, -1].map((s) => ({ centre: H.point(0.6, 0.1, 0.39 * s), radius: 0.03 }));
}

/**
 * A tusk's line: from the upper jaw beside the trunk's root, forward and
 * down past the trunk, then sweeping up at the tip: a great tusker's, about
 * 1.25 m showing beyond the lip.
 */
export function elephantTusk(s: number): { path: P3[]; radius: (t: number) => number } {
  const root = H.point(0.9, -0.12, 0.16 * s);
  const path: P3[] = [
    root,
    [0.21 * s, 1.36, 2.12],
    [0.26 * s, 1.12, 2.34],
    [0.29 * s, 1.02, 2.6],
    [0.29 * s, 1.08, 2.82],
    [0.27 * s, 1.24, 2.96],
  ];
  return { path, radius: (t) => 0.085 * Math.pow(1 - t, 0.55) + 0.01 };
}

/** The box the elephant's body lies in (two cells clear of the skin on every side). */
export const ELEPHANT_BOUNDS = { min: [-0.82, -0.06, -1.72] as P3, max: [0.82, 3.12, 2.46] as P3 };
