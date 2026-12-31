import { expect, test, type Page } from '@playwright/test';
import { libraryTab, openInspector, readJson } from './helpers';

/**
 * Roadmap 2, Phase 14: the animals' trappings (task 5) and riders (task 9), in the app.
 * An animal's Items tab offers only its trappings; one is dyed and made silver from
 * the inspector, undoably. A rider sits on its animal; the inspector's Rides gets it
 * down and back up, and turns it side-saddle.
 */

async function open(page: Page, scene: string) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`./?e2e&scene=${scene}`);
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready', { timeout: 60_000 });
  return errors;
}

type Item = { id: string; assetId: string; colour?: string; metal?: string };
type Placement = { position: [number, number, number]; rotation: [number, number, number]; rides?: string };
const attachments = (page: Page) => readJson<Item[]>(page, 'data-attachments');
const placement = (page: Page) => readJson<Placement>(page, 'data-figure-transform');
const figures = (page: Page) => readJson<string[]>(page, 'data-figures');

async function chooseFigure(page: Page, index: number) {
  await libraryTab(page, 'scene');
  await page.getByTestId('scene-section-new').click();
  await page.getByTestId(`figure-select-${index}`).click();
  await expect.poll(async () => page.getByTestId('viewport').getAttribute('data-active-figure')).toBe((await figures(page))[index]);
}

test.describe('Phase 14 — trappings and riders', () => {
  test('a horse wears only its trappings: a harness added, dyed green and made silver, undoably', async ({ page }) => {
    const errors = await open(page, 'gentle.adorned');
    await chooseFigure(page, 1);
    expect((await attachments(page)).map((a) => a.assetId)).toEqual(['horse-bridle', 'horse-saddle', 'horse-plume', 'creature-garland']);
    await libraryTab(page, 'items');
    await page.getByTestId('items-section-trappings').click();
    // Its own trappings, nobody else's, and no person's items.
    await expect(page.getByTestId('asset-horse-harness')).toBeVisible();
    await expect(page.getByTestId('asset-elephant-caparison')).toHaveCount(0);
    await page.getByTestId('item-search').fill('trishul');
    await expect(page.getByTestId('asset-trishul')).toHaveCount(0);
    await page.getByTestId('item-search').fill('');
    await page.getByTestId('items-section-trappings').click();
    await page.getByTestId('asset-horse-harness').click();
    await expect.poll(async () => (await attachments(page)).map((a) => a.assetId)).toContain('horse-harness');
    await openInspector(page);
    await expect(page.getByTestId('selected-item-label')).toHaveText('Chariot harness');
    await page.getByTestId('item-colour-1d6b3a').click();
    await page.getByTestId('item-metal-silver').click();
    const harness = async () => (await attachments(page)).find((a) => a.assetId === 'horse-harness');
    await expect.poll(async () => (await harness())?.metal).toBe('silver');
    expect((await harness())?.colour).toBe('#1d6b3a');
    await page.getByTestId('undo').first().click();
    await expect.poll(async () => (await harness())?.metal ?? 'gold').toBe('gold');
    expect((await harness())?.colour).toBe('#1d6b3a');
    expect(errors).toEqual([]);
  });

  test('a rider sits on its horse; Rides gets it down beside the horse and back up, side-saddle', async ({ page }) => {
    const errors = await open(page, 'gentle.riders');
    const [horse] = await figures(page);
    await chooseFigure(page, 1);
    expect(await placement(page)).toEqual({ position: [0, 0, 0], rotation: [0, 0, 0], rides: horse });
    await openInspector(page);
    const rides = page.getByTestId('figure-rides');
    await expect(rides).toHaveValue(horse!);
    await rides.selectOption('');
    await expect.poll(async () => (await placement(page)).rides).toBeUndefined();
    // Down on the floor, beside where the horse stands.
    expect((await placement(page)).position[1]).toBe(0);
    await page.getByTestId('undo').first().click();
    await expect.poll(async () => (await placement(page)).rides).toBe(horse);
    await page.getByTestId('figure-seat-side').click();
    await expect.poll(async () => (await placement(page)).rotation).toEqual([0, 90, 0]);
    expect(errors).toEqual([]);
  });
});
