import type { CreatureBoneDef, P3 } from './creatureRig';
import { headFrame, norm } from './shapeKit';

/**
 * The bull's skeleton (Roadmap 2, Phase 14: Nandi), a zebu bull of the
 * Ongole kind (measured off photographs of Ongole bulls standing square),
 * about 1.42 m at the back and 1.6 m over the hump, 1.85 m from the chest to
 * the buttock, kept apart from its body's shapes (bull.ts).
 *
 * Its legs are named as the horse's (a cow's knee and hock are the horse's),
 * its head is carried low and steep, and its tail is long and thin, to the
 * hocks, with a switch of hair at its end.
 */

export const BULL_POLL: P3 = [0, 1.44, 0.98];
export const BULL_MUZZLE: P3 = [0, 1.02, 1.4];
export const BULL_HEAD = headFrame(BULL_POLL, BULL_MUZZLE);

export const BULL_FRONT_X = 0.15;
export const BULL_HIND_X = 0.15;
export const BULL_FRONT_HOOF_Z = 0.6;
export const BULL_HIND_HOOF_Z = -0.7;

function sidedBones(side: 'L' | 'R'): CreatureBoneDef[] {
  const s = side === 'L' ? 1 : -1;
  const word = side === 'L' ? 'Left' : 'Right';
  const fx = BULL_FRONT_X * s;
  const hx = BULL_HIND_X * s;
  return [
    { id: `scapula.${side}`, label: `${word} shoulder blade`, parent: 'spine3', head: [0.14 * s, 1.38, 0.34] },
    { id: `upperArm.${side}`, label: `${word} shoulder`, parent: `scapula.${side}`, head: [0.2 * s, 1.0, 0.74] },
    { id: `forearm.${side}`, label: `${word} elbow`, parent: `upperArm.${side}`, head: [0.18 * s, 0.76, 0.5] },
    { id: `cannon.${side}`, label: `${word} knee`, parent: `forearm.${side}`, head: [fx, 0.42, 0.56] },
    { id: `pastern.${side}`, label: `${word} front fetlock`, parent: `cannon.${side}`, head: [fx, 0.15, 0.57] },
    { id: `hoof.${side}`, label: `${word} front hoof`, parent: `pastern.${side}`, head: [fx, 0.065, BULL_FRONT_HOOF_Z - 0.02], tail: [fx, 0, BULL_FRONT_HOOF_Z + 0.08] },
    { id: `thigh.${side}`, label: `${word} hip`, parent: 'pelvis', head: [0.2 * s, 1.12, -0.66] },
    { id: `shin.${side}`, label: `${word} stifle`, parent: `thigh.${side}`, head: [0.21 * s, 0.8, -0.46] },
    { id: `hindCannon.${side}`, label: `${word} hock`, parent: `shin.${side}`, head: [hx, 0.5, -0.82] },
    { id: `hindPastern.${side}`, label: `${word} hind fetlock`, parent: `hindCannon.${side}`, head: [hx, 0.15, -0.76] },
    { id: `hindHoof.${side}`, label: `${word} hind hoof`, parent: `hindPastern.${side}`, head: [hx, 0.065, BULL_HIND_HOOF_Z - 0.02], tail: [hx, 0, BULL_HIND_HOOF_Z + 0.08] },
  ];
}

/** An ear: long and hanging, out and down from under the horn, its hollow forward. */
export function bullEarFrame(s: number): { base: P3; dir: P3; open: P3 } {
  const { U, F, point } = BULL_HEAD;
  const base = point(0.08, -0.04, 0.11 * s);
  const dir = norm([0.8 * s, -0.6 + U[1] * 0.2, 0.1 + U[2] * 0.2]);
  const want = norm([0.1 * s, F[1] * 0.3, 1]);
  const along = want[0] * dir[0] + want[1] * dir[1] + want[2] * dir[2];
  const open = norm([want[0] - dir[0] * along, want[1] - dir[1] * along, want[2] - dir[2] * along]);
  return { base, dir, open };
}
export const BULL_EAR_LENGTH = 0.22;

function earBones(): CreatureBoneDef[] {
  return (['L', 'R'] as const).map((side) => {
    const e = bullEarFrame(side === 'L' ? 1 : -1);
    const tip: P3 = [e.base[0] + e.dir[0] * BULL_EAR_LENGTH, e.base[1] + e.dir[1] * BULL_EAR_LENGTH, e.base[2] + e.dir[2] * BULL_EAR_LENGTH];
    return { id: `ear.${side}`, label: `${side === 'L' ? 'Left' : 'Right'} ear`, parent: 'head', head: e.base, tail: tip };
  });
}

/** The tail: from the top of the rump, straight down behind the thighs to the hocks. */
export const BULL_TAIL: readonly P3[] = [
  [0, 1.38, -0.97],
  [0, 1.18, -1.06],
  [0, 0.88, -1.08],
  [0, 0.58, -1.06],
  [0, 0.42, -1.04],
];

export const BULL_BONES: readonly CreatureBoneDef[] = [
  { id: 'root', label: 'Whole bull', parent: null, head: [0, 0, 0] },
  { id: 'pelvis', label: 'Hindquarters', parent: 'root', head: [0, 1.3, -0.66] },
  { id: 'spine1', label: 'Loins', parent: 'pelvis', head: [0, 1.33, -0.32] },
  { id: 'spine2', label: 'Back', parent: 'spine1', head: [0, 1.34, 0.0] },
  { id: 'spine3', label: 'Withers and hump', parent: 'spine2', head: [0, 1.36, 0.32] },
  { id: 'neck1', label: 'Base of the neck', parent: 'spine3', head: [0, 1.18, 0.66] },
  { id: 'neck2', label: 'Neck', parent: 'neck1', head: [0, 1.3, 0.84] },
  { id: 'head', label: 'Head', parent: 'neck2', head: BULL_POLL, tail: BULL_MUZZLE },
  ...earBones(),
  { id: 'tail1', label: 'Tail', parent: 'pelvis', head: BULL_TAIL[0]! },
  { id: 'tail2', label: 'Tail, upper', parent: 'tail1', head: BULL_TAIL[1]! },
  { id: 'tail3', label: 'Tail, middle', parent: 'tail2', head: BULL_TAIL[2]! },
  { id: 'tail4', label: 'Tail, end', parent: 'tail3', head: BULL_TAIL[3]!, tail: BULL_TAIL[4]! },
  ...sidedBones('L'),
  ...sidedBones('R'),
];
