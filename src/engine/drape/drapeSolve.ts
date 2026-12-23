import { poseColliders, type Colliders } from './bodyColliders';
import { COARSE, FULL, solveChain, toItemFrame, type SolveOptions } from './softChain';
import type { SoftPlan } from './softParts';
import { growStrands } from './strands';
import { solveCloth, type ClothRequest } from '../garments/clothSolve';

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
  /** Hanging cloth of the figure's garments (Phase 10). */
  cloths?: ClothRequest[];
  /** A point on the floor, figure space (cloth rests on it). */
  floor?: [number, number, number];
}

export interface DrapeItemResult {
  id: string;
  /** Settled chains in the item's frame. */
  chains: Float32Array[];
  /** Drawn strands in the item's frame (hair), or null. */
  strands: Float32Array | null;
  /** A cloth sheet's settled points in its own frame (garments), when this result is a sheet's. */
  cloth?: Float32Array;
}

export function solveDrape(req: DrapeRequest, colliders: Colliders | null): DrapeItemResult[] {
  const body = colliders ? poseColliders(colliders, req.skin, req.capsules) : null;
  const opts: SolveOptions = { gravity: req.gravity, wind: req.wind, ...(req.full ? FULL : COARSE) };
  const items = req.items.map(({ id, toFigure, plan }): DrapeItemResult => {
    const settled = plan.chains.map((c) => solveChain(c, toFigure, req.frames, body, opts));
    const strands = plan.strands ? toItemFrame(growStrands(plan.strands, settled, toFigure, req.full ? body : null), toFigure) : null;
    return { id, chains: settled.map((p) => toItemFrame(p, toFigure)), strands };
  });
  const world = colliders ? { colliders, skin: req.skin, capsules: req.capsules, floor: req.floor ?? null } : null;
  const cloths = (req.cloths ?? []).map((c): DrapeItemResult => ({ id: c.id, chains: [], strands: null, cloth: toItemFrame(solveCloth(c, world, { ...opts, full: req.full }), c.toFigure) }));
  return [...items, ...cloths];
}
