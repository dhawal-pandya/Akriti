import { capsule, ellipsoid, smax } from '../geometry/sdfMesh';
import type { BoneWeights, CreatureBoneDef, P3 } from './creatureRig';

/**
 * The horse (Roadmap 2, Phase 14), built on a horse's conformation, for a
 * horse of about 16 hands (1.6 m at the withers):
 *
 * - square: as long from the point of the shoulder to the point of the
 *   buttock as it is tall at the withers;
 * - the chest as deep (withers to the chest floor, about 0.75 m) as the leg
 *   is long below it;
 * - the head about 0.62 m, poll to muzzle; the neck about 1.3 heads;
 * - the shoulder blade sloping about 45°; the forearm and the cannons
 *   upright; the knee and the hock near a third of the height, the hock a
 *   little higher; the pasterns sloping forward to hooves of the same angle.
 *
 * Its body is a sum of smooth shapes, each the mass of a muscle or the line
 * of a bone (the barrel of the ribs, the croup, the shoulder, the gaskin,
 * the hock, the cannon and its tendon, the fetlock...), meshed as one skin.
 * Each shape names the bones that carry it, which gives the skin its
 * weights (see `creatureBuild`).
 */

/** One of the shapes summed into the body. */
export interface Shape {
  /** Signed distance (m), negative inside. */
  d: (x: number, y: number, z: number) => number;
  /** How widely it blends into what came before (m). */
  k: number;
  /** Carved out of the body rather than added. */
  sub?: boolean;
  /** The bones carrying it at a point (added shapes only). */
  bones?: (x: number, y: number, z: number) => BoneWeights;
}

// ---- the skeleton -----------------------------------------------------------

const POLL: P3 = [0, 1.9, 1.16];
const MUZZLE: P3 = [0, 1.4, 1.52];
const FRONT_X = 0.15;
const HIND_X = 0.15;
const FRONT_HOOF_Z = 0.685;
const HIND_HOOF_Z = -0.6;

function sidedBones(side: 'L' | 'R'): CreatureBoneDef[] {
  const s = side === 'L' ? 1 : -1;
  const word = side === 'L' ? 'Left' : 'Right';
  const fx = FRONT_X * s;
  const hx = HIND_X * s;
  return [
    { id: `scapula.${side}`, label: `${word} shoulder blade`, parent: 'spine3', head: [0.13 * s, 1.5, 0.4] },
    { id: `upperArm.${side}`, label: `${word} shoulder`, parent: `scapula.${side}`, head: [0.19 * s, 1.13, 0.76] },
    { id: `forearm.${side}`, label: `${word} elbow`, parent: `upperArm.${side}`, head: [0.17 * s, 0.92, 0.58] },
    { id: `cannon.${side}`, label: `${word} knee`, parent: `forearm.${side}`, head: [fx, 0.48, 0.615] },
    { id: `pastern.${side}`, label: `${word} front fetlock`, parent: `cannon.${side}`, head: [fx, 0.19, 0.62] },
    { id: `hoof.${side}`, label: `${word} front hoof`, parent: `pastern.${side}`, head: [fx, 0.072, FRONT_HOOF_Z - 0.01], tail: [fx, 0, FRONT_HOOF_Z + 0.07] },
    { id: `thigh.${side}`, label: `${word} hip`, parent: 'pelvis', head: [0.2 * s, 1.22, -0.55] },
    { id: `shin.${side}`, label: `${word} stifle`, parent: `thigh.${side}`, head: [0.2 * s, 0.97, -0.33] },
    { id: `hindCannon.${side}`, label: `${word} hock`, parent: `shin.${side}`, head: [hx, 0.585, -0.705] },
    { id: `hindPastern.${side}`, label: `${word} hind fetlock`, parent: `hindCannon.${side}`, head: [hx, 0.19, -0.665] },
    { id: `hindHoof.${side}`, label: `${word} hind hoof`, parent: `hindPastern.${side}`, head: [hx, 0.072, HIND_HOOF_Z - 0.01], tail: [hx, 0, HIND_HOOF_Z + 0.07] },
  ];
}

/** The ears' bases and tips (the bone runs base → tip). */
function earBones(): CreatureBoneDef[] {
  return (['L', 'R'] as const).map((side) => {
    const e = earFrame(side === 'L' ? 1 : -1);
    const tip: P3 = [e.base[0] + e.dir[0] * EAR_LENGTH, e.base[1] + e.dir[1] * EAR_LENGTH, e.base[2] + e.dir[2] * EAR_LENGTH];
    return { id: `ear.${side}`, label: `${side === 'L' ? 'Left' : 'Right'} ear`, parent: 'head', head: e.base, tail: tip };
  });
}

// ---- the head's own frame ---------------------------------------------------

/** Along the head, poll → muzzle. */
const U: P3 = norm([MUZZLE[0] - POLL[0], MUZZLE[1] - POLL[1], MUZZLE[2] - POLL[2]]);
/** The front of the face (the forehead's way), square to U. */
const F: P3 = [0, U[2], -U[1]];
export const HEAD_LENGTH = Math.hypot(MUZZLE[1] - POLL[1], MUZZLE[2] - POLL[2]);

/** A point in the head's frame (a along it, b to the face's front, c to the left) in the horse's space. */
export function headPoint(a: number, b: number, c: number): P3 {
  return [POLL[0] + a * U[0] + b * F[0] + c, POLL[1] + a * U[1] + b * F[1], POLL[2] + a * U[2] + b * F[2]];
}
/** The head's frame at a point of the horse's space. */
export function headLocal(x: number, y: number, z: number): P3 {
  const px = x - POLL[0];
  const py = y - POLL[1];
  const pz = z - POLL[2];
  return [px * U[0] + py * U[1] + pz * U[2], px * F[0] + py * F[1] + pz * F[2], x];
}

// ---- the ears ---------------------------------------------------------------

export const EAR_LENGTH = 0.155;

/** An ear's base, its line (base → tip) and the way its hollow faces. */
export function earFrame(s: number): { base: P3; dir: P3; open: P3 } {
  const base = headPoint(0.01, 0.06, 0.055 * s);
  const up: P3 = [-U[0], -U[1], -U[2]];
  const dir = norm([up[0] * 0.78 + F[0] * 0.5 + 0.28 * s, up[1] * 0.78 + F[1] * 0.5, up[2] * 0.78 + F[2] * 0.5]);
  // The hollow faces forward and a little out, square to the ear's line.
  const want = norm([0.35 * s, F[1] * 0.9, F[2] * 0.9 + 0.2]);
  const along = dot(want, dir);
  const open = norm([want[0] - dir[0] * along, want[1] - dir[1] * along, want[2] - dir[2] * along]);
  return { base, dir, open };
}

/** An ear's shape in its own frame: e along it (0 at the base), f to its hollow, g across. */
export function earSdf(e: number, f: number, g: number): number {
  const t = Math.max(0, Math.min(1, e / EAR_LENGTH));
  // A leaf: widest a third of the way up, to a point at the tip.
  const width = 0.043 * Math.sin(Math.PI * Math.pow(t, 0.7)) + 0.005;
  const thick = 0.017 * (1 - t) + 0.004;
  const outer = ellipsoid(0, f, g, [0, 0, 0], [1, thick, width]);
  const along = Math.max(-e, e - EAR_LENGTH);
  let d = Math.max(outer, along);
  // The hollow, open to the front, closed at the base and the rim.
  const inner = ellipsoid(0, f - thick * 0.9, g, [0, 0, 0], [1, thick * 0.85, width * 0.7]);
  d = smax(d, -Math.max(inner, 0.012 - e, e - EAR_LENGTH * 0.92), 0.004);
  return d;
}

export const HORSE_BONES: readonly CreatureBoneDef[] = [
  { id: 'root', label: 'Whole horse', parent: null, head: [0, 0, 0] },
  { id: 'pelvis', label: 'Hindquarters', parent: 'root', head: [0, 1.38, -0.55] },
  { id: 'spine1', label: 'Loins', parent: 'pelvis', head: [0, 1.44, -0.28] },
  { id: 'spine2', label: 'Back', parent: 'spine1', head: [0, 1.45, 0.05] },
  { id: 'spine3', label: 'Withers', parent: 'spine2', head: [0, 1.44, 0.38] },
  { id: 'neck1', label: 'Base of the neck', parent: 'spine3', head: [0, 1.4, 0.7] },
  { id: 'neck2', label: 'Neck', parent: 'neck1', head: [0, 1.66, 0.95] },
  { id: 'head', label: 'Head', parent: 'neck2', head: POLL, tail: MUZZLE },
  ...earBones(),
  { id: 'tail1', label: 'Tail', parent: 'pelvis', head: [0, 1.47, -0.84] },
  { id: 'tail2', label: 'Tail, middle', parent: 'tail1', head: [0, 1.36, -0.95] },
  { id: 'tail3', label: 'Tail, end', parent: 'tail2', head: [0, 1.15, -0.99], tail: [0, 0.97, -0.99] },
  ...sidedBones('L'),
  ...sidedBones('R'),
];

// ---- the body ---------------------------------------------------------------

/** Shares between bones along a line: each bone's share peaks at its stop and falls off linearly to the next. */
function tent(v: number, stops: ReadonlyArray<readonly [string, number]>): BoneWeights {
  if (v <= stops[0]![1]) return [[stops[0]![0], 1]];
  for (let i = 0; i < stops.length - 1; i++) {
    const [a, va] = stops[i]!;
    const [b, vb] = stops[i + 1]!;
    if (v <= vb) {
      const t = (v - va) / (vb - va);
      return [
        [a, 1 - t],
        [b, t],
      ];
    }
  }
  return [[stops[stops.length - 1]![0], 1]];
}

const SPINE: ReadonlyArray<readonly [string, number]> = [
  ['pelvis', -0.52],
  ['spine1', -0.14],
  ['spine2', 0.2],
  ['spine3', 0.52],
];
const spine = (_x: number, _y: number, z: number) => tent(z, SPINE);

const NECK_BASE: P3 = [0, 1.3, 0.62];
const NECK_AXIS: P3 = [POLL[0] - NECK_BASE[0], POLL[1] - NECK_BASE[1], POLL[2] - NECK_BASE[2]];
const NECK_LEN2 = dot(NECK_AXIS, NECK_AXIS);
const NECK: ReadonlyArray<readonly [string, number]> = [
  ['spine3', 0],
  ['neck1', 0.38],
  ['neck2', 0.8],
  ['head', 1.04],
];
const neck = (_x: number, y: number, z: number) => tent(((y - NECK_BASE[1]) * NECK_AXIS[1] + (z - NECK_BASE[2]) * NECK_AXIS[2]) / NECK_LEN2, NECK);

const one = (id: string) => () => [[id, 1]] as BoneWeights;
const side = (base: string) => (x: number) => [[`${base}.${x >= 0 ? 'L' : 'R'}`, 1]] as BoneWeights;
const shared = (a: string, b: string, share = 0.5) => (x: number) => {
  const s = x >= 0 ? 'L' : 'R';
  return [
    [`${a}.${s}`, 1 - share],
    [`${b}.${s}`, share],
  ] as BoneWeights;
};

/** A capsule mirrored to both sides (given for the left). */
const capS = (a: P3, b: P3, ra: number, rb = ra) => (x: number, y: number, z: number) => capsule(Math.abs(x), y, z, a, b, ra, rb);
/** An ellipsoid mirrored to both sides (given for the left). */
const ellS = (c: P3, r: P3) => (x: number, y: number, z: number) => ellipsoid(Math.abs(x), y, z, c, r);
const ell = (c: P3, r: P3) => (x: number, y: number, z: number) => ellipsoid(x, y, z, c, r);
/** A capsule narrower across (x) than it is deep: a neck. */
const capFlat = (a: P3, b: P3, ra: number, rb: number, across: number) => (x: number, y: number, z: number) => capsule(x / across, y, z, a, b, ra, rb) * Math.min(1, across * 1.25);
/** A shape in the head's frame (its centre and radii given as a, b, c). */
const headEll = (c: P3, r: P3, mirrored = false) => (x: number, y: number, z: number) => {
  const [a, b, cc] = headLocal(x, y, z);
  return ellipsoid(a, b, mirrored ? Math.abs(cc) : cc, c, r);
};
const headCap = (p: P3, q: P3, ra: number, rb: number, mirrored = false) => (x: number, y: number, z: number) => {
  const [a, b, cc] = headLocal(x, y, z);
  return capsule(a, b, mirrored ? Math.abs(cc) : cc, p, q, ra, rb);
};

/** A cone cut flat at both ends, from a circle of radius ra round a to one of rb round b (exact distance). */
function cappedCone(px: number, py: number, pz: number, a: P3, b: P3, ra: number, rb: number): number {
  const bax = b[0] - a[0];
  const bay = b[1] - a[1];
  const baz = b[2] - a[2];
  const pax = px - a[0];
  const pay = py - a[1];
  const paz = pz - a[2];
  const rba = rb - ra;
  const baba = bax * bax + bay * bay + baz * baz;
  const papa = pax * pax + pay * pay + paz * paz;
  const paba = (pax * bax + pay * bay + paz * baz) / baba;
  const x = Math.sqrt(Math.max(0, papa - paba * paba * baba));
  const cax = Math.max(0, x - (paba < 0.5 ? ra : rb));
  const cay = Math.abs(paba - 0.5) - 0.5;
  const k = rba * rba + baba;
  const f = Math.max(0, Math.min(1, (rba * (x - ra) + paba * baba) / k));
  const cbx = x - ra - f * rba;
  const cby = paba - f;
  const s = cbx < 0 && cay < 0 ? -1 : 1;
  return s * Math.sqrt(Math.min(cax * cax + cay * cay * baba, cbx * cbx + cby * cby * baba));
}

/**
 * A hoof: a horn wall wider at the ground, its front sloping a little more
 * steeply than 55°, the heels under it, the sole flat on the ground and the
 * edges just rounded; a soft band (the coronet) where it meets the pastern.
 */
const hoof = (zc: number, hx: number) => (x: number, y: number, z: number) => {
  const ax = Math.abs(x);
  const wall = cappedCone(ax, y, z, [hx, 0.074, zc - 0.022], [hx, 0.004, zc + 0.012], 0.04, 0.056) - 0.004;
  const coronet = capsule(ax, y, z, [hx, 0.074, zc - 0.022], [hx, 0.074, zc - 0.022], 0.043);
  return smax(Math.min(wall, coronet + 0.004), -y, 0.002);
};

/** One leg's lower half (the cannon down), front or hind. */
function lowerLeg(base: 'cannon' | 'hindCannon', pastern: 'pastern' | 'hindPastern', hoofBone: 'hoof' | 'hindHoof', lx: number, top: P3, fetlockZ: number, hoofZ: number): Shape[] {
  return [
    // The cannon bone, and its tendons behind.
    { d: capS(top, [lx, 0.21, fetlockZ], 0.037, 0.035), k: 0.03, bones: side(base) },
    { d: capS([lx, top[1] - 0.02, top[2] - 0.04], [lx, 0.22, fetlockZ - 0.035], 0.022, 0.021), k: 0.03, bones: side(base) },
    // The fetlock joint, rounder behind (the ergot).
    { d: ellS([lx, 0.19, fetlockZ - 0.006], [0.049, 0.054, 0.06]), k: 0.03, bones: shared(base, pastern) },
    // The pastern, sloping forward to the coronet.
    { d: capS([lx, 0.19, fetlockZ + 0.004], [lx, 0.078, hoofZ - 0.012], 0.035, 0.041), k: 0.03, bones: side(pastern) },
    { d: hoof(hoofZ, lx), k: 0.016, bones: side(hoofBone) },
  ];
}

/** The barrel of the ribs, deep and long, the ribs showing faintly on its sides behind the shoulder. */
function ribs(x: number, y: number, z: number): number {
  const d = ellipsoid(x, y, z, [0, 1.2, 0.1], [0.29, 0.34, 0.56]);
  const side = Math.max(0, Math.min(1, (Math.abs(x) - 0.17) / 0.08));
  const band = Math.max(0, 1 - Math.abs(y - 1.12) / 0.22) * Math.max(0, Math.min(1, (0.42 - z) / 0.12, (z + 0.3) / 0.15));
  return d - 0.0015 * side * band * Math.cos((z - 0.4) * ((2 * Math.PI) / 0.105));
}

/** The eye's centre across the head (c), set in its socket. */
const EYE_C = 0.098;

export const HORSE_SHAPES: readonly Shape[] = [
  // --- the trunk ---
  // The barrel of the ribs, deep and long; the belly under it.
  { d: ribs, k: 0.12, bones: spine },
  // The belly, deepest behind the elbows, rising to the flank.
  { d: ell([0, 1.1, -0.04], [0.28, 0.27, 0.42]), k: 0.15, bones: spine },
  // The back and loins, broad and flat on top.
  { d: ell([0, 1.4, -0.12], [0.22, 0.12, 0.5]), k: 0.1, bones: spine },
  // The withers, the high ridge over the shoulders.
  { d: (x, y, z) => capsule(x, y, z, [0, 1.47, 0.16], [0, 1.52, 0.48], 0.075, 0.07), k: 0.1, bones: spine },
  // --- the hindquarters ---
  // The croup: a mass of muscle each side of the spine, a groove between.
  { d: ellS([0.11, 1.34, -0.58], [0.18, 0.24, 0.29]), k: 0.14, bones: one('pelvis') },
  { d: ell([0, 1.37, -0.55], [0.2, 0.19, 0.31]), k: 0.12, bones: one('pelvis') },
  // The point of the hip.
  { d: ellS([0.235, 1.36, -0.42], [0.06, 0.07, 0.07]), k: 0.08, bones: one('pelvis') },
  // The point of the buttock.
  { d: ellS([0.09, 1.25, -0.88], [0.05, 0.06, 0.05]), k: 0.06, bones: one('pelvis') },
  // The hamstrings down the back of the thigh: full at the point of the buttock, tapering
  // down and forward to the gaskin (a horse's quarters do not hang below the stifle).
  { d: capS([0.11, 1.23, -0.79], [0.145, 0.92, -0.64], 0.11, 0.07), k: 0.13, bones: (x, y) => (y > 1.2 ? [['pelvis', 0.6], [`thigh.${x >= 0 ? 'L' : 'R'}`, 0.4]] : [[`thigh.${x >= 0 ? 'L' : 'R'}`, 1]]) },
  // The stifle and the muscles in front of the thigh.
  { d: ellS([0.18, 1.02, -0.41], [0.105, 0.2, 0.15]), k: 0.14, bones: side('thigh') },
  // The stifle joint, round under the skin of the flank.
  { d: ellS([0.2, 0.97, -0.36], [0.06, 0.07, 0.06]), k: 0.05, bones: shared('thigh', 'shin') },
  // The gaskin, the hind leg's "calf", to the hock.
  { d: capS([0.16, 0.95, -0.5], [0.15, 0.64, -0.69], 0.1, 0.05), k: 0.1, bones: side('shin') },
  // The hamstring tendon, from the gaskin down to the point of the hock.
  { d: capS([0.15, 0.86, -0.61], [HIND_X, 0.66, -0.765], 0.035, 0.026), k: 0.06, bones: side('shin') },
  // The hock and its point.
  { d: ellS([HIND_X, 0.585, -0.7], [0.05, 0.07, 0.065]), k: 0.04, bones: shared('shin', 'hindCannon') },
  { d: capS([HIND_X, 0.6, -0.73], [HIND_X, 0.655, -0.765], 0.03, 0.027), k: 0.05, bones: side('shin') },
  ...lowerLeg('hindCannon', 'hindPastern', 'hindHoof', HIND_X, [HIND_X, 0.56, -0.7], -0.665, HIND_HOOF_Z),
  // --- the forehand ---
  // The chest between the forelegs, and the breast muscles each side.
  { d: ell([0, 1.1, 0.6], [0.21, 0.27, 0.2]), k: 0.12, bones: one('spine3') },
  { d: ellS([0.09, 1.0, 0.68], [0.09, 0.18, 0.12]), k: 0.1, bones: (x) => [['spine3', 0.5], [`upperArm.${x >= 0 ? 'L' : 'R'}`, 0.5]] },
  // The shoulder along its blade, and the upper arm and triceps above the elbow.
  { d: capS([0.15, 1.4, 0.42], [0.18, 1.15, 0.7], 0.1, 0.11), k: 0.16, bones: side('scapula') },
  { d: ellS([0.17, 1.0, 0.6], [0.1, 0.15, 0.15]), k: 0.09, bones: side('upperArm') },
  // The point of the shoulder; the spine of the shoulder blade, a ridge down it.
  { d: ellS([0.17, 1.12, 0.78], [0.06, 0.07, 0.06]), k: 0.06, bones: side('upperArm') },
  { d: capS([0.245, 1.4, 0.47], [0.268, 1.2, 0.65], 0.02, 0.022), k: 0.05, bones: side('scapula') },
  // The triceps' long head behind the shoulder, down to the point of the elbow.
  { d: capS([0.15, 1.28, 0.45], [0.17, 0.99, 0.54], 0.08, 0.075), k: 0.08, bones: (x, y) => (y > 1.15 ? [[`scapula.${x >= 0 ? 'L' : 'R'}`, 0.5], [`upperArm.${x >= 0 ? 'L' : 'R'}`, 0.5]] : [[`upperArm.${x >= 0 ? 'L' : 'R'}`, 1]]) },
  { d: ellS([0.17, 0.93, 0.505], [0.045, 0.05, 0.045]), k: 0.04, bones: side('forearm') },
  // The forearm, muscled at the top, narrowing to the knee.
  { d: capS([0.17, 0.9, 0.6], [FRONT_X, 0.53, 0.615], 0.085, 0.045), k: 0.06, bones: side('forearm') },
  // The knee, flat in front.
  { d: ellS([FRONT_X, 0.48, 0.62], [0.052, 0.065, 0.05]), k: 0.03, bones: shared('forearm', 'cannon') },
  ...lowerLeg('cannon', 'pastern', 'hoof', FRONT_X, [FRONT_X, 0.46, 0.62], 0.62, FRONT_HOOF_Z),
  // --- the neck: deep, narrow across, the crest along the top ---
  { d: capFlat(NECK_BASE, [0, 1.6, 0.92], 0.26, 0.165, 0.62), k: 0.12, bones: neck },
  { d: capFlat([0, 1.6, 0.92], [0, 1.85, 1.1], 0.165, 0.12, 0.62), k: 0.1, bones: neck },
  { d: capFlat([0, 1.52, 0.5], [0, 1.82, 0.9], 0.07, 0.055, 0.5), k: 0.08, bones: neck },
  { d: capFlat([0, 1.82, 0.9], [0, 1.97, 1.12], 0.055, 0.05, 0.5), k: 0.08, bones: neck },
  // The muscle down each side of the neck, from behind the jaw to the point of the shoulder.
  { d: capS([0.065, 1.76, 1.06], [0.15, 1.2, 0.8], 0.045, 0.065), k: 0.07, bones: neck },
  // --- the head ---
  // The cranium and forehead, the round jowls behind the jaw, the long face.
  { d: headEll([0.1, 0, 0], [0.15, 0.11, 0.105]), k: 0.06, bones: one('head') },
  { d: headEll([0.2, -0.11, 0.065], [0.12, 0.12, 0.06], true), k: 0.07, bones: one('head') },
  { d: headCap([0.12, 0.03, 0], [0.47, 0.005, 0], 0.085, 0.058), k: 0.07, bones: one('head') },
  // The lower jaw, sloping from the jowls to the chin.
  { d: headCap([0.22, -0.15, 0.045], [0.5, -0.07, 0.03], 0.045, 0.03, true), k: 0.06, bones: one('head') },
  // The muzzle, the soft upper lip and the chin.
  { d: headEll([0.53, -0.02, 0], [0.075, 0.08, 0.068]), k: 0.05, bones: one('head') },
  { d: headEll([0.59, -0.035, 0], [0.04, 0.045, 0.058]), k: 0.04, bones: one('head') },
  { d: headEll([0.55, -0.095, 0], [0.045, 0.035, 0.042]), k: 0.04, bones: one('head') },
  // The bony rim round each eye, and the facial crest below it.
  { d: headEll([0.17, 0.035, 0.085], [0.045, 0.04, 0.03], true), k: 0.04, bones: one('head') },
  // The brow over each eye.
  { d: headEll([0.165, 0.068, 0.08], [0.04, 0.014, 0.026], true), k: 0.03, bones: one('head') },
  { d: headCap([0.19, -0.01, 0.08], [0.32, -0.02, 0.07], 0.016, 0.014, true), k: 0.04, bones: one('head') },
  // Carved: the nostrils, the mouth, the eyes' sockets.
  { d: headEll([0.578, 0.012, 0.04], [0.03, 0.016, 0.014], true), k: 0.012, sub: true },
  { d: headEll([0.6, -0.062, 0], [0.065, 0.006, 0.07]), k: 0.008, sub: true },
  { d: headEll([0.175, 0.04, EYE_C + 0.003], [0.0255, 0.0255, 0.0255], true), k: 0.01, sub: true },
  // --- the tail's dock, hanging from the croup ---
  {
    d: (x, y, z) => Math.min(capsule(x, y, z, [0, 1.46, -0.8], [0, 1.36, -0.95], 0.055, 0.045), capsule(x, y, z, [0, 1.36, -0.95], [0, 1.15, -0.99], 0.045, 0.032)),
    k: 0.05,
    bones: (_x, y) =>
      tent(-y, [
        ['pelvis', -1.48],
        ['tail1', -1.42],
        ['tail2', -1.27],
        ['tail3', -1.12],
      ]),
  },
];

/** Each eyeball: its centre (horse space) and radius. */
export function eyes(): Array<{ centre: P3; radius: number }> {
  return [1, -1].map((s) => ({ centre: headPoint(0.175, 0.04, (EYE_C + 0.003) * s), radius: 0.0272 }));
}

/** The box the horse's body lies in. */
/** (At least two cells clear of the skin on every side: the mesher closes only the cells inside.) */
export const HORSE_BOUNDS = { min: [-0.42, -0.06, -1.12] as P3, max: [0.42, 2.14, 1.7] as P3 };

// ---- mane and tail ----------------------------------------------------------

/** The crest line the mane grows from, poll to withers. */
export const MANE_LINE: readonly P3[] = [
  [0, 1.99, 1.1],
  [0, 1.93, 1.01],
  [0, 1.82, 0.88],
  [0, 1.71, 0.74],
  [0, 1.63, 0.6],
  [0, 1.6, 0.48],
];

function norm(v: P3): P3 {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function dot(a: P3, b: P3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export const HEAD_AXES = { U, F };
