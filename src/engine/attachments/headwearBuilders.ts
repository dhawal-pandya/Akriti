import { BufferGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute, SphereGeometry, Vector3, type Group } from 'three';
import { bandLine, hairDepth, skullDirection, skullFit, skullPoint, skullRadius, type SkullFit } from '../../data/assets/skullFits';
import { ASSET_MATERIALS as M, group, part, taperedTube, tube } from './assetKit';

/**
 * Crowns and bands (Phase 5), fitted to each body's measured skull
 * (`skullFits.ts`). A band follows the head round a natural line, above the
 * brows, over the ears and low on the occiput, resting on the hair where there
 * is hair. A crown's wall rises from that band and is pushed outwards wherever
 * it would otherwise cut into the head, so it sits on the head like a real one.
 */

type P3 = [number, number, number];
const COLS = 72;
/** Hair the headwear is made to sit over: the short style's depth. */
const over = (theta: number, phi: number) => hairDepth(theta, phi);

/** A closed ring smoothed round its length (moving average over ±`w` points, `passes` times). */
function smoothRing(ring: P3[], w = 3, passes = 2): P3[] {
  let out = ring;
  for (let p = 0; p < passes; p++) {
    out = out.map((_, i) => {
      const acc: P3 = [0, 0, 0];
      for (let k = -w; k <= w; k++) {
        const q = out[(i + k + out.length) % out.length]!;
        acc[0] += q[0];
        acc[1] += q[1];
        acc[2] += q[2];
      }
      return acc.map((v) => v / (2 * w + 1)) as P3;
    });
  }
  return out;
}

/** The band line round the head, `lift` metres off the hair or skin. */
function bandRing(fit: SkullFit, lift: number): P3[] {
  return smoothRing(
    Array.from({ length: COLS }, (_, j) => {
      const phi = (j * 360) / COLS;
      const theta = bandLine(phi);
      return skullPoint(fit, theta, phi, over(theta, phi) + lift);
    }),
  );
}

const crownTop = (fit: SkullFit) => fit.centre[1] + skullRadius(fit, 0, 0) + over(0, 0);

/**
 * A crown wall from the band up to an oval ring (centre `top`, radii `rx`,
 * `rz`), bulging by `bulge` midway and kept `clear` metres off the hair/skin.
 */
function crownWall(fit: SkullFit, top: P3, rx: number, rz: number, bulge: number, clear = 0.006): { geometry: BufferGeometry; ring: (t: number) => P3[] } {
  const base = bandRing(fit, clear);
  const c = new Vector3(...fit.centre);
  const ROWS = 18;
  const rows: P3[][] = [];
  for (let k = 0; k <= ROWS; k++) {
    const t = k / ROWS;
    rows.push(
      smoothRing(base.map((b, j) => {
        const phi = (j * 360) / COLS;
        const a = (phi * Math.PI) / 180;
        const tp = new Vector3(top[0] + Math.sin(a) * rx, top[1], top[2] + Math.cos(a) * rz);
        const p = new Vector3(...b).lerp(tp, t);
        const out = new Vector3(Math.sin(a), 0, Math.cos(a));
        p.addScaledVector(out, bulge * Math.sin(Math.PI * t));
        // Clear of the head: no closer to the centre than the skin + hair + clearance.
        const dir = p.clone().sub(c);
        const len = dir.length();
        dir.divideScalar(len);
        const theta = (Math.acos(Math.max(-1, Math.min(1, dir.y))) * 180) / Math.PI;
        const ph = (Math.atan2(dir.x, dir.z) * 180) / Math.PI;
        const need = skullRadius(fit, theta, ph) + over(theta, ph) + clear;
        if (len < need) p.copy(c).addScaledVector(dir, need);
        return p.toArray() as P3;
      }), 2, 1),
    );
  }
  const pos = rows.flat().flat();
  const index: number[] = [];
  for (let k = 0; k < ROWS; k++)
    for (let j = 0; j < COLS; j++) {
      const a = k * COLS + j;
      const b = k * COLS + ((j + 1) % COLS);
      index.push(a, a + COLS, b, b, a + COLS, b + COLS);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return { geometry, ring: (t) => rows[Math.round(t * ROWS)]! };
}

/** Point and outward direction on a ring at the front (φ = 0). */
const front = (ring: P3[]) => ring[0]!;

export const HEADWEAR_BUILDERS: Record<string, (bodyModelId: string | undefined) => Group> = {
  /**
   * A water buffalo's horns (Mahishasura): thick at the root on each side of the
   * crown, sweeping out and back, then curving up and in to the tips.
   */
  'buffalo-horns': (body) => {
    const fit = skullFit(body);
    const g = group();
    for (const s of [1, -1]) {
      const b = skullPoint(fit, 36, s * 92, -0.004);
      const at = (dx: number, dy: number, dz: number): P3 => [b[0] + s * dx, b[1] + dy, b[2] + dz];
      g.add(taperedTube([at(0, 0, 0), at(0.06, 0.012, -0.012), at(0.13, 0.04, -0.045), at(0.19, 0.1, -0.06), at(0.2, 0.18, -0.035), at(0.17, 0.235, 0.005)], 0.027, 0.12, M.horn, 40, 10));
      // A ridged band at the root.
      g.add(part(new SphereGeometry(0.03, 14, 10), M.horn, at(0.012, 0.002, -0.002), [0, 0, 0], [1, 0.8, 1]));
    }
    return g;
  },
  /** Mukut: a tall tapering crown with a band at the brow, stepped top and finial. */
  'crown-mukut': (body) => {
    const fit = skullFit(body);
    const topY = crownTop(fit) + 0.07;
    const cz = fit.centre[2];
    const wall = crownWall(fit, [0, topY, cz], 0.052, 0.058, 0.008);
    const medallion = front(wall.ring(0.4));
    return group(
      part(wall.geometry, M.gold),
      tube(wall.ring(0), 0.009, M.gold, true, 144),
      tube(wall.ring(1), 0.007, M.gold, true, 96),
      part(new CylinderGeometry(0.03, 0.05, 0.035, 20), M.gold, [0, topY + 0.017, cz]),
      part(new ConeGeometry(0.02, 0.075, 16), M.gold, [0, topY + 0.071, cz]),
      // Front medallion on the wall, set with a red stone.
      part(new CylinderGeometry(0.024, 0.024, 0.007, 20), M.gold, [medallion[0], medallion[1], medallion[2] + 0.004], [Math.PI / 2 - 0.3, 0, 0]),
      part(new SphereGeometry(0.009, 12, 8), M.hibiscus, [medallion[0], medallion[1], medallion[2] + 0.009]),
    );
  },

  /** Karanda mukuta: a crown of stacked tiers narrowing upwards, as worn by goddesses. */
  'karanda-mukuta': (body) => {
    const fit = skullFit(body);
    const topY = crownTop(fit) + 0.02;
    const cz = fit.centre[2];
    const wall = crownWall(fit, [0, topY, cz], 0.07, 0.077, 0.006);
    const g = group(part(wall.geometry, M.gold), tube(wall.ring(0), 0.008, M.gold, true, 144), tube(wall.ring(1), 0.006, M.gold, true, 96));
    // Tiers above the wall, each a short band with a rim.
    const tiers: [number, number][] = [
      [0.07, 0.056],
      [0.056, 0.042],
      [0.042, 0.03],
      [0.03, 0.02],
    ];
    tiers.forEach(([r0, r1], i) => {
      const y = topY + i * 0.04;
      g.add(part(new CylinderGeometry(r1, r0, 0.04, 28, 1, true), M.gold, [0, y + 0.02, cz], [0, 0, 0], [1, 1, 1.1]));
      if (i) g.add(tube(Array.from({ length: 32 }, (_, k) => [Math.sin((k / 32) * Math.PI * 2) * r0, y, cz + Math.cos((k / 32) * Math.PI * 2) * r0 * 1.1] as P3), 0.005, M.gold, true, 64));
    });
    const peak = topY + tiers.length * 0.04;
    g.add(part(new SphereGeometry(0.02, 14, 10), M.gold, [0, peak + 0.012, cz]));
    g.add(part(new ConeGeometry(0.011, 0.04, 12), M.gold, [0, peak + 0.045, cz]));
    const jewel = front(wall.ring(0.35));
    g.add(part(new CylinderGeometry(0.022, 0.022, 0.006, 20), M.hibiscus, [jewel[0], jewel[1], jewel[2] + 0.004], [Math.PI / 2 - 0.3, 0, 0]));
    return g;
  },

  /** A gold band round the head with a small ornament at the forehead. */
  headband: (body) => {
    const fit = skullFit(body);
    const ring = bandRing(fit, 0.006);
    const mid = front(ring);
    const n = skullDirection(bandLine(0), 0);
    return group(
      tube(ring, 0.006, M.gold, true, 144),
      part(new SphereGeometry(0.011, 14, 10), M.gold, [mid[0] + n[0] * 0.006, mid[1] + n[1] * 0.006, mid[2] + n[2] * 0.006]),
      part(new SphereGeometry(0.006, 10, 8), M.hibiscus, [mid[0] + n[0] * 0.015, mid[1] + n[1] * 0.015, mid[2] + n[2] * 0.015]),
    );
  },
};
