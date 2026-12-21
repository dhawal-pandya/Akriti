import type { Pose } from '../../types/pose';

/**
 * Phase 0 rig-validation pose. Its only purpose is to prove that state-driven
 * joint rotations reach the skinned mesh (arms, elbows, spine, neck, legs and
 * fingers). It is not an artistic preset.
 *
 * Offsets are in each bone's local rest frame. Bone-local axes in the UE
 * mannequin rig are not intuitive (bones point along +Y); Phase 1 introduces
 * per-joint axis normalisation so user-facing X/Y/Z are anatomically meaningful.
 */
export const RIG_CHECK_POSE: Pose = {
  'upperArm.L': { x: 0, y: 0, z: -65 },
  'forearm.L': { x: 70, y: 0, z: 0 },
  'upperArm.R': { x: 0, y: 0, z: 65 },
  'forearm.R': { x: 70, y: 0, z: 0 },
  'spine2': { x: 12, y: 0, z: 0 },
  'neck': { x: -10, y: 0, z: 0 },
  'head': { x: 0, y: 0, z: 18 },
  'thigh.L': { x: -35, y: 0, z: 0 },
  'shin.L': { x: 50, y: 0, z: 0 },
  'index1.R': { x: 0, y: 0, z: -60 },
  'middle1.R': { x: 0, y: 0, z: -60 },
};
