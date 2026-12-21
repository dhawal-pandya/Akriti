import { Quaternion, type Bone, type Object3D } from 'three';
import type { Pose } from '../../types/pose';
import { CANONICAL_JOINTS, type CanonicalJointId } from './canonicalRig';
import { hasJointFrame, jointRotationToQuaternion } from './jointFrames';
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
 * instance. Captured once, at rest, so poses are always applied as offsets
 * from rest — applying the same pose twice gives the same result.
 */
export interface RigBinding {
  /** The figure's root object (the frame "figure space" is measured in). */
  root: Object3D;
  bones: ReadonlyMap<CanonicalJointId, Bone>;
  /** Reverse lookup for picking: bone → canonical joint. */
  jointOfBone: ReadonlyMap<Bone, CanonicalJointId>;
  /** Rest local rotation of each bone. */
  rest: ReadonlyMap<CanonicalJointId, Quaternion>;
  /** Rest rotation of each bone's PARENT, relative to the figure root. */
  parentRestInRoot: ReadonlyMap<CanonicalJointId, Quaternion>;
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

/** Rotation of `obj` relative to `root` (product of local rotations between them). */
export function rotationInRoot(obj: Object3D | null, root: Object3D, target = new Quaternion()): Quaternion {
  target.identity();
  const chain: Object3D[] = [];
  for (let o = obj; o && o !== root; o = o.parent) chain.push(o);
  for (let i = chain.length - 1; i >= 0; i--) target.multiply(chain[i]!.quaternion);
  return target;
}

/** Must be called while the skeleton is in its rest pose (i.e. on a fresh clone). */
export function bindRig(root: Object3D, mapping: RigMapping): RigBinding {
  const lookup = new Map<string, CanonicalJointId>();
  for (const [source, canonical] of Object.entries(mapping.bones)) {
    lookup.set(normaliseBoneName(source), canonical);
  }

  const bones = new Map<CanonicalJointId, Bone>();
  const jointOfBone = new Map<Bone, CanonicalJointId>();
  const rest = new Map<CanonicalJointId, Quaternion>();
  const parentRestInRoot = new Map<CanonicalJointId, Quaternion>();
  const mapped: RigReport['mapped'] = [];
  const unmapped: string[] = [];

  const allBones = collectBones(root);
  for (const bone of allBones) {
    const id = lookup.get(normaliseBoneName(bone.name));
    if (id && !bones.has(id)) {
      bones.set(id, bone);
      jointOfBone.set(bone, id);
      rest.set(id, bone.quaternion.clone());
      parentRestInRoot.set(id, rotationInRoot(bone.parent, root));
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
    root,
    bones,
    jointOfBone,
    rest,
    parentRestInRoot,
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

const _q = new Quaternion();
const _pInv = new Quaternion();

/**
 * Sets every bound bone to its rest rotation plus the pose offset, where the
 * offset is a rotation about the rest-pose figure axes carried by the parent:
 *
 *   local = P⁻¹ · q · P · restLocal      (P = parent's rest rotation in figure space)
 *
 * Joints absent from the pose return to rest. Returns the number of bones written.
 */
export function applyPose(binding: RigBinding, pose: Pose): number {
  let written = 0;
  for (const [id, bone] of binding.bones) {
    const restQ = binding.rest.get(id);
    const parentQ = binding.parentRestInRoot.get(id);
    if (!restQ || !parentQ) continue;
    const r = pose[id];
    if (r && hasJointFrame(id) && (r.x !== 0 || r.y !== 0 || r.z !== 0)) {
      jointRotationToQuaternion(id, r, _q);
      _pInv.copy(parentQ).invert();
      bone.quaternion.copy(_pInv).multiply(_q).multiply(parentQ).multiply(restQ);
    } else {
      bone.quaternion.copy(restQ);
    }
    written++;
  }
  return written;
}
