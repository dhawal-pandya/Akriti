import type { CreatureBoneDef, P3 } from './creatureRig';
import { headFrame } from './shapeKit';

/**
 * The lion's skeleton (Roadmap 2, Phase 14: Durga's lion), a grown male about
 * 1.15 m at the shoulder and 2 m from nose to rump, kept apart from its
 * body's shapes (lion.ts) so the studio knows its joints without loading them.
 *
 * A cat walks on its toes: the wrist and the hock are its lowest joints,
 * well up off the ground, and the paws are its toes. The head is broad and
 * short, the neck short and thick, the chest deep and the waist drawn up.
 */

export const LION_POLL: P3 = [0, 1.2, 0.82];
/** The face carried tilted down about 30° (as in photographs of lions standing and walking). */
export const LION_NOSE: P3 = [0, 1.0, 1.17];
export const LION_HEAD = headFrame(LION_POLL, LION_NOSE);
/** The jaw's hinge and the chin. */
export const LION_JAW: P3 = LION_HEAD.point(0.12, -0.1, 0);
export const LION_CHIN: P3 = LION_HEAD.point(0.34, -0.15, 0);

export const LION_FRONT_X = 0.14;
export const LION_HIND_X = 0.12;

function sidedBones(side: 'L' | 'R'): CreatureBoneDef[] {
  const s = side === 'L' ? 1 : -1;
  const word = side === 'L' ? 'Left' : 'Right';
  const fx = LION_FRONT_X * s;
  const hx = LION_HIND_X * s;
  return [
    { id: `scapula.${side}`, label: `${word} shoulder blade`, parent: 'spine3', head: [0.1 * s, 1.08, 0.26] },
    { id: `upperArm.${side}`, label: `${word} shoulder`, parent: `scapula.${side}`, head: [0.15 * s, 0.78, 0.5] },
    { id: `forearm.${side}`, label: `${word} elbow`, parent: `upperArm.${side}`, head: [0.155 * s, 0.52, 0.35] },
    { id: `paw.${side}`, label: `${word} wrist`, parent: `forearm.${side}`, head: [fx, 0.16, 0.42] },
    { id: `toes.${side}`, label: `${word} front paw`, parent: `paw.${side}`, head: [fx, 0.055, 0.47], tail: [fx, 0, 0.6] },
    { id: `thigh.${side}`, label: `${word} hip`, parent: 'pelvis', head: [0.12 * s, 0.88, -0.6] },
    { id: `shin.${side}`, label: `${word} knee`, parent: `thigh.${side}`, head: [0.145 * s, 0.6, -0.4] },
    { id: `hindFoot.${side}`, label: `${word} hock`, parent: `shin.${side}`, head: [hx, 0.38, -0.72] },
    { id: `hindToes.${side}`, label: `${word} hind paw`, parent: `hindFoot.${side}`, head: [hx, 0.055, -0.6], tail: [hx, 0, -0.48] },
  ];
}

/** An ear's base, its line (base → tip) and the way its hollow faces. */
export function lionEarFrame(s: number): { base: P3; dir: P3; open: P3 } {
  const { U, point } = LION_HEAD;
  const base = point(0.005, 0.07, 0.114 * s);
  // Up and out from the skull's back corners, a little back.
  const dir: P3 = norm([0.66 * s - U[0] * 0.1, 0.74 - U[1] * 0.1, -0.05 - U[2] * 0.1]);
  const want: P3 = norm([0.2 * s, 0.15, 1]);
  const along = want[0] * dir[0] + want[1] * dir[1] + want[2] * dir[2];
  const open = norm([want[0] - dir[0] * along, want[1] - dir[1] * along, want[2] - dir[2] * along]);
  return { base, dir, open };
}
export const LION_EAR_LENGTH = 0.085;

function earBones(): CreatureBoneDef[] {
  return (['L', 'R'] as const).map((side) => {
    const e = lionEarFrame(side === 'L' ? 1 : -1);
    const tip: P3 = [e.base[0] + e.dir[0] * LION_EAR_LENGTH, e.base[1] + e.dir[1] * LION_EAR_LENGTH, e.base[2] + e.dir[2] * LION_EAR_LENGTH];
    return { id: `ear.${side}`, label: `${side === 'L' ? 'Left' : 'Right'} ear`, parent: 'head', head: e.base, tail: tip };
  });
}

/** The tail hangs from the croup in a long curve, its tip turning up a little. */
export const LION_TAIL: readonly P3[] = [
  [0, 0.98, -0.84],
  [0, 0.82, -1.0],
  [0, 0.58, -1.1],
  [0, 0.34, -1.14],
  [0, 0.16, -1.12],
];

export const LION_BONES: readonly CreatureBoneDef[] = [
  { id: 'root', label: 'Whole lion', parent: null, head: [0, 0, 0] },
  { id: 'pelvis', label: 'Hindquarters', parent: 'root', head: [0, 0.95, -0.6] },
  { id: 'spine1', label: 'Loins', parent: 'pelvis', head: [0, 0.98, -0.32] },
  { id: 'spine2', label: 'Back', parent: 'spine1', head: [0, 1.0, -0.02] },
  { id: 'spine3', label: 'Withers', parent: 'spine2', head: [0, 1.05, 0.28] },
  { id: 'neck1', label: 'Base of the neck', parent: 'spine3', head: [0, 0.98, 0.5] },
  { id: 'neck2', label: 'Neck', parent: 'neck1', head: [0, 1.08, 0.67] },
  { id: 'head', label: 'Head', parent: 'neck2', head: LION_POLL, tail: LION_NOSE },
  { id: 'jaw', label: 'Jaw', parent: 'head', head: LION_JAW, tail: LION_CHIN },
  ...earBones(),
  { id: 'tail1', label: 'Tail', parent: 'pelvis', head: LION_TAIL[0]! },
  { id: 'tail2', label: 'Tail, upper', parent: 'tail1', head: LION_TAIL[1]! },
  { id: 'tail3', label: 'Tail, middle', parent: 'tail2', head: LION_TAIL[2]! },
  { id: 'tail4', label: 'Tail, tip', parent: 'tail3', head: LION_TAIL[3]!, tail: LION_TAIL[4]! },
  ...sidedBones('L'),
  ...sidedBones('R'),
];

function norm(v: P3): P3 {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
