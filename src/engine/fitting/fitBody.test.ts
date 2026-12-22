// @vitest-environment node
/**
 * The fitter the browser runs (in a Web Worker) reproduces the stored fits on
 * the stock bodies: skull within 1 mm, garland and hair drapes within 3 mm,
 * hand points within 3 mm. The stored fits are a cache of this same code.
 */
import { describe, expect, it } from 'vitest';
import { loadLab } from '../../test/rigLab';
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
