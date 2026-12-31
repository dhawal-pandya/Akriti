import type { CanonicalJointId } from '../../engine/rigging/canonicalRig';
import { clampRotation, type Axis } from '../../engine/rigging/jointFrames';
import { getFigureRuntime } from '../../engine/scene/figureRuntime';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep } from '../../store/historyStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { ZERO_ROTATION, type JointRotation, type Pose, type PoseData, type Vec3 } from '../../types/pose';
import { copyLimbToOtherSide, limbJointIds, mirrorFigure, mirrorPose } from './poseOps';

/**
 * Pose editing operations. Every UI path (gizmo, sliders, numeric input,
 * reset buttons, presets, imports) goes through these, so limits, history and
 * semantics are identical regardless of how the user edits the pose.
 */

function limbOf(limbId: string | undefined) {
  return limbId ? useFigureStore.getState().limbs.find((l) => l.id === limbId) : undefined;
}

/** Current rotation of a base joint, or of a joint of an additional arm. */
export function getJointRotation(id: CanonicalJointId, limbId?: string): JointRotation {
  if (limbId) return limbOf(limbId)?.pose[id] ?? ZERO_ROTATION;
  return useFigureStore.getState().pose[id] ?? ZERO_ROTATION;
}

/** Sets a joint's full rotation, clamped to anatomical limits when they are on. */
export function setJoint(id: CanonicalJointId, rotation: JointRotation, limbId?: string): void {
  let limited = useWorkspaceStore.getState().limitsEnabled ? clampRotation(id, rotation) : rotation;
  // Body parts stay out of the body (same switch as the joint limits).
  const runtime = getFigureRuntime();
  if (useWorkspaceStore.getState().limitsEnabled && runtime?.limitJoint && runtime.bodyModelId === useFigureStore.getState().bodyModelId) {
    limited = runtime.limitJoint(id, getJointRotation(id, limbId), limited, limbId);
  }
  if (limbId) {
    if (limbOf(limbId)) useFigureStore.getState().setLimbJointRotation(limbId, id, limited);
    return;
  }
  useFigureStore.getState().setJointRotation(id, limited);
}

/** Sets a single axis of a joint. */
export function setJointAxis(id: CanonicalJointId, axis: Axis, degrees: number, limbId?: string): void {
  if (!Number.isFinite(degrees)) return;
  setJoint(id, { ...getJointRotation(id, limbId), [axis]: degrees }, limbId);
}

export function resetJoint(id: CanonicalJointId, limbId?: string): void {
  asHistoryStep(() => {
    if (limbId) useFigureStore.getState().resetLimbJoints(limbId, [id]);
    else useFigureStore.getState().resetJoints([id]);
  });
}

/** The joint and every canonical descendant (e.g. shoulder → elbow, wrist, fingers). */
export const limbJoints = limbJointIds;

export function resetLimb(id: CanonicalJointId, limbId?: string): void {
  asHistoryStep(() => {
    if (limbId) useFigureStore.getState().resetLimbJoints(limbId, limbJointIds(id));
    else useFigureStore.getState().resetJoints(limbJointIds(id));
  });
}

/** Rest pose: every joint and the hips back to rest. Placement is kept. */
export function resetWholePose(): void {
  asHistoryStep(() => useFigureStore.getState().resetPose());
}

/** Reflects the whole figure left ↔ right: pose, hips, additional arms and attachments. */
export function mirrorWholePose(): void {
  const { pose, hips, limbs, attachments } = useFigureStore.getState();
  const m = mirrorFigure({ joints: pose, hips, limbs, attachments });
  asHistoryStep(() => useFigureStore.setState({ pose: m.joints, hips: m.hips, limbs: m.limbs, attachments: m.attachments }));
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
  const { pose, hips, setHips, transform } = useFigureStore.getState();
  // A rider sits on its creature's seat, not on the floor.
  if (transform.rides) return;
  const y = groundedHipsY(pose, hips, hips[1]);
  if (y !== hips[1]) asHistoryStep(() => setHips([hips[0], y, hips[2]]));
}

/**
 * Replaces the pose (joints + hips) as one undo step. With `ground`, the hips
 * height is re-measured on the current body so the pose rests on the floor
 * (bodies differ in leg length); the stored height is the fallback.
 */
export function applyPoseData(data: PoseData, options: { ground?: boolean; lift?: number; limbPoses?: Record<string, Pose> } = {}): number {
  let hips: Vec3 = [...data.hips];
  // A rider's pelvis sits on its creature's seat: no floor to rest on (Phase 14, task 9).
  const riding = useFigureStore.getState().transform.rides !== undefined;
  if (options.ground && riding) hips = [0, 0, 0];
  // Airborne poses: grounded, then lifted (the stored height already includes the lift).
  else if (options.ground) hips = [hips[0], options.lift ? round4(groundedHipsY(data.joints, [hips[0], hips[1] - options.lift, hips[2]], hips[1] - options.lift) + options.lift) : groundedHipsY(data.joints, hips, hips[1]), hips[2]];
  let skipped = 0;
  asHistoryStep(() => {
    const store = useFigureStore.getState();
    store.setPoseData({ joints: data.joints, hips });
    if (options.limbPoses) {
      const byId = new Map(store.limbs.map((l) => [l.id, l]));
      const limbs = store.limbs.map((l) => {
        const p = options.limbPoses![l.id];
        if (!p) return l;
        // A pose saved on an arm of the other side is mirrored onto this one (a head's joints have no side).
        const sideOk = l.template === 'head' || Object.keys(p).every((k) => k.endsWith(`.${l.side}`));
        return { ...l, pose: structuredClone(sideOk ? p : mirrorPose(p)) };
      });
      skipped = Object.keys(options.limbPoses).filter((id) => !byId.has(id)).length;
      useFigureStore.setState({ limbs });
    }
  });
  return skipped;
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
