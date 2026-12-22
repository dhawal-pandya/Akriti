import { expect, test, type Page } from '@playwright/test';
import { readJson, openInspector, addAsset } from './helpers';

/**
 * Phase 5 acceptance: the accessory & object studio. Happy path from the spec:
 * a multi-armed figure gets a crown, hairstyle, garland, skull bowl and
 * trishul; objects are assigned to hands and their placement adjusted
 * (resized, detached into the scene and attached again); everything survives
 * a reload.
 */
interface Item {
  id: string;
  assetId: string;
  target: { jointId: string; limbId?: string };
  transform: { position: number[]; rotation: number[]; scale: number };
  visible: boolean;
}
type Free = Omit<Item, 'target'>;

const items = (page: Page) => readJson<Item[]>(page, 'data-attachments');
const free = (page: Page) => readJson<Free[]>(page, 'data-scene-objects');
const pose = (page: Page) => readJson<Record<string, { x: number; y: number; z: number }>>(page, 'data-pose');
const itemWorld = (page: Page, id: string) => page.evaluate((k) => window.__akritiE2E!.attachmentWorld(k), id);
const dist = (a: number[] | null, b: number[] | null) => Math.hypot(a![0]! - b![0]!, a![1]! - b![1]!, a![2]! - b![2]!);

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}

const waitSaved = (page: Page) => expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 5000 });

async function openTab(page: Page, tab: 'poses' | 'mudras' | 'arms' | 'items', tap = false) {
  if (!(await page.getByTestId('pose-library').isVisible())) await (tap ? page.getByTestId('library-toggle').tap() : page.getByTestId('library-toggle').click());
  // Arms and Hands are sub-tabs of Body.
  const sub = tab === 'arms' ? 'arms' : tab === 'mudras' ? 'hands' : null;
  const top = sub ? 'body' : tab;
  await (tap ? page.getByTestId(`library-tab-${top}`).tap() : page.getByTestId(`library-tab-${top}`).click());
  if (sub) await (tap ? page.getByTestId(`body-section-${sub}`).tap() : page.getByTestId(`body-section-${sub}`).click());
}

test.describe('Phase 5 — accessory & object studio (desktop)', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop flow');

  test('happy path: crown, hair, garland, kapala and trishul on a four-armed figure; adjust, detach, re-attach; survives reload', async ({ page }) => {
    const errors = await open(page);
    await openInspector(page);

    // A multi-armed figure.
    await openTab(page, 'arms');
    await page.getByTestId('add-arm-pair').click();
    await expect(page.getByTestId('arm-count')).toHaveText('4');

    // Crown, hairstyle and garland, found by searching the catalogue.
    await openTab(page, 'items');
    const search = page.getByTestId('item-search');
    await search.fill('crown');
    await expect(page.getByTestId('asset-trishul')).toHaveCount(0);
    await page.getByTestId('asset-crown-mukut').click();
    await search.fill('');
    // Hair is chosen in Body → Hair.
    await addAsset(page, 'hair-jata');
    await addAsset(page, 'mund-mala');

    // Skull bowl to the first extra arm, trishul to the second.
    await openTab(page, 'arms');
    await page.getByTestId('arm-select-0').click();
    await openTab(page, 'items');
    await addAsset(page, 'kapala');
    await openTab(page, 'arms');
    await page.getByTestId('arm-select-1').click();
    await openTab(page, 'items');
    await addAsset(page, 'trishul');

    let its = await items(page);
    expect(its.map((i) => [i.assetId, i.target.jointId, Boolean(i.target.limbId)])).toEqual([
      ['crown-mukut', 'head', false],
      ['hair-jata', 'head', false],
      ['mund-mala', 'spine3', false],
      ['kapala', expect.stringMatching(/^hand\./), true],
      ['trishul', expect.stringMatching(/^hand\./), true],
    ]);
    // Holding closes the trishul hand; the bowl's hand is cupped.
    const trishul = its[4]!;
    const limbPose = async (limbId: string) => (await readJson<{ id: string; pose: Record<string, { z: number }> }[]>(page, 'data-limbs')).find((l) => l.id === limbId)!.pose;
    const side = trishul.target.jointId.slice(-1);
    expect((await limbPose(trishul.target.limbId!))[`middle2.${side}`]!.z).toBeGreaterThan(50);

    // Adjust the trishul: select it in the list (hair is not listed: it is in Body), resize it, switch the gizmo to Resize.
    await page.getByTestId('items-section-figure').click();
    await page.getByTestId('item-row-3').click();
    await expect(page.getByTestId('attachment-inspector')).toBeVisible();
    await page.getByTestId('item-scale').getByRole('spinbutton').fill('1.5');
    await page.getByTestId('item-scale').getByRole('spinbutton').press('Enter');
    await expect.poll(async () => (await items(page))[4]!.transform.scale).toBe(1.5);
    await page.getByTestId('item-gizmo-scale').click();
    await expect(page.getByTestId('item-gizmo-scale')).toHaveAttribute('aria-checked', 'true');

    // Detach it into the scene: it stays exactly where it was.
    await expect.poll(() => itemWorld(page, trishul.id)).not.toBeNull();
    const held = await itemWorld(page, trishul.id);
    await page.getByTestId('item-target').selectOption('__scene__');
    await expect.poll(async () => (await free(page)).map((o) => o.id)).toEqual([trishul.id]);
    expect((await items(page)).map((i) => i.id)).not.toContain(trishul.id);
    await expect.poll(async () => dist(await itemWorld(page, trishul.id), held)).toBeLessThan(1e-3);
    // Free items are moved in world space.
    await page.getByTestId('item-position-1').getByRole('spinbutton').fill('1.2');
    await page.getByTestId('item-position-1').getByRole('spinbutton').press('Enter');
    await expect.poll(async () => (await free(page))[0]!.transform.position[1]).toBe(1.2);

    // Remove a mistaken item with the list's × button; undo brings it back.
    await addAsset(page, 'sword');
    const n = (await items(page)).length;
    await page.getByTestId('items-section-figure').click();
    await page.getByTestId(`item-remove-${n - 2}`).click();
    await expect.poll(async () => (await items(page)).map((i) => i.assetId)).not.toContain('sword');
    await page.getByTestId('undo').first().click();
    await expect.poll(async () => (await items(page)).map((i) => i.assetId)).toContain('sword');
    await page.getByTestId('redo').first().click();
    await expect.poll(async () => (await items(page)).map((i) => i.assetId)).not.toContain('sword');

    // Save, reload: attached and free items come back exactly.
    await waitSaved(page);
    its = await items(page);
    const fr = await free(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(() => items(page)).toEqual(its);
    expect(await free(page)).toEqual(fr);
    await expect.poll(() => itemWorld(page, trishul.id)).not.toBeNull();

    // Attach it again, to a hand: back at that hand's grip.
    await page.getByTestId('library-toggle').click();
    await page.getByTestId('library-tab-items').click();
    await page.getByTestId('item-list').getByText('Free in the scene').click();
    await page.getByTestId('item-target').selectOption({ index: 0 });
    await expect.poll(async () => (await free(page)).length).toBe(0);
    expect((await items(page)).find((i) => i.id === trishul.id)!.target.jointId).toMatch(/^hand\./);
    expect(errors).toEqual([]);
  });

  test('Mudras library tab: Grip with its arm placement holds a shaft upright', async ({ page }) => {
    const errors = await open(page);
    await openTab(page, 'mudras');
    await page.getByTestId('mudra-target-hand').selectOption({ index: 1 });
    await page.getByTestId('hands-section-basic').click();
    await expect(page.getByTestId('library-mudra-place-arm')).toBeChecked();
    await page.getByTestId('library-mudra-grip').click();
    await expect.poll(async () => (await pose(page))['middle2.R']?.z ?? 0).toBeGreaterThan(50);
    expect((await pose(page))['forearm.R']!.y).toBeGreaterThan(80);
    await page.getByTestId('hands-section-mudra').click();
    await page.getByTestId('library-mudra-abhaya').click();
    await expect.poll(async () => (await pose(page))['middle2.R']?.z ?? 0).toBeLessThan(20);
    expect(errors).toEqual([]);
  });
});

test.describe('Phase 5 — items on touch', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch flow');

  test('search, add and remove an item with taps', async ({ page }) => {
    const errors = await open(page);
    await openTab(page, 'items', true);
    await page.getByTestId('item-search').fill('vajra');
    await addAsset(page, 'vajra');
    // (A new figure starts with its default hair.)
    await expect.poll(async () => (await items(page)).map((i) => i.assetId)).toEqual(['hair-short', 'vajra']);
    // Adding keeps the library open; clear the search and remove it from the figure's list.
    await page.getByTestId('item-search').fill('');
    await page.getByTestId('items-section-figure').tap();
    await page.getByTestId('item-remove-0').tap();
    await expect.poll(async () => (await items(page)).map((i) => i.assetId)).toEqual(['hair-short']);
    expect(errors).toEqual([]);
  });
});
