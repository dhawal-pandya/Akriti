import { expect, test, type Page } from '@playwright/test';
import { libraryTab, readJson } from './helpers';

/**
 * Roadmap 2, Phase 13.9: scenery. Items → Scenery stands a bush on the ground
 * in front of the figure, on its own in the scene (worn by no one), as one undo
 * step.
 */

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}

type SceneObject = { assetId: string; transform: { position: [number, number, number] } };
const sceneObjects = (page: Page) => readJson<SceneObject[]>(page, 'data-scene-objects');
const attachments = (page: Page) => readJson<{ assetId: string }[]>(page, 'data-attachments');

test.describe('Phase 13.9 — scenery', () => {
  test('a bush from the library stands in the scene in front of the figure; undo takes it away', async ({ page }) => {
    const errors = await open(page);
    await libraryTab(page, 'items');
    await page.getByTestId('items-section-scenery').click();
    await expect(page.getByTestId('asset-bush-low')).toBeVisible();
    await page.getByTestId('asset-bush').click();
    await expect.poll(async () => (await sceneObjects(page)).map((o) => o.assetId)).toEqual(['bush']);
    // On the ground, ahead of the figure (which faces +Z), and not worn.
    const [bush] = await sceneObjects(page);
    expect(bush!.transform.position[1]).toBe(0);
    expect(bush!.transform.position[2]).toBeGreaterThan(1);
    expect((await attachments(page)).some((a) => a.assetId === 'bush')).toBe(false);
    await page.getByTestId('undo').first().click();
    await expect.poll(async () => (await sceneObjects(page)).length).toBe(0);
    expect(errors).toEqual([]);
  });
});
