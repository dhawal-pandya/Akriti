import { poseColliders, type Colliders } from './bodyColliders';
import { COARSE, FULL, solveChain, toItemFrame, type SolveOptions } from './softChain';
import type { SoftPlan } from './softParts';
import { growStrands } from './strands';

/**
 * One drape of a figure's soft items (Phase 5.8), as plain data in and out so
 * it runs the same in the drape worker, in tests and on the main thread.
 */

export interface DrapeItemRequest {
  id: string;
  /** Item frame → figure space (column-major 4×4). */
  toFigure: number[];
  plan: SoftPlan;
}

export interface DrapeRequest {
  seq: number;
  bodyKey: string;
  /** The body's skeleton bones as posed, figure space (B × 16). */
  skin: Float32Array;
  /** The body's collision capsules as posed (8 per capsule). */
  capsules: Float32Array;
  /** Joint frames for joint pins (anchor frames, figure space). */
  frames: Record<string, number[]>;
  gravity: [number, number, number];
  wind: [number, number, number];
  full: boolean;
  items: DrapeItemRequest[];
}

export interface DrapeItemResult {
  id: string;
  /** Settled chains in the item's frame. */
  chains: Float32Array[];
  /** Drawn strands in the item's frame (hair), or null. */
  strands: Float32Array | null;
}

export function solveDrape(req: DrapeRequest, colliders: Colliders | null): DrapeItemResult[] {
  const body = colliders ? poseColliders(colliders, req.skin, req.capsules) : null;
  const opts: SolveOptions = { gravity: req.gravity, wind: req.wind, ...(req.full ? FULL : COARSE) };
  return req.items.map(({ id, toFigure, plan }) => {
    const settled = plan.chains.map((c) => solveChain(c, toFigure, req.frames, body, opts));
    const strands = plan.strands ? toItemFrame(growStrands(plan.strands, settled, toFigure, req.full ? body : null), toFigure) : null;
    return { id, chains: settled.map((p) => toItemFrame(p, toFigure)), strands };
  });
}
