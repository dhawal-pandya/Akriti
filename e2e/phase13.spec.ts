import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { bodySection, libraryTab, openSettings } from './helpers';

/**
 * Roadmap 2, Phase 13: the full drape. The nivi saree (its skirt hung free
 * from a yoke at the hips, the pallu over the left shoulder, the blouse
 * beneath; Phase 13.8) in its clothing study, and cloth in the wind.
 */

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}

const garments = (page: Page) => page.evaluate(() => window.__akritiE2E!.garments());
const fulls = (page: Page) => page.evaluate(() => window.__akritiE2E!.drapeStats().full);
const fill = (page: Page, id: string, value: number) => page.getByTestId(id).getByRole('spinbutton').fill(String(value));
const waitSaved = (page: Page) => expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 5000 });

// Worn over a blouse since Phase 13.8.
// The pallu's fall is the cloth's woven end, in a material of its own.
const SAREE = ['garment:choli/fitted', 'garment:saree-nivi/fitted', 'garment:saree-nivi/sheet', 'garment:saree-pallu/fitted', 'garment:saree-pallu:end/sheet'];

async function openStudy(page: Page) {
  await libraryTab(page, 'scene');
  await page.getByTestId('scene-section-presets').click();
  await page.getByTestId('scene-study.saree').click();
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  await expect.poll(async () => (await garments(page)).map((g) => `${g.material}/${g.kind}`).sort(), { timeout: 20000 }).toEqual(SAREE);
}

test.describe('Phase 13 — full drape', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop flow');

  test('the saree study: the skirt from the hips to the feet, the pallu over the left shoulder and down the back; saved and back after a reload', async ({ page }) => {
    const errors = await open(page);
    await openStudy(page);
    await expect.poll(() => fulls(page), { timeout: 15000 }).toBeGreaterThan(0);
    const list = await garments(page);
    const of = (m: string, kind: string) => list.find((g) => g.material === `garment:${m}` && g.kind === kind)!;
    const [pelvis, shoulder] = await page.evaluate(() => ['pelvis', 'upperArm.L'].map((j) => window.__akritiE2E!.jointWorld(j)!));
    const skirt = of('saree-nivi', 'sheet');
    // From just under the yoke at the hips down to the feet, and round the figure.
    expect(skirt.max[1]).toBeLessThan(pelvis![1] + 0.12);
    expect(skirt.max[1]).toBeGreaterThan(pelvis![1] - 0.12);
    expect(skirt.min[1]).toBeGreaterThan(-0.001);
    expect(skirt.min[1]).toBeLessThan(0.08);
    for (const k of [0, 2]) {
      expect(skirt.min[k]).toBeLessThan(pelvis![k]! - 0.1);
      expect(skirt.max[k]).toBeGreaterThan(pelvis![k]! + 0.1);
    }
    // The pallu over the left shoulder, its end hanging down the back.
    const pallu = of('saree-pallu', 'fitted');
    expect(pallu.max[1]).toBeGreaterThan(shoulder![1] - 0.02);
    const end = of('saree-pallu:end', 'sheet');
    expect(end.max[1]).toBeGreaterThan(shoulder![1] - 0.1);
    expect(end.min[1]).toBeLessThan(pelvis![1] + 0.2);
    expect(end.centre[2]).toBeLessThan(pelvis![2]);
    // The blouse on the chest, above the waist, its sleeves on the upper arms.
    const blouse = of('choli', 'fitted');
    expect(blouse.min[1]).toBeGreaterThan(pelvis![1] + 0.1);
    expect(blouse.max[1]).toBeLessThan(shoulder![1] + 0.08);
    expect(blouse.max[0] - blouse.min[0]).toBeGreaterThan(2 * Math.abs(shoulder![0] - pelvis![0]));

    await waitSaved(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(async () => (await garments(page)).map((g) => `${g.material}/${g.kind}`).sort(), { timeout: 20000 }).toEqual(SAREE);
    expect(errors).toEqual([]);
  });

  test('the weaves study: seven sarees, each in its weave, the pallu’s woven end on its fall only; kept over a reload', async ({ page }) => {
    const errors = await open(page);
    await libraryTab(page, 'scene');
    await page.getByTestId('scene-section-presets').click();
    await page.getByTestId('scene-study.weaves').click();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(async () => (await garments(page)).map((g) => `${g.material}/${g.kind}`).sort(), { timeout: 30000 }).toEqual(SAREE);
    // The first is a Kanjeevaram: small flowers over the body, the temple border, and the woven end only on the pallu's fall.
    const check = async () => {
      const list = await garments(page);
      const of = (m: string, kind: string) => list.find((g) => g.material === `garment:${m}` && g.kind === kind)!.woven;
      expect(of('saree-nivi', 'sheet')).toEqual({ motif: 1, border: 1, end: 0 });
      expect(of('saree-pallu', 'fitted')).toEqual({ motif: 1, border: 1, end: 0 });
      expect(of('saree-pallu:end', 'sheet')).toEqual({ motif: 1, border: 1, end: 0.45 });
      // The blouse keeps its own cloth.
      expect(of('choli', 'fitted').end).toBe(0);
    };
    await check();
    await waitSaved(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(async () => (await garments(page)).map((g) => `${g.material}/${g.kind}`).sort(), { timeout: 30000 }).toEqual(SAREE);
    await check();
    expect(errors).toEqual([]);
  });

  test('the kaccha dhoti draped as one cloth spans between the legs in a wide stance, its fan of pleats in front', async ({ page }) => {
    const errors = await open(page);
    await libraryTab(page, 'scene');
    await page.getByTestId('scene-section-presets').click();
    await page.getByTestId('scene-study.dhoti-drape').click();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect
      .poll(async () => (await garments(page)).map((g) => `${g.material}/${g.kind}`).sort(), { timeout: 20000 })
      .toEqual(['garment:dhoti-draped/fitted', 'garment:dhoti-draped/sheet', 'garment:dhoti-draped/sheet', 'garment:uttariya/fitted', 'garment:uttariya/sheet']);
    await expect.poll(() => fulls(page), { timeout: 15000 }).toBeGreaterThan(0);
    const list = await page.evaluate(() => window.__akritiE2E!.garments(Array.from({ length: 6000 }, (_, i) => i)));
    // The fan is the garment's first hanging sheet, the draped cloth its second.
    const fan = list.find((g) => g.material === 'garment:dhoti-draped' && g.name.endsWith(':0'))!;
    const cloth = list.find((g) => g.material === 'garment:dhoti-draped' && g.name.endsWith(':1'))!;
    const [kneeL, kneeR, hipL, hipR, pelvis] = await page.evaluate(() => ['shin.L', 'shin.R', 'thigh.L', 'thigh.R', 'pelvis'].map((j) => window.__akritiE2E!.jointWorld(j)!));
    const crotch = (hipL![1] + hipR![1]) / 2 - 0.08;
    const knees = (kneeL![1] + kneeR![1]) / 2;
    const [lo, hi] = [Math.min(kneeL![0], kneeR![0]) + 0.08, Math.max(kneeL![0], kneeR![0]) - 0.08];
    // Cloth between the knees and below the crotch: wrapped round each leg alone, there would be none.
    const between = cloth.samples.filter(([x, y]) => x > lo && x < hi && y < crotch && y > knees);
    expect(between.length).toBeGreaterThan(40);
    // In front of the middle, the fan lies over the cloth (it faces +z).
    const band = (q: [number, number, number][]) => q.filter(([x, y]) => Math.abs(x - pelvis![0]) < 0.06 && y < pelvis![1] && y > crotch - 0.05);
    const mean = (q: [number, number, number][]) => q.reduce((a, p) => a + p[2], 0) / Math.max(1, q.length);
    expect(band(fan.samples).length).toBeGreaterThan(8);
    expect(mean(band(fan.samples))).toBeGreaterThan(mean(band(cloth.samples)));
    expect(errors).toEqual([]);
  });

  test('hides and bark: the 3D model keeps their marks in its vertex colours', async ({ page }) => {
    const errors = await open(page);
    await libraryTab(page, 'scene');
    await page.getByTestId('scene-section-presets').click();
    await page.getByTestId('scene-study.skins').click();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(async () => (await garments(page)).filter((g) => g.material === 'garment:tiger-skin').length, { timeout: 20000 }).toBe(5);
    await openSettings(page, 'export');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-model').click()]);
    const bytes = await readFile((await download.path())!);
    const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8')) as {
      meshes: { primitives: { attributes: Record<string, number>; material?: number }[] }[];
      materials: { name?: string }[];
    };
    // Every part of the tiger skin, the deer skin and the bark cloth (by its material) carries its colours per vertex.
    const prims = gltf.meshes.flatMap((m) => m.primitives);
    for (const id of ['tiger-skin', 'deer-skin', 'valkala', 'valkala-uttariya']) {
      const parts = prims.filter((p) => gltf.materials[p.material!]?.name === `garment:${id}`);
      // The fitted part and each hanging part.
      expect(parts.length, id).toBeGreaterThanOrEqual(2);
      for (const p of parts) expect(p.attributes.COLOR_0, id).toBeDefined();
    }
    // Woven cloth keeps its colour in the texture (the sage's veshti).
    for (const p of prims.filter((p) => gltf.materials[p.material!]?.name === 'garment:veshti')) expect(p.attributes.COLOR_0).toBeUndefined();
    expect(errors).toEqual([]);
  });

  test('in the wind the pallu streams downwind', async ({ page }) => {
    const errors = await open(page);
    await openStudy(page);
    await page.waitForTimeout(1500);
    const still = (await garments(page)).find((g) => g.material === 'garment:saree-pallu:end' && g.kind === 'sheet')!;
    const before = await fulls(page);
    // A strong wind towards the back (the wind is set with the hair, in Body → Hair).
    await bodySection(page, 'hair');
    await fill(page, 'wind-direction', 180);
    await fill(page, 'wind-strength', 80);
    await expect.poll(() => fulls(page), { timeout: 15000 }).toBeGreaterThan(before);
    await expect
      .poll(async () => (await garments(page)).find((g) => g.material === 'garment:saree-pallu:end' && g.kind === 'sheet')!.min[2], { timeout: 15000 })
      .toBeLessThan(still.min[2] - 0.05);
    expect(errors).toEqual([]);
  });
});
