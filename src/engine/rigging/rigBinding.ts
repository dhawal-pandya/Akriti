import { Bone, Euler, MathUtils, Quaternion, type Object3D } from 'three';
import type { Pose } from '../../types/pose';
import { CANONICAL_JOINTS, type CanonicalJointId } from './canonicalRig';
import { normaliseBoneName, type RigMapping } from './rigMappings';

/** Plain-data summary of how a loaded skeleton maps onto the canonical rig. */
export interface RigReport {
  mappingId: string;
  totalBones: number;
  mapped: { id: CanonicalJointId; sourceName: string }[];
  missingRequired: CanonicalJointId[];
  missingOptional: CanonicalJointId[];
  unmappedSourceBones: string[];
  supported: boolean;
}

/**
 * Runtime link between canonical joint IDs and the bones of one loaded figure
 * instance. Holds rest orientations so poses are always applied as offsets
 * from rest — applying the same pose twice gives the same result.
 */
export interface RigBinding {
  bones: ReadonlyMap<CanonicalJointId, Bone>;
  rest: ReadonlyMap<CanonicalJointId, Quaternion>;
  report: RigReport;
}

export function collectBones(root: Object3D): Bone[] {
  const bones: Bone[] = [];
  const seen = new Set<string>();
  root.traverse((o) => {
    if ((o as Bone).isBone && !seen.has(o.uuid)) {
      seen.add(o.uuid);
      bones.push(o as Bone);
    }
  });
  return bones;
}

export function bindRig(root: Object3D, mapping: RigMapping): RigBinding {
  const lookup = new Map<string, CanonicalJointId>();
  for (const [source, canonical] of Object.entries(mapping.bones)) {
    lookup.set(normaliseBoneName(source), canonical);
  }

  const bones = new Map<CanonicalJointId, Bone>();
  const rest = new Map<CanonicalJointId, Quaternion>();
  const mapped: RigReport['mapped'] = [];
  const unmapped: string[] = [];

  const allBones = collectBones(root);
  for (const bone of allBones) {
    const id = lookup.get(normaliseBoneName(bone.name));
    if (id && !bones.has(id)) {
      bones.set(id, bone);
      rest.set(id, bone.quaternion.clone());
      mapped.push({ id, sourceName: bone.name });
    } else {
      unmapped.push(bone.name);
    }
  }

  const missingRequired: CanonicalJointId[] = [];
  const missingOptional: CanonicalJointId[] = [];
  for (const joint of CANONICAL_JOINTS) {
    if (bones.has(joint.id)) continue;
    (joint.required ? missingRequired : missingOptional).push(joint.id);
  }

  return {
    bones,
    rest,
    report: {
      mappingId: mapping.id,
      totalBones: allBones.length,
      mapped,
      missingRequired,
      missingOptional,
      unmappedSourceBones: unmapped,
      supported: missingRequired.length === 0,
    },
  };
}

const _euler = new Euler();
const _delta = new Quaternion();

/**
 * Sets every bound bone to rest × offset(pose[joint]). Joints absent from the
 * pose return to rest. Returns the number of bones written.
 */
export function applyPose(binding: RigBinding, pose: Pose): number {
  let written = 0;
  for (const [id, bone] of binding.bones) {
    const restQ = binding.rest.get(id);
    if (!restQ) continue;
    const r = pose[id];
    if (r) {
      _euler.set(MathUtils.degToRad(r.x), MathUtils.degToRad(r.y), MathUtils.degToRad(r.z), 'XYZ');
      _delta.setFromEuler(_euler);
      bone.quaternion.copy(restQ).multiply(_delta);
    } else {
      bone.quaternion.copy(restQ);
    }
    written++;
  }
  return written;
}
