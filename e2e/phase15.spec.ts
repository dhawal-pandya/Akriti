import { expect, test, type Page } from '@playwright/test';
import { libraryTab, readJson } from './helpers';

/**
 * Roadmap 2, Phase 15: sets. Library → Scene → Set chooses the field before
 * Lanka; its hour, ground, haze and seed change and undo; it is drawn in the
 * viewport (the sky, ground and panels are in the scene) and goes back to the studio.
 */

type SetState = { id: string; seed: number; hour: string; sunFrom: number; ground: string; haze: number; detail: string } | null;
const setOf = (page: Page) => readJson<SetState>(page, 'data-set');

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready', { timeout: 60_000 });
  return errors;
}

test.describe('Phase 15 — sets', () => {
  test('the field before Lanka: chosen, its hour and ground changed, varied, undone, and back to the studio', async ({ page }) => {
    const errors = await open(page);
    expect(await setOf(page)).toBeNull();
    await libraryTab(page, 'scene');
    await page.getByTestId('scene-section-set').click();
    await expect(page.getByTestId('set-studio')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('set-lanka-field').click();
    await expect.poll(async () => (await setOf(page))?.id).toBe('lanka-field');
    expect(await setOf(page)).toMatchObject({ hour: 'afternoon', ground: 'trampled', detail: 'full' });
    // Drawn: its sky, ground and painted panels are in the scene.
    const parts = () => page.evaluate(() => window.__akritiE2E!.setParts());
    await expect.poll(async () => {
      const drawn = await parts();
      return ['akriti-set-sky', 'akriti-set-ground', 'akriti-set-panel', 'akriti-set-arrows'].every((n) => drawn.includes(n));
    }).toBe(true);
    await expect.poll(async () => (await parts()).filter((n: string) => n === 'akriti-set-panel').length).toBe(3);
    await page.getByTestId('set-hour-dusk').click();
    await page.getByTestId('set-ground-grass').click();
    await expect.poll(async () => (await setOf(page))?.hour).toBe('dusk');
    expect((await setOf(page))?.ground).toBe('grass');
    const seed = (await setOf(page))!.seed;
    await page.getByTestId('set-vary').click();
    await expect.poll(async () => (await setOf(page))?.seed).not.toBe(seed);
    await page.getByTestId('undo').first().click();
    await expect.poll(async () => (await setOf(page))?.seed).toBe(seed);
    await page.getByTestId('undo').first().click();
    await expect.poll(async () => (await setOf(page))?.ground).toBe('trampled');
    // The Scene tab's lighting stands aside while a set is on.
    await page.getByTestId('scene-section-new').click();
    await expect(page.getByTestId('look-under-set')).toBeVisible();
    await page.getByTestId('scene-section-set').click();
    // Light: the sky, the ground and the two farthest panels, nothing scattered.
    await page.getByTestId('set-detail-light').click();
    await expect.poll(async () => (await parts()).filter((n: string) => n === 'akriti-set-panel').length).toBe(2);
    expect(await parts()).not.toContain('akriti-set-arrows');
    await page.getByTestId('set-studio').click();
    await expect.poll(async () => setOf(page)).toBeNull();
    await expect.poll(async () => (await parts()).length).toBe(0);
    expect(errors).toEqual([]);
  });
});
