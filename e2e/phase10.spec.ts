import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { libraryTab, openSettings } from './helpers';

/**
 * Roadmap 2, Phase 10 (spike): a fitted kaccha dhoti and its hanging pleat
 * fan on Rama, in the clothing study scene.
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
const waitSaved = (page: Page) => expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 5000 });

async function openStudy(page: Page) {
  await libraryTab(page, 'scene');
  await page.getByTestId('scene-section-presets').click();
  await page.getByTestId('scene-study.rama-dhoti').click();
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
}

test.describe('Phase 10 — clothing spike', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop flow');

  test('the study dresses Rama: the dhoti at the hips, its pleats settled in front, the uttariya over his shoulder; saved and back after a reload', async ({ page }) => {
    const errors = await open(page);
    expect(await garments(page)).toEqual([]);
    await openStudy(page);
    // Built in the background: the dhoti and its fan, the uttariya and its end.
    await expect.poll(async () => (await garments(page)).map((g) => `${g.material}/${g.kind}`).sort(), { timeout: 15000 }).toEqual([
      'garment:dhoti-kaccha/fitted',
      'garment:dhoti-kaccha/sheet',
      'garment:uttariya/fitted',
      'garment:uttariya/sheet',
    ]);
    const before = await fulls(page);
    await expect.poll(() => fulls(page), { timeout: 10000 }).toBeGreaterThan(before);

    const list = await garments(page);
    const fitted = list.find((g) => g.kind === 'fitted' && g.material === 'garment:dhoti-kaccha')!;
    const fan = list.find((g) => g.kind === 'sheet' && g.material === 'garment:dhoti-kaccha')!;
    const uttariya = list.find((g) => g.kind === 'fitted' && g.material === 'garment:uttariya')!;
    // Over the chest and up to the left shoulder.
    expect(uttariya.max[1]).toBeGreaterThan(1.4);
    expect(uttariya.max[0]).toBeGreaterThan(0.1);
    // Waist to mid-shin on a standing figure about 1.8 m tall.
    expect(fitted.max[1]).toBeGreaterThan(0.95);
    expect(fitted.max[1]).toBeLessThan(1.15);
    expect(fitted.min[1]).toBeGreaterThan(0.25);
    expect(fitted.min[1]).toBeLessThan(0.5);
    // The fan hangs in front of the figure, at its middle, from the waist down.
    expect(Math.abs(fan.centre[0])).toBeLessThan(0.05);
    expect(fan.max[2]).toBeGreaterThan(fitted.centre[2]);
    expect(fan.max[1]).toBeLessThan(fitted.max[1] + 0.02);
    expect(fan.min[1]).toBeGreaterThan(0.05);

    await waitSaved(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(async () => (await garments(page)).length, { timeout: 15000 }).toBe(4);
    expect(errors).toEqual([]);
  });

  test('the fan follows a new pose: seated, it falls between the knees to the floor, not through the legs', async ({ page }) => {
    const errors = await open(page);
    await openStudy(page);
    await expect.poll(async () => (await garments(page)).length, { timeout: 15000 }).toBe(4);
    await libraryTab(page, 'poses');
    await page.getByTestId('pose-category-everyday').click();
    const before = await fulls(page);
    await page.getByTestId('preset-everyday.sitting').click();
    await expect.poll(() => fulls(page), { timeout: 10000 }).toBeGreaterThan(before);
    const fanNow = async () => (await garments(page)).find((g) => g.kind === 'sheet' && g.material === 'garment:dhoti-kaccha')!;
    const [kneeL, kneeR, pelvis] = await page.evaluate(() => ['shin.L', 'shin.R', 'pelvis'].map((j) => window.__akritiE2E!.jointWorld(j)!));
    // The cloth settles over several steps; on a loaded machine it is still coming down at the first.
    await expect
      .poll(async () => {
        const f = await fanNow();
        return f.min[0] > kneeR![0] - 0.05 && f.max[0] < kneeL![0] + 0.05;
      }, { timeout: 15000 })
      .toBe(true);
    const fan = await fanNow();
    // Between the knees (spreading a little where it lies on the floor), in front of the hips, from about the lap down to the floor and not under it.
    expect(fan.min[0]).toBeGreaterThan(kneeR![0] - 0.05);
    expect(fan.max[0]).toBeLessThan(kneeL![0] + 0.05);
    expect(fan.centre[2]).toBeGreaterThan(pelvis![2]);
    expect(fan.min[1]).toBeGreaterThan(-0.001);
    expect(fan.min[1]).toBeLessThan(0.05);
    expect(fan.max[1]).toBeGreaterThan(pelvis![1]);
    expect(errors).toEqual([]);
  });

  test('the 3D model keeps the cloth: each garment with its border texture, as shown', async ({ page }) => {
    const errors = await open(page);
    await openStudy(page);
    await expect.poll(async () => (await garments(page)).length, { timeout: 15000 }).toBe(4);
    await openSettings(page, 'export');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-model').click()]);
    const bytes = await readFile((await download.path())!);
    const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8')) as {
      nodes: { name?: string; mesh?: number }[];
      meshes: { primitives: { attributes: Record<string, number>; material?: number }[] }[];
      materials: { name?: string; pbrMetallicRoughness?: { baseColorTexture?: { index: number }; metallicRoughnessTexture?: { index: number } } }[];
    };
    const cloth = gltf.nodes.filter((n) => n.name?.startsWith('garment:') && n.mesh !== undefined);
    // The dhoti and its fan, the uttariya and its end.
    expect(cloth.length).toBe(4);
    const textures = new Set<number>();
    for (const n of cloth)
      for (const prim of gltf.meshes[n.mesh!]!.primitives) {
        expect(prim.attributes.TEXCOORD_0, n.name).toBeDefined();
        const m = gltf.materials[prim.material!]!;
        expect(m.pbrMetallicRoughness?.baseColorTexture, n.name).toBeTruthy();
        expect(m.pbrMetallicRoughness?.metallicRoughnessTexture, n.name).toBeTruthy();
        textures.add(m.pbrMetallicRoughness!.baseColorTexture!.index).add(m.pbrMetallicRoughness!.metallicRoughnessTexture!.index);
      }
    // One colour and one shine texture per textile (the dhoti's and the uttariya's), shared by its hanging parts.
    expect(textures.size).toBe(4);
    expect(errors).toEqual([]);
  });
});
