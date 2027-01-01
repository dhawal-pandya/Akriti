import { expect, test, type Page } from '@playwright/test';
import { libraryTab, readJson } from './helpers';

/**
 * Roadmap 2, Phase 15.7: built props. Items → Props puts a prop with a top
 * under the figure and lifts it on, as one undo step; a prop without a top
 * stands in front; *Stand the figure on it* moves the figure onto one placed;
 * *Yoke four horses* stands four harnessed horses at a chariot.
 */

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}

type SceneObject = { id: string; assetId: string; transform: { position: [number, number, number] } };
type Placement = { position: [number, number, number]; rotation: [number, number, number] };
const sceneObjects = (page: Page) => readJson<SceneObject[]>(page, 'data-scene-objects');
const placement = (page: Page) => readJson<Placement>(page, 'data-figure-transform');
const figures = (page: Page) => readJson<string[]>(page, 'data-figures');

test.describe('Phase 15.7 — built props', () => {
  test('a plinth goes under the figure and lifts it on; undo sets it down again', async ({ page }) => {
    const errors = await open(page);
    await libraryTab(page, 'items');
    await page.getByTestId('items-section-prop').click();
    await expect(page.getByTestId('asset-simhasana')).toBeVisible();
    await page.getByTestId('asset-plinth').click();
    await expect.poll(async () => (await sceneObjects(page)).map((o) => o.assetId)).toEqual(['plinth']);
    const [plinth] = await sceneObjects(page);
    const lifted = await placement(page);
    expect(lifted.position[1]).toBeGreaterThan(0.3);
    expect(lifted.position[0]).toBeCloseTo(plinth!.transform.position[0], 3);
    // One step back: no plinth, the figure on the floor.
    await page.getByTestId('undo').first().click();
    await expect.poll(async () => (await sceneObjects(page)).length).toBe(0);
    expect((await placement(page)).position[1]).toBe(0);
    expect(errors).toEqual([]);
  });

  test('a chariot: the figure stands in it, and four horses are yoked to it', async ({ page }) => {
    const errors = await open(page);
    await libraryTab(page, 'items');
    await page.getByTestId('items-section-prop').click();
    await page.getByTestId('asset-ratha').click();
    await expect.poll(async () => (await sceneObjects(page)).map((o) => o.assetId)).toEqual(['ratha']);
    expect((await placement(page)).position[1]).toBeGreaterThan(0.9);
    // Its inspector: select it in the list (props free in the scene are listed with what the figure wears).
    await page.getByTestId('items-section-figure').click();
    await page.getByTestId('item-row-0').click();
    await expect(page.getByTestId('attachment-inspector')).toBeVisible();
    await expect(page.getByTestId('item-stand-on')).toBeVisible();
    await page.getByTestId('item-yoke-horses').click();
    await expect.poll(async () => (await figures(page)).length).toBe(5);
    expect(errors).toEqual([]);
  });
});
