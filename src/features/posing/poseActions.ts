import { CANONICAL_JOINTS, type CanonicalJointId } from '../../engine/rigging/canonicalRig';
import { clampRotation, type Axis } from '../../engine/rigging/jointFrames';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { ZERO_ROTATION, type JointRotation } from '../../types/pose';

/**
 * Pose editing operations. Every UI path (gizmo, sliders, numeric input,
 * reset buttons) goes through these, so limits and semantics are identical
 * regardless of how the user manipulates a joint.
 */

export function getJointRotation(id: CanonicalJointId): JointRotation {
  return useFigureStore.getState().pose[id] ?? ZERO_ROTATION;
}

/** Sets a joint's full rotation, clamped to anatomical limits when they are on. */
export function setJoint(id: CanonicalJointId, rotation: JointRotation): void {
  const limited = useWorkspaceStore.getState().limitsEnabled ? clampRotation(id, rotation) : rotation;
  useFigureStore.getState().setJointRotation(id, limited);
}

/** Sets a single axis of a joint. */
export function setJointAxis(id: CanonicalJointId, axis: Axis, degrees: number): void {
  if (!Number.isFinite(degrees)) return;
  setJoint(id, { ...getJointRotation(id), [axis]: degrees });
}

export function resetJoint(id: CanonicalJointId): void {
  useFigureStore.getState().resetJoints([id]);
}

/** The joint and every canonical descendant (e.g. shoulder → elbow, wrist, fingers). */
export function limbJoints(id: CanonicalJointId): CanonicalJointId[] {
  const out = [id];
  for (let i = 0; i < out.length; i++) {
    for (const j of CANONICAL_JOINTS) if (j.parent === out[i]) out.push(j.id);
  }
  return out;
}

export function resetLimb(id: CanonicalJointId): void {
  useFigureStore.getState().resetJoints(limbJoints(id));
}

/**
 * Re-applies limits to the whole pose (used when limits are switched back on,
 * so the stored pose never silently violates the active constraints).
 */
export function enforceLimits(): void {
  const { pose, setPose } = useFigureStore.getState();
  const next: typeof pose = {};
  for (const [id, r] of Object.entries(pose)) if (r) next[id] = clampRotation(id, r);
  setPose(next);
}
