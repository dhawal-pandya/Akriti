import type { AttachmentTransform } from '../../types/figure';
import type { BodyProbe } from '../rigging/bodyProbe';
import type { JointRotation, Pose, Vec3 } from '../../types/pose';
import type { Vector3 } from 'three';
import type { BodyFits } from '../fitting/fitBody';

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
   * freely), then puts the stored pose back on screen. Human bodies only (a
   * creature has none: no contacts or fits are measured on it).
   */
  withProbe?<T>(fn: (probe: BodyProbe) => T): T;
  /**
   * The hips height offset (Y) that puts the lowest point of `pose` exactly
   * on the floor, keeping the hips' X/Z offset.
   */
  groundedHipsY: (pose: Pose, hips: Readonly<Vec3>) => number;
  /** The body key fits are measured for: the body id, or `<id>~<shape>` when reshaped. */
  bodyKey?: string;
  /**
   * The furthest a joint can turn from `from` towards `to` without pushing a
   * body part deeper into another (base joints, or an extra arm's with `limbId`).
   */
  limitJoint?: (jointId: string, from: JointRotation, to: JointRotation, limbId?: string) => JointRotation;
  /** A world point moved just outside the body when it is inside (or within `margin` of) it; null when already clear. */
  keepOutside?: (point: Vector3, margin: number) => Vector3 | null;
  /** Fits garlands, hair, the skull and the hand points to the displayed body (read off the live mesh, fitted in a Web Worker). */
  measureFits?: () => Promise<BodyFits>;
  /** Where an attached item is in the world right now (for detaching it in place). */
  attachmentWorld?: (id: string) => AttachmentTransform | null;
  /** Where a joint is in the world right now (a base joint, or an extra limb's with `limbId`): for the F key. */
  jointWorld?: (jointId: string, limbId?: string) => [number, number, number] | null;
  /** The joint whose bone runs nearest a point on the page (a tap that missed the body), within `maxPx` on screen. */
  nearestJoint?: (clientX: number, clientY: number, maxPx: number) => { jointId: string; limbId?: string; world: [number, number, number] } | null;
}

/** A runtime that can measure its body (every human body). */
export type ProbedRuntime = FigureRuntime & Required<Pick<FigureRuntime, 'withProbe'>>;
export const hasProbe = (runtime: FigureRuntime | null | undefined): runtime is ProbedRuntime => Boolean(runtime?.withProbe);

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
