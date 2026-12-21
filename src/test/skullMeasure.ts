/**
 * Skull measurement for hair fitting (authoring and tests, node only): the
 * skin's distance from a centre inside the head along a grid of directions,
 * measured on the body's rest mesh. See `src/data/assets/skullFits.ts`.
 */
import { Vector3 } from 'three';
import { SKULL_COLS, SKULL_ROWS, SKULL_STEP, skullDirection, type SkullFit } from '../data/assets/skullFits';
import type { Lab } from './rigLab';

const round = (v: number) => Math.round(v * 10000) / 10000 + 0;
/** Directions within this angle of a sample count towards it (a little over half the grid step). */
const CONE = (3.5 * Math.PI) / 180;

export function measureSkull(lab: Lab): SkullFit {
  lab.set({}, [0, 0, 0]);
  const o = lab.pos('head');
  const verts = [...lab.vertsOf('head', 0.3), ...lab.vertsOf('neck', 0.3)].map((v) => v.clone().sub(o));
  const head = lab.vertsOf('head', 0.5).map((v) => v.clone().sub(o));
  const top = Math.max(...head.map((v) => v.y));
  const cy = top / 2;
  const band = head.filter((v) => Math.abs(v.y - (cy + 0.015)) < 0.01 && Math.abs(v.x) < 0.01);
  const cz = (Math.min(...band.map((v) => v.z)) + Math.max(...band.map((v) => v.z))) / 2;
  const centre = new Vector3(0, cy, cz);
  // The ears stand off the skull: leave them out (their directions are filled from the skull around them).
  const ear = (v: Vector3) => Math.abs(v.x) > 0.066 && Math.abs(v.y - cy) < 0.05 && Math.abs(v.z - cz + 0.005) < 0.045;
  const rel = verts.filter((v) => !ear(v)).map((v) => v.clone().sub(centre));
  const len = rel.map((v) => v.length());
  const unit = rel.map((v, i) => v.clone().divideScalar(len[i]!));
  const cosCone = Math.cos(CONE);

  const grid: number[] = [];
  for (let i = 0; i < SKULL_ROWS; i++) {
    for (let j = 0; j < SKULL_COLS; j++) {
      const d = new Vector3(...skullDirection(i * SKULL_STEP, j * SKULL_STEP));
      let r = NaN;
      unit.forEach((u, k) => {
        if (u.dot(d) >= cosCone) r = Number.isNaN(r) ? len[k]! * u.dot(d) : Math.max(r, len[k]! * u.dot(d));
      });
      grid.push(r);
    }
  }
  // Fill directions with no skin sample from their neighbours.
  const at = (i: number, j: number) => grid[i * SKULL_COLS + (((j % SKULL_COLS) + SKULL_COLS) % SKULL_COLS)]!;
  for (let pass = 0; pass < 20 && grid.some(Number.isNaN); pass++) {
    const next = [...grid];
    for (let i = 0; i < SKULL_ROWS; i++)
      for (let j = 0; j < SKULL_COLS; j++) {
        if (!Number.isNaN(at(i, j))) continue;
        const n = [i > 0 ? at(i - 1, j) : NaN, i < SKULL_ROWS - 1 ? at(i + 1, j) : NaN, at(i, j - 1), at(i, j + 1)].filter((v) => !Number.isNaN(v));
        if (n.length) next[i * SKULL_COLS + j] = Math.max(...n);
      }
    grid.splice(0, grid.length, ...next);
  }
  // One light smoothing pass (3×3 neighbourhood), so hair and crowns built on it are not lumpy.
  const raw = [...grid];
  const atRaw = (i: number, j: number) => raw[Math.min(Math.max(i, 0), SKULL_ROWS - 1) * SKULL_COLS + (((j % SKULL_COLS) + SKULL_COLS) % SKULL_COLS)]!;
  for (let i = 1; i < SKULL_ROWS; i++)
    for (let j = 0; j < SKULL_COLS; j++) {
      let sum = 0;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) sum += atRaw(i + di, j + dj);
      grid[i * SKULL_COLS + j] = sum / 9;
    }
  // The crown is one point: every azimuth of row 0 gets the same radius.
  const crown = Math.max(...grid.slice(0, SKULL_COLS));
  for (let j = 0; j < SKULL_COLS; j++) grid[j] = crown;
  return { centre: [0, round(cy), round(cz)], radii: grid.map(round) };
}
