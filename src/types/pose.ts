import type { CanonicalJointId } from '../engine/rigging/canonicalRig';

/** Rotation offset from a joint's rest orientation, in degrees, local axes, XYZ order. */
export interface JointRotation {
  x: number;
  y: number;
  z: number;
}

/**
 * A pose is a sparse map of joint rotation offsets relative to the rig's rest
 * pose. Joints that are absent are at rest. This is plain data — never a
 * Three.js object — so it can be saved, diffed, undone and exported.
 */
export type Pose = Partial<Record<CanonicalJointId, JointRotation>>;

export const ZERO_ROTATION: Readonly<JointRotation> = Object.freeze({ x: 0, y: 0, z: 0 });
