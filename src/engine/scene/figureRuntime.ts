import type { AttachmentTransform } from '../../types/figure';
import type { Pose, Vec3 } from '../../types/pose';

/**
 * Narrow, read-only queries that need the loaded figure geometry (not state).
 * The renderer registers an implementation while a figure is mounted; callers
 * must cope with `null` (no WebGL, model still loading) by falling back to
 * stored data. Results are written to state by the caller — the scene never
 * becomes the source of truth.
 */
export interface FigureRuntime {
  /**
   * The hips height offset (Y) that puts the lowest point of `pose` exactly
   * on the floor, keeping the hips' X/Z offset.
   */
  groundedHipsY: (pose: Pose, hips: Readonly<Vec3>) => number;
  /** Where an attached item is in the world right now (for detaching it in place). */
  attachmentWorld?: (id: string) => AttachmentTransform | null;
}

let current: FigureRuntime | null = null;

export function registerFigureRuntime(runtime: FigureRuntime): () => void {
  current = runtime;
  return () => {
    if (current === runtime) current = null;
  };
}

export function getFigureRuntime(): FigureRuntime | null {
  return current;
}
