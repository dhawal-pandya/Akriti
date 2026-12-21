import type { CanonicalJointId } from '../../engine/rigging/canonicalRig';
import { clampRotation, type Axis } from '../../engine/rigging/jointFrames';
import { getFigureRuntime } from '../../engine/scene/figureRuntime';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep } from '../../store/historyStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { ZERO_ROTATION, type JointRotation, type Pose, type PoseData, type Vec3 } from '../../types/pose';
import { copyLimbToOtherSide, limbJointIds, mirrorPoseData } from './poseOps';

/**
 * Pose editing operations. Every UI path (gizmo, sliders, numeric input,
 * reset buttons, presets, imports) goes through these, so limits, history and
 * semantics are identical regardless of how the user edits the pose.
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
  asHistoryStep(() => useFigureStore.getState().resetJoints([id]));
}

/** The joint and every canonical descendant (e.g. shoulder → elbow, wrist, fingers). */
export const limbJoints = limbJointIds;

export function resetLimb(id: CanonicalJointId): void {
  asHistoryStep(() => useFigureStore.getState().resetJoints(limbJointIds(id)));
}

/** Rest pose: every joint and the hips back to rest. Placement is kept. */
export function resetWholePose(): void {
  asHistoryStep(() => useFigureStore.getState().resetPose());
}

/** Reflects the whole pose left ↔ right. */
export function mirrorWholePose(): void {
  const { pose, hips, setPoseData } = useFigureStore.getState();
  asHistoryStep(() => setPoseData(mirrorPoseData({ joints: pose, hips })));
}

/** Copies the selected limb's pose onto the same limb on the other side, mirrored. */
export function copyLimbToOther(id: CanonicalJointId): void {
  const { pose, setPose } = useFigureStore.getState();
  asHistoryStep(() => setPose(copyLimbToOtherSide(pose, id)));
}

export function setHipsAxis(index: 0 | 1 | 2, metres: number): void {
  if (!Number.isFinite(metres)) return;
  const { hips, setHips } = useFigureStore.getState();
  const next: Vec3 = [...hips];
  next[index] = Math.max(-1.5, Math.min(1.5, metres));
  setHips(next);
}

export function resetHips(): void {
  asHistoryStep(() => useFigureStore.getState().setHips([0, 0, 0]));
}

const round4 = (n: number) => Math.round(n * 1e4) / 1e4;

/**
 * Hips height that rests the posed figure on the floor, measured from the
 * figure's geometry; `fallback` when the renderer is unavailable.
 */
function groundedHipsY(joints: Pose, hips: Vec3, fallback: number): number {
  const runtime = getFigureRuntime();
  if (!runtime) return fallback;
  const y = runtime.groundedHipsY(joints, hips);
  return Number.isFinite(y) ? round4(y) : fallback;
}

/** Moves the hips up or down so the lowest part of the figure touches the floor. */
export function dropToFloor(): void {
  const { pose, hips, setHips } = useFigureStore.getState();
  const y = groundedHipsY(pose, hips, hips[1]);
  if (y !== hips[1]) asHistoryStep(() => setHips([hips[0], y, hips[2]]));
}

/**
 * Replaces the pose (joints + hips) as one undo step. With `ground`, the hips
 * height is re-measured on the current body so the pose rests on the floor
 * (bodies differ in leg length); the stored height is the fallback.
 */
export function applyPoseData(data: PoseData, options: { ground?: boolean } = {}): void {
  let hips: Vec3 = [...data.hips];
  if (options.ground) hips = [hips[0], groundedHipsY(data.joints, hips, hips[1]), hips[2]];
  asHistoryStep(() => useFigureStore.getState().setPoseData({ joints: data.joints, hips }));
}

/**
 * Re-applies limits to the whole pose (used when limits are switched back on,
 * so the stored pose never silently violates the active constraints).
 */
export function enforceLimits(): void {
  const { pose, setPose } = useFigureStore.getState();
  const next: typeof pose = {};
  for (const [id, r] of Object.entries(pose)) if (r) next[id] = clampRotation(id, r);
  asHistoryStep(() => setPose(next));
}
