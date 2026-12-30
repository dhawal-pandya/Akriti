import type { CreatureBoneDef, P3 } from './creatureRig';

/**
 * The horse's skeleton (Roadmap 2, Phase 14): its bones and the head's own
 * frame, kept apart from the body's shapes (horse.ts) so the studio can know
 * a horse's joints without loading how its body is built.
 */

// ---- the skeleton -----------------------------------------------------------

export const POLL: P3 = [0, 1.9, 1.16];
export const MUZZLE: P3 = [0, 1.4, 1.52];
export const FRONT_X = 0.15;
export const HIND_X = 0.15;
export const FRONT_HOOF_Z = 0.685;
export const HIND_HOOF_Z = -0.6;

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

export const HORSE_BONES: readonly CreatureBoneDef[] = [
  { id: 'root', label: 'Whole horse', parent: null, head: [0, 0, 0] },
  { id: 'pelvis', label: 'Hindquarters', parent: 'root', head: [0, 1.38, -0.55] },
  { id: 'spine1', label: 'Loins', parent: 'pelvis', head: [0, 1.44, -0.28] },
  { id: 'spine2', label: 'Back', parent: 'spine1', head: [0, 1.45, 0.05] },
  { id: 'spine3', label: 'Withers', parent: 'spine2', head: [0, 1.44, 0.38] },
  // The lowest neck vertebra sits low in the chest, about level with the point of the shoulder: the neck turns from there (a grazing horse reaches the grass ahead of its forelegs).
  { id: 'neck1', label: 'Base of the neck', parent: 'spine3', head: [0, 1.22, 0.72] },
  // Three joints along the neck. A grazing horse bends its neck low, in the last vertebrae before the chest: the two lowest
  // joints share that bend (about 50° each, which the skin holds without thinning); the third curves the upper neck.
  { id: 'neck2', label: 'Lower neck', parent: 'neck1', head: [0, 1.34, 0.8] },
  { id: 'neck3', label: 'Upper neck', parent: 'neck2', head: [0, 1.56, 0.94] },
  { id: 'head', label: 'Head', parent: 'neck3', head: POLL, tail: MUZZLE },
  ...earBones(),
  { id: 'tail1', label: 'Tail', parent: 'pelvis', head: [0, 1.47, -0.84] },
  { id: 'tail2', label: 'Tail, middle', parent: 'tail1', head: [0, 1.36, -0.95] },
  { id: 'tail3', label: 'Tail, end', parent: 'tail2', head: [0, 1.15, -0.99], tail: [0, 0.97, -0.99] },
  ...sidedBones('L'),
  ...sidedBones('R'),
];

function norm(v: P3): P3 {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function dot(a: P3, b: P3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export const HEAD_AXES = { U, F };
