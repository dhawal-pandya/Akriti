import type { AttachmentTransform } from '../../types/figure';
import type { BodyProbe } from '../rigging/bodyProbe';
import type { Pose, Vec3 } from '../../types/pose';

/**
 * Narrow, read-only queries that need the loaded figure geometry (not state).
 * The renderer registers an implementation while a figure is mounted; callers
 * must cope with `null` (no WebGL, model still loading) by falling back to
 * stored data. Results are written to state by the caller — the scene never
 * becomes the source of truth.
 */
export interface FigureRuntime {
  /** The body model this runtime measures. */
  bodyModelId: string;
  /**
   * Runs `fn` with a probe of the real skinned mesh (it may pose the skeleton
   * freely), then puts the stored pose back on screen.
   */
  withProbe<T>(fn: (probe: BodyProbe) => T): T;
  /**
   * The hips height offset (Y) that puts the lowest point of `pose` exactly
   * on the floor, keeping the hips' X/Z offset.
   */
  groundedHipsY: (pose: Pose, hips: Readonly<Vec3>) => number;
  /** Where an attached item is in the world right now (for detaching it in place). */
  attachmentWorld?: (id: string) => AttachmentTransform | null;
}

let current: FigureRuntime | null = null;
const listeners = new Set<(runtime: FigureRuntime) => void>();

/** Called whenever a figure's runtime becomes available (e.g. after a body switch loads). Returns an unsubscribe. */
export function onFigureRuntime(listener: (runtime: FigureRuntime) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function registerFigureRuntime(runtime: FigureRuntime): () => void {
  current = runtime;
  for (const l of [...listeners]) l(runtime);
  return () => {
    if (current === runtime) current = null;
  };
}

export function getFigureRuntime(): FigureRuntime | null {
  return current;
}
