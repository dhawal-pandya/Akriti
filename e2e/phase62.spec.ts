import { expect, test, type Page } from '@playwright/test';
import { addAsset, bodySection, closeSettings, libraryTab, openSettings, readJson, setMode } from './helpers';

/** Opens the app with the test hooks, and collects page errors. */
async function openApp(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}

/**
 * Phase 6.2 — a simpler workspace: Camera / Edit as one switch (the inspector
 * belongs to Edit mode), rarely used options and the project in Settings, the
 * body's hair, arms and skin in Body, and hands with dance hastas and finger
 * controls.
 */

type Pose = Record<string, { x: number; y: number; z: number }>;
const pose = (page: Page) => readJson<Pose>(page, 'data-pose');
const items = (page: Page) => readJson<{ assetId: string }[]>(page, 'data-attachments');

test.describe('Phase 6.2 — simpler workspace (desktop)', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop flow');

  test('top bar, camera/edit switch and settings', async ({ page }) => {
    const errors = await openApp(page);
    // The top bar keeps only what is used all the time.
    for (const gone of ['inspector-toggle', 'project-menu', 'body-model-select', 'grid-toggle', 'material-menu', 'skeleton-toggle']) await expect(page.getByTestId(gone)).toHaveCount(0);
    await expect(page.getByTestId('settings-toggle')).toBeVisible();

    // Camera mode: a tap on the body focuses it, but no inspector opens.
    const toggle = page.getByTestId('mode-toggle');
    await expect(toggle).toHaveAttribute('data-mode', 'camera');
    await expect(toggle).toHaveText('📷');
    const p = await page.evaluate(() => window.__akritiE2E!.projectBetween('upperArm.L', 'forearm.L', 0.5));
    await page.mouse.click(p!.x, p!.y);
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-selection', /upperArm\.L|forearm\.L/);
    await expect(page.getByTestId('inspector')).toBeHidden();

    // Edit mode opens it; back to Camera hides it again.
    await setMode(page, 'edit');
    await expect(toggle).toHaveText('✋');
    await expect(page.getByTestId('inspector')).toBeVisible();
    await setMode(page, 'camera');
    await expect(page.getByTestId('inspector')).toBeHidden();

    // Adding an item just puts it on: the mode stays, the library stays open to add more.
    await addAsset(page, 'trishul');
    await expect.poll(async () => (await items(page)).map((i) => i.assetId)).toEqual(['hair-short', 'trishul']);
    await expect(toggle).toHaveAttribute('data-mode', 'camera');
    await expect(page.getByTestId('inspector')).toBeHidden();
    await addAsset(page, 'crown-mukut');
    await expect(toggle).toHaveAttribute('data-mode', 'camera');
    // Choosing an item on the figure to adjust it switches to Edit with its controls.
    await page.getByTestId('items-section-figure').click();
    await page.getByTestId('item-row-1').click();
    await expect(toggle).toHaveAttribute('data-mode', 'edit');
    await expect(page.getByTestId('attachment-inspector')).toBeVisible();
    // In Edit mode, a new item's controls open straight away.
    await addAsset(page, 'damaru');
    await expect(page.getByTestId('attachment-inspector')).toBeVisible();

    // Settings → View holds the rarely used options.
    await openSettings(page, 'view');
    await page.getByTestId('grid-toggle').uncheck();
    await expect(page.getByTestId('grid-toggle')).not.toBeChecked();
    await expect(page.getByTestId('rig-total-bones')).toHaveText('65');
    await closeSettings(page);
    await expect(page.getByTestId('settings-dialog')).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('defaults apply to new projects; the project lives in Settings', async ({ page }) => {
    await openApp(page);
    await openSettings(page, 'defaults');
    await page.getByTestId('default-lighting').selectOption('dramatic');
    await page.getByTestId('default-floor-solid').click();
    await openSettings(page, 'project');
    await page.getByTestId('project-name-input').fill('Defaults check');
    await page.getByTestId('project-name-input').press('Enter');
    await page.getByTestId('new-project').click();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-lighting', 'dramatic');
    // The defaults survive a reload (device preference).
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await openSettings(page, 'defaults');
    await expect(page.getByTestId('default-lighting')).toHaveValue('dramatic');
    await page.getByTestId('defaults-reset').click();
    await expect(page.getByTestId('default-lighting')).toHaveValue('studio');
  });

  test('Body: type, hair, arms and skin in sub-tabs', async ({ page }) => {
    const errors = await openApp(page);
    await bodySection(page, 'type');
    await expect(page.getByTestId('body-model')).toHaveAttribute('data-value', 'ubc-male');
    // New figures start with hair and Sand skin.
    expect((await items(page)).map((i) => i.assetId)).toEqual(['hair-short']);
    await bodySection(page, 'hair');
    await expect(page.getByTestId('asset-hair-short')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('asset-hair-long').click();
    expect((await items(page)).map((i) => i.assetId)).toEqual(['hair-long']);
    await expect(page.getByTestId('hair-controls')).toBeVisible();
    await page.getByTestId('hair-none').click();
    expect(await items(page)).toEqual([]);
    await page.getByTestId('undo').click();
    await expect.poll(async () => (await items(page)).map((i) => i.assetId)).toEqual(['hair-long']);
    await bodySection(page, 'arms');
    await page.getByTestId('add-arm-pair').click();
    await expect(page.getByTestId('arm-count')).toHaveText('4');
    await bodySection(page, 'skin');
    await expect(page.getByTestId('skin-tone-name')).toHaveText('Sand');
    await page.getByTestId('material-textured').click();
    await expect(page.getByTestId('material-textured')).toHaveAttribute('aria-checked', 'true');
    // Items: sub-tabs by kind; hair is not among them.
    await libraryTab(page, 'items');
    await page.getByTestId('items-section-weapon').click();
    await expect(page.getByTestId('asset-trishul')).toBeVisible();
    await expect(page.locator('[data-testid^="asset-hair-"]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('Hands: a dance hasta, single fingers, and Dhyana', async ({ page }) => {
    const errors = await openApp(page);
    await libraryTab(page, 'mudras');
    await page.getByTestId('hands-section-hasta').click();
    await expect(page.locator('[data-testid="hands-list-hasta"] li')).toHaveCount(28);
    // Mayura on the right hand: ring fingertip to the thumb, the arm raised to show it.
    await page.getByTestId('mudra-target-hand').selectOption('/R');
    await page.getByTestId('library-mudra-mayura').click();
    await expect(page.getByTestId('mudra-info')).toContainText('Peacock');
    await expect.poll(async () => (await pose(page))['ring1.R']?.z ?? 0).toBeGreaterThan(20);
    expect((await pose(page))['upperArm.R']).toBeTruthy();

    // Fingers: bend the index tip alone, no joint picking needed.
    await page.getByTestId('hands-section-fingers').click();
    await page.getByTestId('finger-more-index').click();
    await page.getByTestId('joint-index3-z').getByRole('spinbutton').fill('45');
    await expect.poll(async () => (await pose(page))['index3.R']?.z).toBe(45);
    await page.getByTestId('curl-pinky').getByRole('spinbutton').fill('100');
    await expect.poll(async () => (await pose(page))['pinky2.R']?.z).toBe(100);

    // Dhyana: both hands palm up, right over left, in front of the body.
    await page.getByTestId('hands-section-mudra').click();
    await page.getByTestId('library-mudra-dhyana').click();
    const [l, r, spine] = await page.evaluate(() => ['hand.L', 'hand.R', 'spine1'].map((j) => window.__akritiE2E!.jointWorld(j)!));
    expect(l[2]).toBeGreaterThan(spine[2] + 0.08);
    expect(r[2]).toBeGreaterThan(spine[2] + 0.08);
    expect(errors).toEqual([]);
  });
});

test.describe('Phase 6.2 — simpler workspace (mobile)', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch flow');

  test('settings sheet and hastas by touch', async ({ page }) => {
    const errors = await openApp(page);
    await page.getByTestId('settings-toggle').tap();
    await expect(page.getByTestId('settings-dialog')).toBeVisible();
    await expect(page.getByTestId('projects-dialog')).toBeVisible();
    await page.getByTestId('settings-tab-view').tap();
    await expect(page.getByTestId('limits-toggle')).toBeVisible();
    await page.getByTestId('settings-close').tap();
    await page.getByTestId('library-toggle').tap();
    await page.getByTestId('library-tab-mudras').tap();
    await page.getByTestId('hands-section-hasta').tap();
    await page.getByTestId('library-mudra-suchi').tap();
    await expect.poll(async () => (await pose(page))['middle2.R']?.z ?? (await pose(page))['middle2.L']?.z ?? 0).toBeGreaterThan(60);
    await page.getByTestId('mode-toggle').tap();
    await expect(page.getByTestId('mode-toggle')).toHaveAttribute('data-mode', 'edit');
    expect(errors).toEqual([]);
  });
});
