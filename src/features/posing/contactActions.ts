import { presetPoseData, type PosePreset } from '../../data/presets/poses';
import { detectContacts, solveContacts, type Contact } from '../../engine/posing/contacts';
import { getFigureRuntime, onFigureRuntime, type FigureRuntime } from '../../engine/scene/figureRuntime';
import { useFigureStore } from '../../store/figureStore';
import { amendLastStep } from '../../store/historyStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { Pose, Vec3 } from '../../types/pose';
import { applyPoseData } from './poseActions';

/**
 * Contacts in the app (Phase 5.3): presets and mudras re-establish what must
 * touch on the figure's actual body, and switching body carries over the
 * contacts the pose made on the old one. Without a renderer (no WebGL, model
 * loading) the stored values are used unchanged.
 */

const limits = () => useWorkspaceStore.getState().limitsEnabled;

/** `joints` with `contacts` re-established on the figure's current body (unchanged when they already hold). */
/** How long the last contact solve took (ms, main thread): read by the performance tests. */
export const solveTiming = { lastMs: 0 };
function timed<T>(fn: () => T): T {
  const t0 = performance.now();
  try {
    return fn();
  } finally {
    solveTiming.lastMs = performance.now() - t0;
  }
}

export function solveOnFigure(joints: Pose, hips: Vec3, contacts: readonly Contact[] | undefined): Pose {
  const runtime = getFigureRuntime();
  if (!runtime || !contacts?.length || runtime.bodyModelId !== useFigureStore.getState().bodyModelId) return joints;
  return runtime.withProbe((probe) => timed(() => solveContacts(probe, joints, hips, contacts, { limits: limits() })).joints);
}

/** Applies a pose preset: the body's values, contacts re-established, grounded; one undo step. */
export function applyPreset(preset: PosePreset): void {
  const data = presetPoseData(preset, useFigureStore.getState().bodyModelId);
  const hips: Vec3 = [...data.hips];
  applyPoseData({ joints: solveOnFigure(data.joints, hips, preset.contacts), hips }, { ground: preset.ground });
}

// ---- body switch -------------------------------------------------------------

interface Carry {
  bodyModelId: string;
  contacts: Contact[];
  grounded: boolean;
}

let pending: Carry | null = null;
let unsubscribe: (() => void) | null = null;

/**
 * Before the body changes: what the pose makes on the current body (contacts,
 * standing on the floor), to re-establish on `nextBodyModelId` once it loads.
 */
export function carryContactsTo(nextBodyModelId: string): void {
  const runtime = getFigureRuntime();
  const s = useFigureStore.getState();
  if (!runtime || runtime.bodyModelId !== s.bodyModelId) {
    pending = null;
    return;
  }
  const measured = runtime.withProbe((probe) => {
    probe.set(s.pose, s.hips);
    return { contacts: detectContacts(probe), lowest: probe.lowest() };
  });
  pending = { bodyModelId: nextBodyModelId, contacts: measured.contacts, grounded: Math.abs(measured.lowest) < 0.01 };
  unsubscribe ??= onFigureRuntime(resolvePending);
}

function resolvePending(runtime: FigureRuntime): void {
  const carry = pending;
  if (!carry || runtime.bodyModelId !== carry.bodyModelId) return;
  pending = null;
  const s = useFigureStore.getState();
  if (s.bodyModelId !== carry.bodyModelId) return;
  const joints = carry.contacts.length
    ? runtime.withProbe((probe) => timed(() => solveContacts(probe, s.pose, s.hips, carry.contacts, { limits: limits() })).joints)
    : s.pose;
  let hips: Vec3 = s.hips;
  if (carry.grounded) {
    const y = runtime.groundedHipsY(joints, s.hips);
    if (Number.isFinite(y)) hips = [s.hips[0], Math.round(y * 1e4) / 1e4, s.hips[2]];
  }
  if (joints === s.pose && hips === s.hips) return;
  // Part of the body switch: one undo step reverts both.
  amendLastStep(() => useFigureStore.getState().setPoseData({ joints, hips }));
}
