import { presetPoseData, type PosePreset } from '../../data/presets/poses';
import { detectContacts, solveContacts, type Contact } from '../../engine/posing/contacts';
import { getFigureRuntime, hasProbe, onFigureRuntime, type FigureRuntime, type ProbedRuntime } from '../../engine/scene/figureRuntime';
import { useFigureStore } from '../../store/figureStore';
import { amendLastStep } from '../../store/historyStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { Pose, Vec3 } from '../../types/pose';
import type { BodyShape } from '../../types/bodyShape';
import { bodyKeyOf } from '../../data/bodies/shapeParams';
import { applyPoseData } from './poseActions';
import { addAttachment } from '../accessories/attachmentActions';

/**
 * Contacts in the app (Phase 5.3): presets and mudras re-establish what must
 * touch on the figure's actual body, and switching body carries over the
 * contacts the pose made on the old one. Without a renderer (no WebGL, model
 * loading) the stored values are used unchanged.
 */

const limits = () => useWorkspaceStore.getState().limitsEnabled;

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

/** The figure's current body key (body id, or `<id>~<shape>` when reshaped). */
export const currentBodyKey = (): string => {
  const s = useFigureStore.getState();
  return bodyKeyOf(s.bodyModelId, s.shape);
};

/** The displayed body's runtime, if it is the one the store describes (not one still loading or reshaping). */
const liveRuntime = (): ProbedRuntime | null => {
  const runtime = getFigureRuntime();
  return hasProbe(runtime) && (runtime.bodyKey ?? runtime.bodyModelId) === currentBodyKey() ? runtime : null;
};

/** `joints` with `contacts` re-established on the figure's current body (unchanged when they already hold). */
export function solveOnFigure(joints: Pose, hips: Vec3, contacts: readonly Contact[] | undefined): Pose {
  const runtime = liveRuntime();
  if (!runtime || !contacts?.length) return joints;
  return runtime.withProbe((probe) => timed(() => solveContacts(probe, joints, hips, contacts, { limits: limits() })).joints);
}

/**
 * Applies a pose preset: the body's values, contacts re-established, grounded
 * (or lifted, for airborne poses); one undo step. Items the pose holds are put
 * in its hands when those hands are empty.
 */
export function applyPreset(preset: PosePreset): void {
  const data = presetPoseData(preset, useFigureStore.getState().bodyModelId);
  const hips: Vec3 = [...data.hips];
  applyPoseData({ joints: solveOnFigure(data.joints, hips, preset.contacts), hips }, { ground: preset.ground, lift: preset.airborne });
  if (!preset.holds?.length) return;
  amendLastStep(() => {
    for (const h of preset.holds!) {
      const hand = `hand.${h.side}`;
      if (useFigureStore.getState().attachments.some((a) => a.target.jointId === hand && !a.target.limbId)) continue;
      addAttachment(h.assetId, { jointId: hand }, { select: false });
    }
    // The pose's own grip stays (adding an item may shape the hand for it).
    const s = useFigureStore.getState();
    s.setPoseData({ joints: { ...s.pose, ...pickHands(data.joints) }, hips: s.hips });
  });
}

/** The hand and finger joints of a pose. */
function pickHands(joints: Pose): Pose {
  return Object.fromEntries(Object.entries(joints).filter(([id]) => /^(hand|thumb|index|middle|ring|pinky)\d?\.(L|R)$/.test(id)));
}

/** What the pose makes on the figure's body now (contacts, standing on the floor); null without a renderer. */
export function measureFigureContacts(): { contacts: Contact[]; grounded: boolean } | null {
  const runtime = liveRuntime();
  if (!runtime) return null;
  const s = useFigureStore.getState();
  return runtime.withProbe((probe) => {
    probe.set(s.pose, s.hips);
    return { contacts: detectContacts(probe), grounded: Math.abs(probe.lowest()) < 0.01 };
  });
}

// ---- body switch and reshaping -------------------------------------------------

interface Carry {
  /** The body key the contacts are re-established on. */
  bodyKey: string;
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
  carry(bodyKeyOf(nextBodyModelId, useFigureStore.getState().shape));
}

/** As `carryContactsTo`, for a change of body shape (sculpting). */
export function carryContactsToShape(next: BodyShape | null): void {
  carry(bodyKeyOf(useFigureStore.getState().bodyModelId, next));
}

function carry(nextKey: string): void {
  const runtime = liveRuntime();
  const s = useFigureStore.getState();
  if (!runtime) {
    // Mid-drag the displayed body may lag a step: keep the contacts found on the last settled body.
    if (pending) pending = { ...pending, bodyKey: nextKey };
    return;
  }
  const measured = runtime.withProbe((probe) => {
    probe.set(s.pose, s.hips);
    return { contacts: detectContacts(probe), grounded: Math.abs(probe.lowest()) < 0.01 };
  });
  pending = { bodyKey: nextKey, ...measured };
  unsubscribe ??= onFigureRuntime(resolvePending);
}

/** Forgets contacts waiting for a body to load (another figure is now being edited). */
export function cancelPendingContacts(): void {
  pending = null;
}

function resolvePending(runtime: FigureRuntime): void {
  const carry = pending;
  if (!carry || !hasProbe(runtime) || (runtime.bodyKey ?? runtime.bodyModelId) !== carry.bodyKey) return;
  pending = null;
  const s = useFigureStore.getState();
  if (currentBodyKey() !== carry.bodyKey) return;
  const joints = carry.contacts.length
    ? runtime.withProbe((probe) => timed(() => solveContacts(probe, s.pose, s.hips, carry.contacts, { limits: limits() })).joints)
    : s.pose;
  let hips: Vec3 = s.hips;
  if (carry.grounded) {
    const y = runtime.groundedHipsY(joints, s.hips);
    if (Number.isFinite(y)) hips = [s.hips[0], Math.round(y * 1e4) / 1e4, s.hips[2]];
  }
  if (joints === s.pose && hips === s.hips) return;
  // Part of the body switch or reshape: one undo step reverts both.
  amendLastStep(() => useFigureStore.getState().setPoseData({ joints, hips }));
}
