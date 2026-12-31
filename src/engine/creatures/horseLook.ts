import { Color } from 'three';
import type { Coat, SpeciesLook } from './coat';
import type { CreatureData } from './creatureBuild';
import { REGIONS } from './creatureRig';

/**
 * The horse's coats (Phase 14): white, dapple grey, bay, chestnut and black,
 * with their points (the lower legs), muzzle, hooves and a bay's star.
 * Regions of its skin: dark points, hoof, muzzle (and round the eyes), star,
 * the tail's dock.
 */

export const HORSE_COATS: Record<string, Coat> = {
  white: { body: '#ebe6dc', points: '#ddd6c9', muzzle: '#8a7c76', hoof: '#a89a84', mane: '#f1ede5' },
  grey: { body: '#a9a6a1', points: '#55514d', muzzle: '#3d3735', hoof: '#3b3633', mane: '#d6d1c8', dapple: '#dad6cf' },
  bay: { body: '#7a4527', points: '#1e1815', muzzle: '#3d2b22', hoof: '#2c2623', mane: '#17120f', star: '#efebe4' },
  chestnut: { body: '#94511f', points: '#814519', muzzle: '#5c3b2b', hoof: '#4a3a30', mane: '#a25e2a' },
  black: { body: '#221d1a', points: '#161312', muzzle: '#1d1716', hoof: '#1a1715', mane: '#100d0c' },
};

/** Dapples' spacing (m). */
const DAPPLE = 0.1;

/** Distance to the nearest of a scatter of points, one jittered in each unit cell (cellular noise, for round dapples). */
export function cellDistance(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  let best = 9;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const cx = xi + i;
        const cy = yi + j;
        const cz = zi + k;
        const px = cx + hash3(cx, cy, cz, 1);
        const py = cy + hash3(cx, cy, cz, 2);
        const pz = cz + hash3(cx, cy, cz, 3);
        best = Math.min(best, Math.hypot(px - x, py - y, pz - z));
      }
  return best;
}

function hash3(i: number, j: number, k: number, salt: number): number {
  let n = (i * 374761393 + j * 668265263 + k * 1274126177 + salt * 1442695041) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function paint(data: CreatureData['body'], coat: Coat, out: Float32Array): void {
  const c = (hex: string | undefined, fallback: string) => new Color(hex ?? fallback);
  const body = c(coat.body, '#7a4527');
  const points = c(coat.points, coat.body);
  const muzzle = c(coat.muzzle, coat.body);
  const hoof = c(coat.hoof, '#2c2623');
  const mane = c(coat.mane, coat.body).multiplyScalar(0.7);
  const star = coat.star ? c(coat.star, '#efebe4') : null;
  const dapple = coat.dapple ? c(coat.dapple, coat.body) : null;
  const tmp = new Color();
  const count = data.position.length / 3;
  for (let v = 0; v < count; v++) {
    const x = data.position[v * 3]!;
    const y = data.position[v * 3 + 1]!;
    const z = data.position[v * 3 + 2]!;
    const r = v * REGIONS;
    const [pts, hf, mz, st, dk] = [data.regions[r]!, data.regions[r + 1]!, data.regions[r + 2]!, data.regions[r + 3]!, data.regions[r + 4]!];
    tmp.copy(body);
    if (dapple) {
      // Round patches of lighter hair in a darker net, over the barrel and quarters; fewer down the legs and on the head.
      const f1 = cellDistance(x / DAPPLE, y / DAPPLE, z / DAPPLE);
      // Soft-edged, lighter at the middle: a dapple rather than a spot.
      const spot = 1 - Math.max(0, Math.min(1, (f1 - 0.12) / 0.42));
      const where = (1 - pts) * (y > 0.85 ? 1 : 0.35) * (1 - mz);
      tmp.lerp(dapple, spot * spot * 0.9 * where);
    }
    // A little darker along the top line, lighter under the belly, as a coat is.
    const shade = 1 + 0.07 * Math.max(0, Math.min(1, (1.1 - y) / 0.3)) * (z < 0.9 ? 1 : 0) - 0.06 * Math.max(0, Math.min(1, (y - 1.42) / 0.12));
    tmp.multiplyScalar(shade);
    tmp.lerp(points, pts);
    tmp.lerp(muzzle, mz);
    if (star) tmp.lerp(star, Math.min(1, st * 1.4));
    tmp.lerp(hoof, hf);
    // The dock's skin in the tail's colour, so none shows through the hair.
    tmp.lerp(mane, dk);
    out.set([tmp.r, tmp.g, tmp.b], v * 3);
  }
}

export const HORSE_LOOK: SpeciesLook = {
  coats: HORSE_COATS,
  default: 'bay',
  names: { bay: 'Bay', chestnut: 'Chestnut', black: 'Black', grey: 'Dapple grey', white: 'White' },
  paint,
  hair: {
    mane: { width: 0.0016, stiff: [0.03, 0.2], wind: 0.45 },
    forelock: { width: 0.0014, stiff: [0.02, 0.12], wind: 0.5 },
    // The tail's hair lies along the dock before it falls.
    tail: { width: 0.0016, stiff: [0.1, 0.45], taper: 0.45 },
  },
  part: (_kind, c) => ({ color: `#${new Color(c.body).lerp(new Color(c.points ?? c.body), 0.15).getHexString()}`, roughness: 0.65, coated: true }),
  eye: () => ({ iris: '#1b120c' }),
  texture: { kind: 'hair', bump: 0.00012, legTop: 0.95 },
};
