import { CANONICAL_JOINT_MAP } from '../../engine/rigging/canonicalRig';
import { CREATURE_JOINT_MAP } from '../../engine/creatures/creatureJoints';
import type { JointRef, LimbInstance } from '../../types/figure';
import { limbLabel } from './limbActions';

/** "Right hand", or "Left arm 3 · Hand" for a joint of an additional arm. */
export function jointRefLabel(ref: JointRef, limbs: readonly LimbInstance[]): string {
  const label = CANONICAL_JOINT_MAP.get(ref.jointId)?.label ?? CREATURE_JOINT_MAP.get(ref.jointId)?.label ?? ref.jointId;
  if (!ref.limbId) return label;
  const limb = limbs.find((l) => l.id === ref.limbId);
  const short = label.replace(/^(Left|Right) /, '');
  return `${limb ? limbLabel(limb, limbs) : 'Missing arm'} · ${short.charAt(0).toUpperCase()}${short.slice(1)}`;
}
