import type { CreatureBoneDef, P3 } from './creatureRig';
import { headFrame, norm } from './shapeKit';

/**
 * The elephant's skeleton (Roadmap 2, Phase 14: Airavata, Ganesha's
 * kin), an Asian bull tusker after photographs of tuskers at Bandipur and
 * Melbourne: about 2.7 m at the arch of the back, its highest point; the
 * twin domes of the head as high; legs straight columns, the elbow and the
 * knee low; the head carried with its face near upright; a trunk of six
 * joints hanging to the ground; ears that hang at the sides of the head.
 */

export const ELEPHANT_POLL: P3 = [0, 2.5, 1.3];
/** Where the trunk leaves the face. */
export const ELEPHANT_MUZZLE: P3 = [0, 1.72, 2.02];
export const ELEPHANT_HEAD = headFrame(ELEPHANT_POLL, ELEPHANT_MUZZLE);

export const ELEPHANT_FRONT_X = 0.38;
export const ELEPHANT_HIND_X = 0.37;
export const ELEPHANT_FRONT_Z = 0.88;
export const ELEPHANT_HIND_Z = -0.95;

/** The trunk's line, from the face to its tip at the ground, curling a little forward at the end. */
export const ELEPHANT_TRUNK: readonly P3[] = [
  [0, 1.8, 1.96],
  [0, 1.5, 2.1],
  [0, 1.18, 2.16],
  [0, 0.86, 2.16],
  [0, 0.55, 2.13],
  [0, 0.26, 2.14],
  [0, 0.07, 2.24],
];

/** The tail, from the top of the rump down behind the thighs, to about the hocks. */
export const ELEPHANT_TAIL: readonly P3[] = [
  [0, 2.12, -1.4],
  [0, 1.85, -1.5],
  [0, 1.5, -1.55],
  [0, 1.15, -1.55],
  [0, 0.92, -1.53],
];

function sidedBones(side: 'L' | 'R'): CreatureBoneDef[] {
  const s = side === 'L' ? 1 : -1;
  const word = side === 'L' ? 'Left' : 'Right';
  const fx = ELEPHANT_FRONT_X * s;
  const hx = ELEPHANT_HIND_X * s;
  return [
    { id: `scapula.${side}`, label: `${word} shoulder blade`, parent: 'spine3', head: [0.32 * s, 2.45, 0.72] },
    { id: `upperArm.${side}`, label: `${word} shoulder`, parent: `scapula.${side}`, head: [0.44 * s, 1.85, 1.0] },
    { id: `forearm.${side}`, label: `${word} elbow`, parent: `upperArm.${side}`, head: [0.4 * s, 1.25, 0.8] },
    { id: `foot.${side}`, label: `${word} front wrist`, parent: `forearm.${side}`, head: [fx, 0.45, ELEPHANT_FRONT_Z - 0.02] },
    { id: `toes.${side}`, label: `${word} front foot`, parent: `foot.${side}`, head: [fx, 0.14, ELEPHANT_FRONT_Z], tail: [fx, 0, ELEPHANT_FRONT_Z + 0.22] },
    { id: `thigh.${side}`, label: `${word} hip`, parent: 'pelvis', head: [0.38 * s, 2.0, -0.95] },
    { id: `shin.${side}`, label: `${word} knee`, parent: `thigh.${side}`, head: [0.4 * s, 1.15, -0.78] },
    { id: `hindFoot.${side}`, label: `${word} ankle`, parent: `shin.${side}`, head: [hx, 0.44, ELEPHANT_HIND_Z - 0.03] },
    { id: `hindToes.${side}`, label: `${word} hind foot`, parent: `hindFoot.${side}`, head: [hx, 0.13, ELEPHANT_HIND_Z], tail: [hx, 0, ELEPHANT_HIND_Z + 0.2] },
  ];
}

/** An ear: its root a line down the side of the head behind the eye; it hangs down and back, flat against the head. */
export function elephantEarFrame(s: number): { base: P3; down: P3; out: P3; back: P3 } {
  const base = ELEPHANT_HEAD.point(0.33, 0.1, 0.44 * s);
  const down = norm([0.12 * s, -0.95, -0.28]);
  const out = norm([1 * s, 0.1, 0.12]);
  // Back along the head: across `down` and `out`, pointing to the tail.
  const c: P3 = [down[1] * out[2] - down[2] * out[1], down[2] * out[0] - down[0] * out[2], down[0] * out[1] - down[1] * out[0]];
  const back = norm(c[2] < 0 ? c : [-c[0], -c[1], -c[2]]);
  return { base, down, out, back };
}
export const ELEPHANT_EAR_LENGTH = 0.9;

function earBones(): CreatureBoneDef[] {
  return (['L', 'R'] as const).map((side) => {
    const e = elephantEarFrame(side === 'L' ? 1 : -1);
    const tip: P3 = [e.base[0] + e.down[0] * 0.5 + e.back[0] * 0.2, e.base[1] + e.down[1] * 0.5 + e.back[1] * 0.2, e.base[2] + e.down[2] * 0.5 + e.back[2] * 0.2];
    return { id: `ear.${side}`, label: `${side === 'L' ? 'Left' : 'Right'} ear`, parent: 'head', head: e.base, tail: tip };
  });
}

const TRUNK_NAMES = ['Trunk, root', 'Trunk, upper', 'Trunk, middle', 'Trunk, lower', 'Trunk, end', 'Trunk, tip'];

export const ELEPHANT_BONES: readonly CreatureBoneDef[] = [
  { id: 'root', label: 'Whole elephant', parent: null, head: [0, 0, 0] },
  { id: 'pelvis', label: 'Hindquarters', parent: 'root', head: [0, 2.2, -0.95] },
  { id: 'spine1', label: 'Loins', parent: 'pelvis', head: [0, 2.45, -0.5] },
  { id: 'spine2', label: 'Back', parent: 'spine1', head: [0, 2.55, 0.0] },
  { id: 'spine3', label: 'Withers', parent: 'spine2', head: [0, 2.45, 0.5] },
  { id: 'neck', label: 'Neck', parent: 'spine3', head: [0, 2.25, 1.0] },
  { id: 'head', label: 'Head', parent: 'neck', head: ELEPHANT_POLL, tail: ELEPHANT_MUZZLE },
  ...ELEPHANT_TRUNK.slice(0, -1).map((p, i): CreatureBoneDef => ({ id: `trunk${i + 1}`, label: TRUNK_NAMES[i]!, parent: i === 0 ? 'head' : `trunk${i}`, head: p, ...(i === ELEPHANT_TRUNK.length - 2 ? { tail: ELEPHANT_TRUNK[i + 1]! } : {}) })),
  ...earBones(),
  { id: 'tail1', label: 'Tail', parent: 'pelvis', head: ELEPHANT_TAIL[0]! },
  { id: 'tail2', label: 'Tail, upper', parent: 'tail1', head: ELEPHANT_TAIL[1]! },
  { id: 'tail3', label: 'Tail, middle', parent: 'tail2', head: ELEPHANT_TAIL[2]! },
  { id: 'tail4', label: 'Tail, end', parent: 'tail3', head: ELEPHANT_TAIL[3]!, tail: ELEPHANT_TAIL[4]! },
  ...sidedBones('L'),
  ...sidedBones('R'),
];
