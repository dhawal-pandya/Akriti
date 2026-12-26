/**
 * The canonical Akriti humanoid rig.
 *
 * Every body model is mapped onto these joint IDs. Pose data, UI labels and
 * future attachment/limb systems refer only to canonical IDs, never to the
 * bone names of a particular source file. See docs/decisions/0002-canonical-rig.md.
 *
 * ID scheme: `<segment>[N][.L|.R]` — the ID names the bone segment; the
 * `label` names the joint the user perceives when rotating it (rotating the
 * `upperArm.L` bone is "Left shoulder").
 */

export type Side = 'L' | 'R' | 'C';
export type JointGroup = 'root' | 'torso' | 'head' | 'arm' | 'hand' | 'leg' | 'foot';

export interface CanonicalJointDef {
  id: string;
  label: string;
  parent: string | null;
  side: Side;
  group: JointGroup;
  /** Required joints must exist in every body model for it to be supported. */
  required: boolean;
}

type SidedTemplate = Omit<CanonicalJointDef, 'id' | 'label' | 'parent' | 'side'> & {
  base: string;
  label: string;
  parentBase: string | null;
  centreParent?: string;
};

const CENTRE: CanonicalJointDef[] = [
  { id: 'root', label: 'Root', parent: null, side: 'C', group: 'root', required: true },
  { id: 'pelvis', label: 'Hips', parent: 'root', side: 'C', group: 'torso', required: true },
  { id: 'spine1', label: 'Lower spine', parent: 'pelvis', side: 'C', group: 'torso', required: true },
  { id: 'spine2', label: 'Mid spine', parent: 'spine1', side: 'C', group: 'torso', required: true },
  { id: 'spine3', label: 'Chest', parent: 'spine2', side: 'C', group: 'torso', required: true },
  { id: 'neck', label: 'Neck', parent: 'spine3', side: 'C', group: 'head', required: true },
  { id: 'head', label: 'Head', parent: 'neck', side: 'C', group: 'head', required: true },
];

const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const;
const FINGER_LABEL: Record<(typeof FINGERS)[number], string> = {
  thumb: 'thumb',
  index: 'index finger',
  middle: 'middle finger',
  ring: 'ring finger',
  pinky: 'little finger',
};

const SIDED: SidedTemplate[] = [
  { base: 'clavicle', label: 'clavicle', parentBase: null, centreParent: 'spine3', group: 'arm', required: true },
  { base: 'upperArm', label: 'shoulder', parentBase: 'clavicle', group: 'arm', required: true },
  { base: 'forearm', label: 'elbow', parentBase: 'upperArm', group: 'arm', required: true },
  { base: 'hand', label: 'wrist', parentBase: 'forearm', group: 'arm', required: true },
  ...FINGERS.flatMap((f) =>
    [1, 2, 3].map(
      (n): SidedTemplate => ({
        base: `${f}${n}`,
        label: `${FINGER_LABEL[f]} (${['base', 'middle', 'tip'][n - 1]} joint)`,
        parentBase: n === 1 ? 'hand' : `${f}${n - 1}`,
        group: 'hand',
        required: false,
      }),
    ),
  ),
  { base: 'thigh', label: 'hip', parentBase: null, centreParent: 'pelvis', group: 'leg', required: true },
  { base: 'shin', label: 'knee', parentBase: 'thigh', group: 'leg', required: true },
  { base: 'foot', label: 'ankle', parentBase: 'shin', group: 'foot', required: true },
  { base: 'toes', label: 'toes', parentBase: 'foot', group: 'foot', required: false },
];

function expandSided(): CanonicalJointDef[] {
  const out: CanonicalJointDef[] = [];
  for (const side of ['L', 'R'] as const) {
    const word = side === 'L' ? 'Left' : 'Right';
    for (const t of SIDED) {
      out.push({
        id: `${t.base}.${side}`,
        label: `${word} ${t.label}`,
        parent: t.parentBase ? `${t.parentBase}.${side}` : (t.centreParent ?? null),
        side,
        group: t.group,
        required: t.required,
      });
    }
  }
  return out;
}

export const CANONICAL_JOINTS: readonly CanonicalJointDef[] = Object.freeze([...CENTRE, ...expandSided()]);

export type CanonicalJointId = string;

export const CANONICAL_JOINT_MAP: ReadonlyMap<CanonicalJointId, CanonicalJointDef> = new Map(
  CANONICAL_JOINTS.map((j) => [j.id, j]),
);

export function isCanonicalJointId(id: string): id is CanonicalJointId {
  return CANONICAL_JOINT_MAP.has(id);
}

/** Returns the joint on the opposite side (e.g. `hand.L` → `hand.R`); centre joints map to themselves. */
export function mirrorJointId(id: CanonicalJointId): CanonicalJointId {
  if (id.endsWith('.L')) return `${id.slice(0, -2)}.R`;
  if (id.endsWith('.R')) return `${id.slice(0, -2)}.L`;
  return id;
}

/** The joint and every canonical descendant, parents before children. */
export function jointAndDescendants(id: CanonicalJointId): CanonicalJointId[] {
  const out = [id];
  for (let i = 0; i < out.length; i++) {
    for (const j of CANONICAL_JOINTS) if (j.parent === out[i]) out.push(j.id);
  }
  return out;
}

/** Joints an additional arm owns: upper arm down to the finger tips (the attach socket replaces the clavicle). */
export function armChainIds(side: 'L' | 'R'): CanonicalJointId[] {
  return jointAndDescendants(`upperArm.${side}`);
}

/** Joints an additional head owns: its neck and head. */
export const HEAD_CHAIN_IDS: readonly CanonicalJointId[] = ['neck', 'head'];

/** Joints an additional limb owns, by its template. */
export function limbChainIds(template: 'arm' | 'head', side: 'L' | 'R'): CanonicalJointId[] {
  return template === 'head' ? [...HEAD_CHAIN_IDS] : armChainIds(side);
}
