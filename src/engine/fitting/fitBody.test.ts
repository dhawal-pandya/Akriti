// @vitest-environment node
/**
 * The fitter the browser runs (in a Web Worker) reproduces the stored fits on
 * the stock bodies: skull within 1 mm, garland and hair drapes within 3 mm,
 * hand points within 3 mm. The stored fits are a cache of this same code.
 */
import { describe, expect, it } from 'vitest';
import { CatmullRomCurve3, Vector3 } from 'three';
import { buildShapedLab, loadLab } from '../../test/rigLab';
import { GARLAND_SPEC } from '../../data/assets/garlandFits';
import type { ShapeValues } from '../../types/bodyShape';
import { buildSkinField, skinGap } from './skinField';
import { BODY_MODELS } from '../../data/models/bodyModels';
import { HAND_POINTS } from '../../data/assets/catalogue';
import { GARLAND_FITS } from '../../data/assets/garlandFits.data';
import { GARLAND_KINDS } from '../../data/assets/garlandFits';
import { HAIR_FALLS } from '../../data/assets/hairFalls.data';
import { SKULL_FITS } from '../../data/assets/skullFits.data';
import { holdingHand } from '../../data/presets/handShapes';
import { extractFitInput } from './fitInput';
import { fitBody } from './fitBody';

const worst = (a: readonly number[], b: readonly number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i]!)));

describe.each(BODY_MODELS.map((b) => b.id))('in-browser fitting on %s', (body) => {
  it('matches the stored fits', async () => {
    const lab = await loadLab(body);
    const input = extractFitInput(lab, holdingHand('L', body));
    const fits = fitBody(input, { skull: SKULL_FITS[body] });
    const stored = SKULL_FITS[body]!;
    expect(worst(fits.skull.radii, stored.radii), 'skull radii').toBeLessThan(0.001);
    expect(worst(fits.skull.centre, stored.centre), 'skull centre').toBeLessThan(0.001);
    for (const kind of GARLAND_KINDS) expect(worst(fits.garlands[kind], GARLAND_FITS[body]![kind]!), kind).toBeLessThan(0.003);
    fits.hairFall.forEach((s, i) => expect(worst(s, HAIR_FALLS[body]![i]!), `strand ${i}`).toBeLessThan(0.003));
    const points = HAND_POINTS[body]!;
    expect(worst(fits.hand.palm, points.palm), 'palm').toBeLessThan(0.003);
    expect(worst(fits.hand.tip, points.tip), 'tip').toBeLessThan(0.003);
    // The grip axis across the fist; along the shaft (z) any point holds it, so only roughly.
    expect(worst(fits.hand.grip.slice(0, 2), points.grip.slice(0, 2)), `grip ${fits.hand.grip}`).toBeLessThan(0.003);
    expect(Math.abs(fits.hand.grip[2] - points.grip[2]), 'grip along the shaft').toBeLessThan(0.01);
    // eslint-disable-next-line no-console
    console.log(body, fits.timings);
  }, 120_000);
});

describe.each(BODY_MODELS.map((b) => b.id))('fitting sculpted %s bodies (Phase 5.5)', (body) => {
  const SHAPES: [string, ShapeValues][] = [
    ['stock', {}],
    ['heavy', { weight: 1, belly: 1, chest: 1, waist: 1 }],
    ['muscular, broad', { muscleTorso: 1, muscleArms: 1, shoulderWidth: 1.25 }],
    ['big head, long neck', { headSize: 1.3, neckLength: 1.4 }],
    ['thin and small', { weight: -0.6, height: 0.85, chest: -1 }],
  ];
  it('drapes garlands and hair outside the reshaped skin, and the fit follows the body', async () => {
    const { reshape } = await buildShapedLab(body);
    const frontOf = (pts: number[]) => Math.max(...pts.filter((_, i) => i % 3 === 2));
    const stock = fitBody(extractFitInput(reshape({}), holdingHand('L', body)), { only: ['garlands'] });
    for (const [label, values] of SHAPES) {
      const input = extractFitInput(reshape(values), holdingHand('L', body));
      const fits = fitBody(input, { only: ['garlands', 'hair'] });
      const skin = buildSkinField(input.surface);
      for (const kind of GARLAND_KINDS) {
        const pts = fits.garlands[kind];
        const curve = new CatmullRomCurve3(
          Array.from({ length: pts.length / 3 }, (_, i) => new Vector3(pts[i * 3]!, pts[i * 3 + 1]!, pts[i * 3 + 2]!)),
          true,
          'centripetal',
        );
        let worstGap = Infinity;
        for (let i = 0; i < 120; i++) worstGap = Math.min(worstGap, skinGap(skin, curve.getPointAt(i / 120)));
        // Extreme bodies curve more sharply than the stock ones, so the smooth curve may cut a little closer than at its nodes.
        expect.soft(worstGap, `${kind} on ${label}`).toBeGreaterThan(GARLAND_SPEC[kind].rendered * 0.6);
      }
      // Strands are in head units about the head joint; their first two points are pinned at the scalp.
      const head = new Vector3(...input.joints.head).sub(new Vector3(...input.joints.spine3));
      let hairGap = Infinity;
      for (const strand of fits.hairFall)
        for (let i = 6; i < strand.length; i += 3)
          hairGap = Math.min(hairGap, skinGap(skin, new Vector3(strand[i]!, strand[i + 1]!, strand[i + 2]!).multiplyScalar(input.headScale).add(head)));
      // Outside the skin. (Measured against the 1 cm nearest-sample grid after millimetre rounding, so
      // in the neck–shoulder corner it can read a few mm under the drape's 1 cm clearance.)
      expect.soft(hairGap, `hair on ${label}`).toBeGreaterThan(0.001);
      if (label === 'heavy') expect(frontOf(fits.garlands.flowers), 'the flower garland moves out with the chest').toBeGreaterThan(frontOf(stock.garlands.flowers) + 0.01);
    }
    reshape({});
  }, 120_000);
});
