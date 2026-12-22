import { BufferGeometry, CapsuleGeometry, ConeGeometry, Float32BufferAttribute, Group, SphereGeometry, TorusGeometry } from 'three';
import { HAIR_FALL_EXTRA, hairFall } from '../../data/assets/hairFalls';
import { hairDepth, hairline, skullFit, skullPoint, skullRadius, type SkullFit } from '../../data/assets/skullFits';
import { ASSET_MATERIALS as M, DEG, group, part, spaced } from './assetKit';

/**
 * Hair (Phase 5), built on each body's measured skull (`skullFits.ts`) so it
 * sits on the head instead of floating over it or cutting into the forehead.
 * Every style starts from a scalp layer that follows the skull, thickest at the
 * crown and thinning to the skin at a natural hairline.
 */

interface ScalpOptions {
  /** Hair depth at the crown and at the hairline, metres. */
  crown?: number;
  edge?: number;
  /** Degrees to lower the hairline everywhere (fuller styles). */
  extra?: number;
}

const COLS = 72;
const ROWS = 26;

function scalpGeometry(fit: SkullFit, options: ScalpOptions): BufferGeometry {
  const pos: number[] = [];
  for (let k = 0; k < ROWS; k++) {
    const u = k / (ROWS - 1);
    for (let j = 0; j < COLS; j++) {
      const phi = (j * 360) / COLS;
      const theta = u * hairline(phi, options.extra);
      pos.push(...skullPoint(fit, theta, phi, hairDepth(theta, phi, options)));
    }
  }
  const index: number[] = [];
  for (let k = 0; k < ROWS - 1; k++)
    for (let j = 0; j < COLS; j++) {
      const a = k * COLS + j;
      const b = k * COLS + ((j + 1) % COLS);
      const c = a + COLS;
      const d = b + COLS;
      index.push(a, c, b, b, c, d);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A sheet through the draped strands of long hair (columns = strands, rows = points down each). */
function fallGeometry(strands: [number, number, number][][]): BufferGeometry {
  const cols = strands.length;
  const rows = strands[0]!.length;
  const pos = strands[0]!.flatMap((_, k) => strands.flatMap((s) => s[k]!));
  const index: number[] = [];
  for (let k = 0; k < rows - 1; k++)
    for (let j = 0; j < cols - 1; j++) {
      const a = k * cols + j;
      index.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export const scalp = (fit: SkullFit, options: ScalpOptions = {}, material = M.hair) => part(scalpGeometry(fit, options), material);

/** Height of the hair's crown above the head joint. */
const crownTop = (fit: SkullFit, crown = 0.012) => fit.centre[1] + skullRadius(fit, 0, 0) + crown;

/** Jata's scalp and coiled topknot (its locks are separate: rigid here, draped in Phase 5.8). */
export function jataTopknot(fit: SkullFit, material = M.hair): Group {
  const g = group(scalp(fit, { extra: 8, crown: 0.014 }, material));
  // Coiled topknot on the crown: stacked rings narrowing upwards.
  const base = crownTop(fit, 0.014) - 0.004;
  const rings: [number, number, number][] = [
    [0.052, 0.022, 0],
    [0.045, 0.021, 0.03],
    [0.036, 0.019, 0.057],
    [0.025, 0.016, 0.08],
  ];
  for (const [r, t, y] of rings) g.add(part(new TorusGeometry(r, t, 10, 28), material, [0, base + y, fit.centre[2] - 0.02], [Math.PI / 2, 0, 0]));
  g.add(part(new SphereGeometry(0.022, 14, 10), material, [0, base + 0.097, fit.centre[2] - 0.02]));
  return g;
}

export const HAIR_BUILDERS: Record<string, (bodyModelId: string | undefined) => Group> = {
  'hair-short': (body) => group(scalp(skullFit(body))),

  'hair-long': (body) => group(scalp(skullFit(body), { extra: HAIR_FALL_EXTRA }), part(fallGeometry(hairFall(body)), M.hair)),

  'hair-jata': (body) => {
    const fit = skullFit(body);
    const g = jataTopknot(fit);
    // Locks falling down the back from the nape.
    for (let i = -2; i <= 2; i++) {
      const top = skullPoint(fit, hairline(180 + i * 12, 8) - 10, 180 + i * 12, 0.012);
      g.add(part(new CapsuleGeometry(0.012, 0.24, 4, 8), M.hair, [top[0], top[1] - 0.12, top[2] - 0.01], [-12 * DEG, 0, i * 4 * DEG]));
    }
    return g;
  },

  'hair-bun': (body) => {
    const fit = skullFit(body);
    // A round bun high on the back of the head, tied with a gold band.
    const seat = skullPoint(fit, 62, 180, 0.012);
    const out = skullPoint(fit, 62, 180, 0.012 + 0.038);
    return group(
      scalp(fit),
      part(new SphereGeometry(0.046, 20, 14), M.hair, out, [-28 * DEG, 0, 0], [1, 0.85, 0.9]),
      part(new TorusGeometry(0.036, 0.005, 6, 24), M.gold, [(seat[0] + out[0]) / 2, (seat[1] + out[1]) / 2, (seat[2] + out[2]) / 2], [62 * DEG, 0, 0]),
    );
  },

  'hair-braid': (body) => {
    const fit = skullFit(body);
    // From the nape, down the middle of the back.
    const nape = skullPoint(fit, hairline(180) - 6, 180, 0.016);
    const path: [number, number, number][] = [
      nape,
      [0, nape[1] - 0.1, nape[2] - 0.025],
      [0, nape[1] - 0.22, nape[2] - 0.045],
      [0, nape[1] - 0.36, nape[2] - 0.055],
      [0, nape[1] - 0.5, nape[2] - 0.055],
    ];
    const g = group(scalp(fit));
    const segs = spaced(path, 0.022);
    segs.forEach(({ at }, i) => {
      const s = 1 - (i / segs.length) * 0.45;
      g.add(part(new SphereGeometry(0.02, 10, 8), M.hair, [at.x + (i % 2 ? 0.006 : -0.006), at.y, at.z], [0, 0, (i % 2 ? 1 : -1) * 25 * DEG], [s * 1.15, s * 0.8, s]));
    });
    const tip = path.at(-1)!;
    g.add(part(new TorusGeometry(0.01, 0.004, 6, 16), M.gold, [tip[0], tip[1] + 0.01, tip[2]], [90 * DEG, 0, 0]));
    g.add(part(new ConeGeometry(0.012, 0.04, 10), M.hair, [tip[0], tip[1] - 0.02, tip[2]], [Math.PI, 0, 0]));
    return g;
  },

  // Solid fallbacks for the Phase 5.8 strand styles (drawn as strands at any quality but Solid).
  'hair-curly': (body) => group(scalp(skullFit(body), { extra: 8, crown: 0.035, edge: 0.02 })),
  'hair-wild': (body) => group(scalp(skullFit(body), { extra: HAIR_FALL_EXTRA }), part(fallGeometry(hairFall(body)), M.hair)),
  'hair-ponytail': (body) => {
    const fit = skullFit(body);
    const tie = skullPoint(fit, 84, 180, 0.02);
    return group(scalp(fit), part(new CapsuleGeometry(0.02, 0.3, 4, 10), M.hair, [tie[0], tie[1] - 0.17, tie[2] - 0.03], [-10 * DEG, 0, 0]));
  },
  'hair-braids': (body) => {
    const fit = skullFit(body);
    const g = group(scalp(fit));
    for (const side of [1, -1]) {
      const top = skullPoint(fit, hairline(side * 128) - 6, side * 128, 0.016);
      g.add(part(new CapsuleGeometry(0.016, 0.36, 4, 10), M.hair, [top[0], top[1] - 0.2, top[2]], [0, 0, 0]));
    }
    return g;
  },
  // Solid fallbacks for the 6.5 styles.
  'hair-crew': (body) => group(scalp(skullFit(body), { crown: 0.004, edge: 0.001 })),
  'hair-side-part': (body) => group(scalp(skullFit(body), { crown: 0.016 })),
  'hair-swept': (body) => group(scalp(skullFit(body), { crown: 0.02 })),
  'hair-tousled': (body) => group(scalp(skullFit(body), { extra: 4, crown: 0.026, edge: 0.01 })),
  'hair-shoulder': (body) => {
    const fit = skullFit(body);
    const g = group(scalp(fit, { extra: 6, crown: 0.018 }));
    for (let i = -3; i <= 3; i++) {
      const phi = 180 + i * 26;
      const top = skullPoint(fit, hairline(phi, 6) - 8, phi, 0.014);
      g.add(part(new CapsuleGeometry(0.02, 0.16, 4, 8), M.hair, [top[0], top[1] - 0.09, top[2]]));
    }
    return g;
  },
  'hair-topknot': (body) => {
    const fit = skullFit(body);
    return group(scalp(fit), part(new SphereGeometry(0.036, 16, 12), M.hair, skullPoint(fit, 44, 180, 0.034), [0, 0, 0], [1, 0.85, 1]));
  },
  'hair-shikha': (body) => {
    const fit = skullFit(body);
    const tie = skullPoint(fit, 48, 180, 0.02);
    return group(part(new SphereGeometry(0.014, 12, 10), M.hair, tie), part(new CapsuleGeometry(0.008, 0.12, 4, 8), M.hair, [tie[0], tie[1] - 0.07, tie[2] - 0.012], [-10 * DEG, 0, 0]));
  },
  'hair-dreads': (body) => {
    const fit = skullFit(body);
    const g = group(scalp(fit, { extra: 4, crown: 0.014 }));
    for (let i = -4; i <= 4; i++) {
      const phi = 180 + i * 24;
      const top = skullPoint(fit, hairline(phi, 4) - 6, phi, 0.012);
      g.add(part(new CapsuleGeometry(0.009, 0.24, 4, 8), M.hair, [top[0], top[1] - 0.13, top[2]], [-8 * DEG, 0, i * 3 * DEG]));
    }
    return g;
  },
};

export { fallGeometry, crownTop };