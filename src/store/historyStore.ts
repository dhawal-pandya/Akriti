import { create } from 'zustand';
import type { Attachment, FigureData, FigureEntry, FigureTransform, LimbInstance, SceneObject, SkinColour, Wind, FaceExpression, BodyColours, GarmentInstance } from '../types/figure';
import type { BodyShape } from '../types/bodyShape';
import type { Pose, Vec3 } from '../types/pose';
import type { FigureLink } from '../types/link';
import type { CrowdGroup } from '../types/crowd';
import type { SceneSet } from '../types/set';
import { useFigureStore } from './figureStore';
import { useCompositionStore } from './compositionStore';

/**
 * Undo / redo for the composition: every figure (pose, hips, placement, body model,
 * skin, shape, additional arms, attachments), the figures themselves and scene objects.
 *
 * History is recorded by observing the figure and composition stores, not by each UI path, so
 * every edit — gizmo, slider, preset, import — is undoable by construction.
 * Steps are grouped:
 *  - a gizmo drag is one step (explicit gesture begin/end);
 *  - a burst of changes less than COALESCE_MS apart (a slider drag, number
 *    spinner) is one step;
 *  - discrete actions (presets, mirror, resets) call `markHistoryBoundary()`
 *    so they always start a new step.
 * Snapshots hold references, which is safe because store updates are immutable.
 */

export interface HistorySnapshot {
  pose: Pose;
  hips: Vec3;
  transform: FigureTransform;
  bodyModelId: string;
  limbs: LimbInstance[];
  attachments: Attachment[];
  sceneObjects: SceneObject[];
  skin: SkinColour | null;
  shape: BodyShape | null;
  face: FaceExpression | null;
  colours: BodyColours | null;
  garments: GarmentInstance[];
  wind: Wind;
  /** The set behind the figures (Phase 15). */
  set: SceneSet | null;
  /** The composition (Phase 6): every figure, which one is active, the others' data. */
  figures: FigureEntry[];
  activeId: string;
  parked: Record<string, FigureData>;
  links: FigureLink[];
  crowd: CrowdGroup[];
}

interface HistoryState {
  past: HistorySnapshot[];
  future: HistorySnapshot[];
}

export const HISTORY_LIMIT = 200;
export const COALESCE_MS = 500;

export const useHistoryStore = create<HistoryState>()(() => ({ past: [], future: [] }));

let applying = false;
let boundary = true;
let lastChangeAt = 0;
let gestureDepth = 0;
let gestureFresh = false;
let lastWasSculpt = false;

function currentSnapshot(): HistorySnapshot {
  const s = useFigureStore.getState();
  const c = useCompositionStore.getState();
  return {
    pose: s.pose,
    hips: s.hips,
    transform: s.transform,
    bodyModelId: s.bodyModelId,
    limbs: s.limbs,
    attachments: s.attachments,
    sceneObjects: s.sceneObjects,
    skin: s.skin,
    shape: s.shape,
    face: s.face,
    colours: s.colours,
    garments: s.garments,
    wind: s.wind,
    set: s.set,
    figures: c.figures,
    activeId: c.activeId,
    parked: c.parked,
    links: c.links,
    crowd: c.crowd,
  };
}

const KEYS = ['pose', 'hips', 'transform', 'bodyModelId', 'limbs', 'attachments', 'sceneObjects', 'skin', 'shape', 'face', 'colours', 'garments', 'wind', 'set', 'figures', 'activeId', 'parked', 'links', 'crowd'] as const;
const sameSnapshot = (a: HistorySnapshot, b: HistorySnapshot) => KEYS.every((k) => a[k] === b[k]);

/** The composition as last recorded: the "before" of the next change (both stores feed it). */
let last = currentSnapshot();
/** Inside asHistoryStep: everything is one step, however long it takes. */
let stepDepth = 0;

function onChange() {
  if (applying) return;
  const now = currentSnapshot();
  const prev = last;
  if (sameSnapshot(now, prev)) return;
  last = now;
  const t = Date.now();
  // Sculpting is its own undo step: a shape change never merges with a pose edit (and back).
  // Inside one discrete step (e.g. removing a figure swaps in another's shape) it never splits it.
  const sculpt = now.shape !== prev.shape && now.activeId === prev.activeId;
  if (sculpt !== lastWasSculpt && stepDepth === 0) boundary = true;
  lastWasSculpt = sculpt;
  let push: boolean;
  if (stepDepth > 0) {
    push = boundary;
  } else if (gestureDepth > 0) {
    push = gestureFresh;
    gestureFresh = false;
  } else {
    push = boundary || t - lastChangeAt > COALESCE_MS;
  }
  boundary = false;
  lastChangeAt = t;
  if (push) {
    const { past } = useHistoryStore.getState();
    useHistoryStore.setState({ past: [...past, prev].slice(-HISTORY_LIMIT), future: [] });
  }
}

useFigureStore.subscribe(onChange);
useCompositionStore.subscribe(onChange);

function restore(snap: HistorySnapshot) {
  applying = true;
  try {
    const figure = useFigureStore.getState();
    if (figure.bodyModelId !== snap.bodyModelId) figure.setBodyModel(snap.bodyModelId);
    useCompositionStore.setState({ figures: snap.figures, activeId: snap.activeId, parked: snap.parked, links: snap.links, crowd: snap.crowd });
    useFigureStore.setState({ pose: snap.pose, hips: snap.hips, transform: snap.transform, limbs: snap.limbs, attachments: snap.attachments, sceneObjects: snap.sceneObjects, skin: snap.skin, shape: snap.shape, face: snap.face, colours: snap.colours, garments: snap.garments, wind: snap.wind, set: snap.set });
  } finally {
    applying = false;
    boundary = true;
    last = currentSnapshot();
  }
}

/** True while undo / redo restores a snapshot (watchers should not react with edits of their own). */
export function historyApplying(): boolean {
  return applying;
}

export function undo(): boolean {
  const { past, future } = useHistoryStore.getState();
  const target = past.at(-1);
  if (!target) return false;
  const current = currentSnapshot();
  restore(target);
  useHistoryStore.setState({ past: past.slice(0, -1), future: [current, ...future] });
  return true;
}

export function redo(): boolean {
  const { past, future } = useHistoryStore.getState();
  const target = future[0];
  if (!target) return false;
  const current = currentSnapshot();
  restore(target);
  useHistoryStore.setState({ past: [...past, current], future: future.slice(1) });
  return true;
}

/** The next change starts a new undo step. */
export function markHistoryBoundary(): void {
  boundary = true;
}

/**
 * Applies a change that completes the most recent step instead of starting a
 * new one: e.g. contacts re-solved once a newly chosen body has loaded. Undo
 * then reverts the step and this change together.
 */
export function amendLastStep(fn: () => void): void {
  const was = applying;
  applying = true;
  try {
    fn();
  } finally {
    applying = was;
    if (!was) last = currentSnapshot();
  }
}

/** Runs a discrete edit as exactly one undo step. */
export function asHistoryStep(fn: () => void): void {
  if (stepDepth === 0) boundary = true;
  stepDepth++;
  try {
    fn();
  } finally {
    stepDepth--;
    if (stepDepth === 0) boundary = true;
  }
}

/** Everything between begin and end (e.g. one gizmo drag) is one undo step. */
export function beginHistoryGesture(): void {
  gestureDepth++;
  if (gestureDepth === 1) gestureFresh = true;
}

export function endHistoryGesture(): void {
  gestureDepth = Math.max(0, gestureDepth - 1);
  if (gestureDepth === 0) boundary = true;
}

/** Forgets all steps (a different project was opened). */
export function clearHistory(): void {
  useHistoryStore.setState({ past: [], future: [] });
  last = currentSnapshot();
  boundary = true;
  gestureDepth = 0;
}

/** Applies state without recording a step (loading a project). */
export function withoutHistory(fn: () => void): void {
  applying = true;
  try {
    fn();
  } finally {
    applying = false;
    boundary = true;
    last = currentSnapshot();
  }
}
