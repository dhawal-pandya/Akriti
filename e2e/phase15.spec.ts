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
  test('the field before Lanka: chosen, its hour and ground changed, varied, undone, and back to the studio', async ({ page, isMobile }) => {
    const errors = await open(page);
    expect(await setOf(page)).toBeNull();
    await libraryTab(page, 'scene');
    await page.getByTestId('scene-section-set').click();
    await expect(page.getByTestId('set-studio')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('set-lanka-field').click();
    await expect.poll(async () => (await setOf(page))?.id).toBe('lanka-field');
    expect(await setOf(page)).toMatchObject({ hour: 'afternoon', ground: 'trampled', detail: 'full' });
    // Drawn: its sky, ground and painted panels are in the scene (a phone always draws it light: two panels, nothing scattered).
    const parts = () => page.evaluate(() => window.__akritiE2E!.setParts());
    await expect.poll(async () => {
      const drawn = await parts();
      return ['akriti-set-sky', 'akriti-set-ground', 'akriti-set-panel', ...(isMobile ? [] : ['akriti-set-arrows'])].every((n) => drawn.includes(n));
    }).toBe(true);
    await expect.poll(async () => (await parts()).filter((n: string) => n === 'akriti-set-panel').length).toBe(isMobile ? 2 : 3);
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

  test('the vanaras’ weapons: a great tree raised overhead from the pose library, in both hands; the field before Lanka’s scene opens on its set', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'a seven-figure scene: desktop only');
    const errors = await open(page);
    const attachments = () => readJson<{ assetId: string; target: { jointId: string } }[]>(page, 'data-attachments');
    // Tree raised: the pose puts the tree in the right hand; the left lies under its trunk.
    await libraryTab(page, 'poses');
    await page.getByTestId('pose-category-action').click();
    await page.getByTestId('preset-action.tree-overhead').click();
    await expect.poll(async () => (await attachments()).map((a) => `${a.assetId}@${a.target.jointId}`)).toContain('uprooted-tree@hand.R');
    const [left, right] = await page.evaluate(() => ['hand.L', 'hand.R'].map((j) => window.__akritiE2E!.jointWorld(j)!));
    // Both hands above the head, the trunk's width apart along it.
    const head = await page.evaluate(() => window.__akritiE2E!.jointWorld('head')!);
    expect(left![1]).toBeGreaterThan(head![1] + 0.2);
    expect(right![1]).toBeGreaterThan(head![1] + 0.2);
    // The scene: seven figures on the field before Lanka, rocks and broken boughs on its ground.
    await libraryTab(page, 'scene');
    await page.getByTestId('scene-section-presets').click();
    await page.getByTestId('scene-battle.lanka-field').click();
    await expect.poll(async () => (await setOf(page))?.id, { timeout: 30_000 }).toBe('lanka-field');
    await expect.poll(async () => (await readJson<string[]>(page, 'data-figures')).length).toBe(7);
    const parts = () => page.evaluate(() => window.__akritiE2E!.setParts());
    await expect.poll(async () => (await parts()).filter((n: string) => n === 'akriti-set-rocks' || n === 'akriti-set-branches').length, { timeout: 30_000 }).toBe(2);
    expect(errors).toEqual([]);
  });
});
