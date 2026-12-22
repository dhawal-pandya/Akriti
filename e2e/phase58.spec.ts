import { expect, test, type Page } from '@playwright/test';
import { readJson, addAsset, chooseBodyModel } from './helpers';

/**
 * Phase 5.8 acceptance: hair and flowing items drape on the posed body in the
 * drape worker; hair settings and wind are composition data (undo, autosave,
 * reload); new figures have hair; the detail setting falls back to solid.
 */
interface Item {
  id: string;
  assetId: string;
  hair?: Record<string, unknown>;
}
const items = (page: Page) => readJson<Item[]>(page, 'data-attachments');
const wind = (page: Page) => readJson<{ direction: number; strength: number }>(page, 'data-wind');
const stats = (page: Page) => page.evaluate(() => window.__akritiE2E!.drapeStats());

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}
const waitSaved = (page: Page) => expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 5000 });

async function openTab(page: Page, tab: 'poses' | 'items' | 'arms', tap = false) {
  if (!(await page.getByTestId('pose-library').isVisible())) await (tap ? page.getByTestId('library-toggle').tap() : page.getByTestId('library-toggle').click());
  await (tap ? page.getByTestId(`library-tab-${tab === 'arms' ? 'body' : tab}`).tap() : page.getByTestId(`library-tab-${tab === 'arms' ? 'body' : tab}`).click());
  if (tab === 'arms') await (tap ? page.getByTestId('body-section-arms').tap() : page.getByTestId('body-section-arms').click());
}
const fill = (page: Page, id: string, value: number) => page.getByTestId(id).getByRole('spinbutton').fill(String(value));

test.describe('Phase 5.8 — hair and flowing items (desktop)', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop flow');

  test('long hair and a mala drape with the pose and the wind; settings survive a reload', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await open(page);
    // A new figure is not bald.
    expect((await items(page)).map((i) => i.assetId)).toEqual(['hair-short']);
    await expect.poll(async () => (await stats(page)).full).toBeGreaterThan(0);

    await openTab(page, 'items');
    await addAsset(page, 'hair-long');
    await addAsset(page, 'rudraksha-mala');
    expect((await items(page)).map((i) => i.assetId)).toEqual(['hair-long', 'rudraksha-mala']);

    // Bending forward drapes again (a coarse drape, then a full one).
    const before = await stats(page);
    await openTab(page, 'poses');
    await page.getByTestId('pose-category-everyday').click();
    await page.getByTestId('preset-everyday.bending').click();
    await expect.poll(async () => (await stats(page)).full).toBeGreaterThan(before.full);
    expect((await stats(page)).failed).toBe(0);

    // Hair settings in the hair's panel.
    await openTab(page, 'items');
    await page.getByTestId('item-row-0').click();
    await expect(page.getByTestId('hair-controls')).toBeVisible();
    await fill(page, 'hair-length', 140);
    await fill(page, 'hair-curl', 60);
    await page.getByTestId('hair-parting-left').click();
    await page.getByTestId('hair-colour-a8763e').click();
    await expect.poll(async () => (await items(page))[0]!.hair).toEqual({ length: 1.4, curl: 0.6, parting: 'left', colour: '#a8763e' });

    // Wind from the figure's right, half strength.
    const full = (await stats(page)).full;
    await fill(page, 'wind-strength', 50);
    await fill(page, 'wind-direction', 90);
    await expect.poll(() => wind(page)).toEqual({ direction: 90, strength: 0.5 });
    await expect.poll(async () => (await stats(page)).full).toBeGreaterThan(full);

    // Undo takes the wind back off.
    await page.getByTestId('undo').first().click();
    await expect.poll(async () => (await wind(page)).strength).toBeLessThan(0.5);
    await page.getByTestId('redo').first().click();
    await expect.poll(() => wind(page)).toEqual({ direction: 90, strength: 0.5 });

    await waitSaved(page);
    const saved = await items(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    expect(await items(page)).toEqual(saved);
    expect(await wind(page)).toEqual({ direction: 90, strength: 0.5 });
    await expect.poll(async () => (await stats(page)).full).toBeGreaterThan(0);

    // Solid detail: no drape, the static shapes.
    await openTab(page, 'items');
    await page.getByTestId('item-row-0').click();
    await page.getByTestId('hair-quality-solid').click();
    await expect(page.getByTestId('hair-quality-solid')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('hair-quality-medium').click();
    expect(errors).toEqual([]);
  });

  test('default hair follows the body; a garland held in two hands and a japa mala drape', async ({ page }) => {
    const errors = await open(page);
    await page.getByTestId('library-toggle').click();
    await chooseBodyModel(page, 'ubc-female');
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(async () => (await items(page)).map((i) => i.assetId)).toEqual(['hair-long']);
    await openTab(page, 'items');
    await addAsset(page, 'held-garland');
    await addAsset(page, 'japa-mala');
    expect((await items(page)).map((i) => i.assetId)).toEqual(['hair-long', 'held-garland', 'japa-mala']);
    const n = (await stats(page)).full;
    await expect.poll(async () => (await stats(page)).full).toBeGreaterThan(n);
    expect((await stats(page)).failed).toBe(0);
    expect(errors).toEqual([]);
  });
});

test.describe('Phase 5.8 — mobile', () => {
  test.skip(({ isMobile }) => !isMobile, 'mobile flow');

  test('hair controls by touch; fewer strands by default on a touch screen', async ({ page }) => {
    const errors = await open(page);
    // Hair is in Body → Hair; its detail setting in Settings → View.
    await page.getByTestId('settings-toggle').tap();
    await page.getByTestId('settings-tab-view').tap();
    await expect(page.getByTestId('hair-quality-low')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('settings-close').tap();
    await page.getByTestId('library-toggle').tap();
    await page.getByTestId('library-tab-body').tap();
    await page.getByTestId('body-section-hair').tap();
    await expect(page.getByTestId('hair-controls')).toBeVisible();
    await page.getByTestId('hair-colour-d8b77a').tap();
    await expect.poll(async () => (await items(page))[0]!.hair).toEqual({ colour: '#d8b77a' });
    await expect.poll(async () => (await stats(page)).full).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
});
