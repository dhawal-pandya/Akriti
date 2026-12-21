import { expect, test, type Page } from '@playwright/test';
import { readJson } from './helpers';

/**
 * Phase 2 acceptance tests: pose library, undo/redo, persistence and
 * portable JSON — on the real app, real IndexedDB, real file downloads.
 * Each Playwright test gets a fresh browser context (empty storage).
 */

type Pose = Record<string, { x: number; y: number; z: number }>;

async function open(page: Page, path = './?e2e') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(path);
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}

const pose = (page: Page) => readJson<Pose>(page, 'data-pose');
const hips = (page: Page) => readJson<[number, number, number]>(page, 'data-hips');
const tapOrClick = (page: Page, testId: string, isMobile: boolean) =>
  isMobile ? page.getByTestId(testId).tap() : page.getByTestId(testId).click();

async function applyPreset(page: Page, category: string, id: string, isMobile = false) {
  if (!(await page.getByTestId('pose-library').isVisible())) await tapOrClick(page, 'library-toggle', isMobile);
  await tapOrClick(page, `pose-category-${category}`, isMobile);
  await tapOrClick(page, `preset-${id}`, isMobile);
}

async function waitSaved(page: Page) {
  await expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 5000 });
}

test.describe('Phase 2 — pose library & persistence (desktop)', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop flow');

  test('happy path: load a standing preset, modify the arm, save, refresh and recover the exact pose', async ({ page }) => {
    const errors = await open(page);
    await expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'new');

    await applyPreset(page, 'basic', 'basic.neutral-standing');
    const preset = await pose(page);
    expect(preset['upperArm.L']).toEqual({ x: -1, y: 1, z: -87 });

    // Modify the arm (the preset is ordinary editable data).
    await page.getByTestId('inspector-toggle').click();
    await page.getByTestId('joint-upperArm.L').click();
    await page.getByTestId('axis-z').getByRole('spinbutton').fill('35');
    await page.getByTestId('joint-forearm.L').click();
    await page.getByTestId('axis-y').getByRole('spinbutton').fill('110');
    await expect.poll(async () => (await pose(page))['forearm.L']?.y).toBe(110);

    // Name it, then let autosave finish.
    await page.getByTestId('project-menu').click();
    await page.getByTestId('project-name-input').fill('Raised arm study');
    await page.getByTestId('project-name-input').press('Enter');
    await page.getByRole('button', { name: 'Close projects' }).click();
    await waitSaved(page);
    const saved = await pose(page);
    const savedHips = await hips(page);
    const savedCamera = await readJson(page, 'data-camera');

    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect(page.getByTestId('project-name')).toHaveText('Raised arm study');
    await expect.poll(() => pose(page)).toEqual(saved);
    expect(await hips(page)).toEqual(savedHips);
    expect(saved['upperArm.L']).toEqual({ x: -1, y: 1, z: 35 });
    await expect.poll(() => readJson(page, 'data-camera')).toEqual(savedCamera);
    expect(errors).toEqual([]);
  });

  test('grounded presets rest on the floor (hips measured on the real mesh), and stay editable', async ({ page }) => {
    await open(page);
    await applyPreset(page, 'everyday', 'everyday.kneeling');
    const kneel = await hips(page);
    expect(kneel[1]).toBeLessThan(-0.35);
    // Switching body and re-applying measures the new body (different leg length).
    await page.getByTestId('body-model-select').selectOption('ubc-female');
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await page.getByTestId('preset-everyday.kneeling').click();
    await expect.poll(async () => (await hips(page))[1]).not.toBe(kneel[1]);
    expect((await hips(page))[1]).toBeLessThan(-0.3);

    // Drop to floor after a manual edit re-grounds the pose.
    await page.getByTestId('inspector-toggle').click();
    await page.getByTestId('joint-pelvis').click();
    await page.getByTestId('hips-1').getByRole('spinbutton').fill('0.2');
    await expect.poll(async () => (await hips(page))[1]).toBe(0.2);
    await page.getByTestId('drop-to-floor').click();
    await expect.poll(async () => (await hips(page))[1]).toBeLessThan(-0.3);
  });

  test('undo / redo: buttons and keyboard; a gizmo drag is one step', async ({ page }) => {
    await open(page);
    await expect(page.getByTestId('undo')).toBeDisabled();
    await applyPreset(page, 'athletic', 'athletic.squat');
    await page.getByTestId('mirror-pose').click();
    const mirrored = await pose(page);

    // Gizmo drag on the right upper arm.
    await page.getByTestId('inspector-toggle').click();
    await page.getByTestId('joint-upperArm.R').click();
    await page.getByTestId('mode-edit').click();
    const c = await page.evaluate(() => window.__akritiE2E!.projectJoint('upperArm.R')!);
    await page.mouse.move(c.x + 3, c.y + 3);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) {
      await page.mouse.move(c.x + 3, c.y + 3 + i * 8);
      await page.waitForTimeout(80); // a slow drag: still one undo step
    }
    await page.mouse.up();
    await expect.poll(async () => JSON.stringify((await pose(page))['upperArm.R'])).not.toBe(JSON.stringify(mirrored['upperArm.R']));

    await page.getByTestId('undo').click();
    await expect.poll(() => pose(page)).toEqual(mirrored);
    await page.keyboard.press('ControlOrMeta+z'); // undo mirror
    await expect.poll(async () => (await pose(page))['thigh.L']).toEqual(mirrored['thigh.R']);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect.poll(() => pose(page)).toEqual(mirrored);
    await expect(page.getByTestId('redo')).toBeEnabled();
  });

  test('exported project JSON imports into a fresh browser session and reproduces the composition', async ({ page, browser }, testInfo) => {
    await open(page);
    await applyPreset(page, 'dance', 'dance.tribhanga');
    await page.getByTestId('inspector-toggle').click();
    await page.getByTestId('select-figure').click();
    await page.getByTestId('figure-rotation-y').getByRole('spinbutton').fill('30');
    await page.getByTestId('project-menu').click();
    await page.getByTestId('project-name-input').fill('Tribhanga export');
    await page.getByTestId('project-name-input').press('Enter');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-project').click()]);
    expect(download.suggestedFilename()).toBe('tribhanga-export.akriti.json');
    const file = await download.path();
    const expectedPose = await pose(page);
    const expectedHips = await hips(page);
    const expectedTransform = await readJson(page, 'data-figure-transform');

    // A brand-new browser context: no IndexedDB, no localStorage.
    const fresh = await browser.newContext(testInfo.project.use);
    const page2 = await fresh.newPage();
    await open(page2);
    expect(await pose(page2)).toEqual({});
    await page2.getByTestId('project-menu').click();
    const [chooser] = await Promise.all([page2.waitForEvent('filechooser'), page2.getByTestId('import-project').click()]);
    await chooser.setFiles(file);
    await expect(page2.getByTestId('project-name')).toHaveText('Tribhanga export');
    await expect.poll(() => pose(page2)).toEqual(expectedPose);
    expect(await hips(page2)).toEqual(expectedHips);
    expect(await readJson(page2, 'data-figure-transform')).toEqual(expectedTransform);
    await waitSaved(page2);

    // …and it survives a refresh there too.
    await page2.reload();
    await expect(page2.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(() => pose(page2)).toEqual(expectedPose);
    await fresh.close();
  });

  test('invalid files are rejected safely with a readable message', async ({ page }) => {
    await open(page);
    await applyPreset(page, 'basic', 'basic.a-pose');
    const before = await pose(page);
    await page.getByTestId('project-menu').click();
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByTestId('import-project').click()]);
    await chooser.setFiles({
      name: 'broken.akriti.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ format: 'akriti.project', version: 1, id: 'x', figures: 'nope' })),
    });
    await expect(page.getByTestId('notice')).toHaveAttribute('data-kind', 'error');
    await expect(page.getByTestId('notice')).toContainText('damaged or invalid');
    expect(await pose(page)).toEqual(before);

    await page.getByRole('button', { name: 'Close projects' }).click();
    const [chooser2] = await Promise.all([page.waitForEvent('filechooser'), page.getByTestId('import-pose').click()]);
    await chooser2.setFiles({ name: 'future.pose.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"akriti.pose","version":7}') });
    await expect(page.getByTestId('notice')).toContainText('newer version');
    expect(await pose(page)).toEqual(before);
  });

  test('pose export → import onto another project', async ({ page }) => {
    await open(page);
    await applyPreset(page, 'martial', 'martial.front-kick');
    const kick = await pose(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-pose').click()]);
    const file = await download.path();

    await page.getByTestId('project-menu').click();
    await page.getByTestId('new-project').click();
    await expect.poll(() => pose(page)).toEqual({});
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByTestId('import-pose').click()]);
    await chooser.setFiles(file);
    await expect.poll(() => pose(page)).toEqual(kick);
  });

  test('duplicate a project, edit the original, reopen the copy unchanged', async ({ page }) => {
    await open(page);
    await applyPreset(page, 'yoga', 'yoga.warrior-2');
    await waitSaved(page);
    const warrior = await pose(page);
    await page.getByTestId('project-menu').click();
    await page.getByTestId('duplicate-current').click();
    await expect(page.getByTestId('project-item')).toHaveCount(1);
    await page.getByRole('button', { name: 'Close projects' }).click();

    await page.getByTestId('reset-pose').click();
    await waitSaved(page);

    await page.getByTestId('project-menu').click();
    await page.getByTestId('project-item').getByRole('button').first().click();
    await expect(page.getByTestId('project-name')).toContainText('(copy)');
    await expect.poll(() => pose(page)).toEqual(warrior);
  });
});

test.describe('Phase 2 — mobile', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch flow');

  test('library sheet replaces the inspector sheet; presets, undo and save work by touch', async ({ page }) => {
    const errors = await open(page);
    await page.getByTestId('inspector-toggle').tap();
    await expect(page.getByTestId('inspector')).toBeVisible();
    await page.getByTestId('library-toggle').tap();
    await expect(page.getByTestId('pose-library')).toBeVisible();
    await expect(page.getByTestId('inspector')).toBeHidden();

    // The viewport stays the dominant element with a sheet open.
    const vp = (await page.getByTestId('viewport').boundingBox())!;
    const viewportSize = page.viewportSize()!;
    expect(vp.height).toBeGreaterThan(viewportSize.height * 0.4);

    await applyPreset(page, 'everyday', 'everyday.sitting', true);
    const sitting = await pose(page);
    expect(sitting['thigh.L']).toBeTruthy();
    await page.getByTestId('undo').tap();
    await expect.poll(() => pose(page)).toEqual({});
    await page.getByTestId('redo').tap();
    await expect.poll(() => pose(page)).toEqual(sitting);
    await waitSaved(page);

    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(() => pose(page)).toEqual(sitting);
    expect(errors).toEqual([]);
  });
});
