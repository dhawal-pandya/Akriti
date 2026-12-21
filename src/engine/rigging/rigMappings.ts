import type { CanonicalJointId } from './canonicalRig';

/**
 * A rig mapping translates a source model's bone names to canonical joint IDs.
 * Bones not listed (e.g. finger-tip "leaf" bones) are carried by the skeleton
 * but are not user-poseable.
 */
export interface RigMapping {
  id: string;
  description: string;
  bones: Readonly<Record<string, CanonicalJointId>>;
}

const UE_FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const;

function ueSided(side: 'l' | 'r'): Record<string, CanonicalJointId> {
  const S = side.toUpperCase();
  const map: Record<string, CanonicalJointId> = {
    [`clavicle_${side}`]: `clavicle.${S}`,
    [`upperarm_${side}`]: `upperArm.${S}`,
    [`lowerarm_${side}`]: `forearm.${S}`,
    [`hand_${side}`]: `hand.${S}`,
    [`thigh_${side}`]: `thigh.${S}`,
    [`calf_${side}`]: `shin.${S}`,
    [`foot_${side}`]: `foot.${S}`,
    [`ball_${side}`]: `toes.${S}`,
  };
  for (const f of UE_FINGERS) {
    for (const n of [1, 2, 3]) map[`${f}_0${n}_${side}`] = `${f}${n}.${S}`;
  }
  return map;
}

/** Unreal-Engine-style mannequin naming, as used by Quaternius Universal Base Characters. */
export const UE_MANNEQUIN_MAPPING: RigMapping = {
  id: 'ue-mannequin',
  description: 'Unreal Engine mannequin bone naming (Quaternius UBC)',
  bones: {
    root: 'root',
    pelvis: 'pelvis',
    spine_01: 'spine1',
    spine_02: 'spine2',
    spine_03: 'spine3',
    neck_01: 'neck',
    Head: 'head',
    ...ueSided('l'),
    ...ueSided('r'),
  },
};

export const RIG_MAPPINGS: Readonly<Record<string, RigMapping>> = {
  [UE_MANNEQUIN_MAPPING.id]: UE_MANNEQUIN_MAPPING,
};

/**
 * glTF exporters/loaders may sanitise names (e.g. three.js strips "." and
 * spaces). Normalising before lookup keeps mappings robust to that.
 */
export function normaliseBoneName(name: string): string {
  return name.replace(/[\s.:]/g, '_');
}
