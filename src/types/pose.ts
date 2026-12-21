import type { CanonicalJointId } from '../engine/rigging/canonicalRig';

/**
 * Rotation offset from a joint's rest orientation, in degrees. Axis meaning is
 * anatomical and per joint (ADR 0005, src/engine/rigging/jointFrames.ts).
 */
export interface JointRotation {
  x: number;
  y: number;
  z: number;
}

/**
 * Joint rotations: a sparse map of offsets relative to the rig's rest pose.
 * Joints that are absent are at rest. This is plain data — never a Three.js
 * object — so it can be saved, diffed, undone and exported.
 */
export type Pose = Partial<Record<CanonicalJointId, JointRotation>>;

export type Vec3 = [number, number, number];

/**
 * A complete pose: joint rotations plus the hips (pelvis) offset from its rest
 * position, in metres, in figure space (+X figure's left, +Y up, +Z front).
 * The hips offset is what lets a pose crouch, kneel or sit without moving the
 * figure's placement in the scene.
 */
export interface PoseData {
  joints: Pose;
  hips: Vec3;
}

export const ZERO_ROTATION: Readonly<JointRotation> = Object.freeze({ x: 0, y: 0, z: 0 });
export const ZERO_VEC3: Readonly<Vec3> = Object.freeze([0, 0, 0]) as unknown as Readonly<Vec3>;

export const isZeroRotation = (r: JointRotation) => r.x === 0 && r.y === 0 && r.z === 0;
