import { Vector3 } from 'three';
import { NECK_BINS, NECK_ROW, NECK_ROWS, NECK_STEP, NECK_TOP, SKULL_COLS, SKULL_ROWS, SKULL_STEP, skullDirection, type SkullFit } from '../../data/assets/skullFits';

/**
 * Skull measurement for hair and crowns: the skin's distance from a centre
 * inside the head along a grid of directions. See `data/assets/skullFits.ts`.
 */

const round = (v: number) => Math.round(v * 10000) / 10000 + 0;
/** Directions within this angle of a sample count towards it (a little over half the grid step). */
const CONE = (3.5 * Math.PI) / 180;

const toVectors = (a: Float64Array) => Array.from({ length: a.length / 3 }, (_, i) => new Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]));

/**
 * The neck (see `SkullFit.neck`) from its skin triangles (`FitInput.neckTris`):
 * each ring is where the skin crosses a level plane, its furthest point at
 * each angle from the axis; the hide line is where the skin's head weight
 * passes a half, going down each angle's rings.
 */
export function measureNeck(tris: Float64Array): SkullFit['neck'] {
  const n = tris.length / 12;
  const corner = (t: number, k: number) => tris.subarray(t * 12 + k * 4, t * 12 + k * 4 + 4);
  /** Where the skin crosses the level plane at `y`: points [x, z, head weight], every 1.5 mm or so. */
  const crossings = (y: number) => {
    const out: number[][] = [];
    for (let t = 0; t < n; t++) {
      // The triangle's crossing of the plane: a segment between two of its edges.
      const ends: number[][] = [];
      for (let k = 0; k < 3; k++) {
        const a = corner(t, k);
        const b = corner(t, (k + 1) % 3);
        if ((a[1]! - y) * (b[1]! - y) > 0 || a[1] === b[1]) continue;
        const f = (y - a[1]!) / (b[1]! - a[1]!);
        ends.push([0, 2, 3].map((j) => a[j]! + (b[j]! - a[j]!) * f));
      }
      if (ends.length < 2) continue;
      const [p, q] = ends as [number[], number[]];
      const steps = Math.max(1, Math.ceil(Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!) / 0.0015));
      for (let s = 0; s <= steps; s++) {
        const f = s / steps;
        out.push([p[0]! + (q[0]! - p[0]!) * f, p[1]! + (q[1]! - p[1]!) * f, p[2]! + (q[2]! - p[2]!) * f]);
      }
    }
    return out;
  };
  // The axis: the middle of the throat and the nape, low on the neck (higher up the chin is in the way).
  const mid = crossings(-0.035).filter((c) => Math.abs(c[0]!) < 0.015);
  const nz = mid.length ? (Math.min(...mid.map((c) => c[1]!)) + Math.max(...mid.map((c) => c[1]!))) / 2 : -0.012;
  const rings = new Array<number>(NECK_ROWS * NECK_BINS).fill(NaN);
  const weights = new Array<number>(NECK_ROWS * NECK_BINS).fill(NaN);
  for (let row = 0; row < NECK_ROWS; row++)
    for (const [x, z, w] of crossings(NECK_TOP - row * NECK_ROW)) {
      const r = Math.hypot(x!, z! - nz);
      const i = row * NECK_BINS + Math.round((Math.atan2(Math.abs(x!), z! - nz) * 180) / Math.PI / NECK_STEP);
      if (!(rings[i]! >= r)) {
        rings[i] = r;
        weights[i] = w!;
      }
    }
  // Gaps (an angle a ring's skin missed): from the angles either side, then the rings above and below.
  const fill = (grid: number[]) => {
    for (let pass = 0; pass < NECK_BINS + NECK_ROWS && grid.some(Number.isNaN); pass++) {
      const next = [...grid];
      for (let row = 0; row < NECK_ROWS; row++)
        for (let b = 0; b < NECK_BINS; b++) {
          const i = row * NECK_BINS + b;
          if (!Number.isNaN(grid[i]!)) continue;
          const side = [b > 0 ? grid[i - 1]! : NaN, b < NECK_BINS - 1 ? grid[i + 1]! : NaN].filter((v) => !Number.isNaN(v));
          const updown = [row > 0 ? grid[i - NECK_BINS]! : NaN, row < NECK_ROWS - 1 ? grid[i + NECK_BINS]! : NaN].filter((v) => !Number.isNaN(v));
          const from = side.length ? side : updown;
          if (from.length) next[i] = from.reduce((a, v) => a + v, 0) / from.length;
        }
      grid.splice(0, grid.length, ...next);
    }
    return grid.map((v) => (Number.isNaN(v) ? 0.05 : v));
  };
  const r = fill(rings);
  const w = fill(weights);
  // The hide line: down each angle's rings to where the head's weight passes a half.
  const hide: number[] = [];
  for (let b = 0; b < NECK_BINS; b++) {
    let y = NECK_TOP;
    for (let row = 1; row < NECK_ROWS; row++) {
      const wa = w[(row - 1) * NECK_BINS + b]!;
      const wb = w[row * NECK_BINS + b]!;
      if (wa >= 0.5 && wb < 0.5) {
        y = NECK_TOP - (row - 1 + (wa - 0.5) / (wa - wb)) * NECK_ROW;
        break;
      }
      if (row === 1 && wa < 0.5) break;
    }
    hide.push(y);
  }
  // Smoothed round the neck (each angle's crossing is found between rings 1 cm apart).
  const smoothHide = hide.map((v, b) => (hide[Math.max(0, b - 1)]! + 2 * v + hide[Math.min(NECK_BINS - 1, b + 1)]!) / 4);
  const front = smoothHide[0]!;
  const back = smoothHide[NECK_BINS - 1]!;
  const mean = smoothHide.reduce((a, v) => a + v, 0) / NECK_BINS;
  return { centre: [0, round(mean), round(nz)], front: round(front), back: round(back), rings: r.map(round), hide: smoothHide.map(round) };
}

/** `headVerts` / `headCore` / `neckTris`: as in `FitInput`, relative to the head joint. */
export function measureSkull(headVerts: Float64Array, headCore: Float64Array, neckTris: Float64Array = new Float64Array()): SkullFit {
  const verts = toVectors(headVerts);
  const head = toVectors(headCore);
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
  return { centre: [0, round(cy), round(cz)], radii: grid.map(round), neck: measureNeck(neckTris) };
}
