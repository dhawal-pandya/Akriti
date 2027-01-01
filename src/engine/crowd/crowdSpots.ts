import type { CrowdGroup } from '../../types/crowd';
import { rng } from '../sets/noise';

/** One copy in a crowd: where it stands, how it is turned, sized and shaded, and which figure it copies. */
export interface CrowdSpot {
  x: number;
  z: number;
  /** Degrees about the vertical (as a figure's turn). */
  turn: number;
  scale: number;
  /** Multiplies the copy's colours: a little lighter or darker, so no two look cast from one mould. */
  tint: number;
  /** Which of the group's figures (an index into `of`). */
  source: number;
  mirrored: boolean;
}

/** Copies stand at least this far apart (metres): a body's width and room to swing. */
export const CROWD_GAP = 1.1;
/** And this far from any figure of the composition. */
export const CROWD_CLEAR = 1.3;
/** The most copies a crowd may have (a crowd is for the distance; the near figures are the composition's own). */
export const CROWD_MAX = 120;

const DEG = Math.PI / 180;
const round = (v: number, k = 1000) => Math.round(v * k) / k;

/**
 * The copies of a crowd: scattered through its area (turned to face `facing`),
 * at least CROWD_GAP apart, clear of `avoid` (the composition's figures) and
 * of anywhere `keep` refuses (water). The same group gives the same spots.
 */
export function crowdSpots(g: CrowdGroup, avoid: readonly (readonly [number, number])[] = [], keep: (x: number, z: number) => boolean = () => true): CrowdSpot[] {
  const n = Math.max(0, Math.min(CROWD_MAX, Math.round(g.count)));
  if (!n || !g.of.length) return [];
  const rand = rng(g.seed);
  const f = g.facing * DEG;
  // Facing (sin f, cos f) in x, z; across it (cos f, −sin f).
  const [fx, fz, ax, az] = [Math.sin(f), Math.cos(f), Math.cos(f), -Math.sin(f)];
  const spots: CrowdSpot[] = [];
  const gap2 = CROWD_GAP * CROWD_GAP;
  const clear2 = CROWD_CLEAR * CROWD_CLEAR;
  for (let tries = 0; tries < n * 40 && spots.length < n; tries++) {
    const u = (rand() - 0.5) * g.width;
    const v = (rand() - 0.5) * g.depth;
    const x = g.at[0] + u * ax + v * fx;
    const z = g.at[1] + u * az + v * fz;
    if (spots.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < gap2)) continue;
    if (avoid.some(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 < clear2)) continue;
    if (!keep(x, z)) continue;
    spots.push({
      x: round(x),
      z: round(z),
      turn: round(g.facing + (rand() * 2 - 1) * g.spread, 10),
      scale: round(0.94 + rand() * 0.12),
      tint: round(0.84 + rand() * 0.22),
      source: Math.min(g.of.length - 1, Math.floor(rand() * g.of.length)),
      mirrored: g.mirror && rand() < 0.5,
    });
  }
  return spots;
}
