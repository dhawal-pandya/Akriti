import { expect, test, type Page } from '@playwright/test';
import { chooseBodyModel, openSettings, readJson, setMode } from './helpers';

/**
 * Phase 6 acceptance: a composition of up to three figures (one on a phone), each
 * posed on its own; whole-figure placement (alone or together); the scene outline;
 * lighting, background and floor; perspective and orthographic views; measurement
 * and angle guides; everything saved and restored.
 */
const figures = (page: Page) => readJson<string[]>(page, 'data-figures');
const active = (page: Page) => page.getByTestId('viewport').getAttribute('data-active-figure');
const pose = (page: Page) => readJson<Record<string, { x: number; y: number; z: number }>>(page, 'data-pose');
const placement = (page: Page) => readJson<{ position: number[]; rotation: number[]; scale?: number }>(page, 'data-figure-transform');
const camera = (page: Page) => readJson<{ position: number[]; target: number[]; projection?: string; zoom?: number }>(page, 'data-camera');

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}
const waitSaved = (page: Page) => expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 5000 });

async function openTab(page: Page, tab: 'poses' | 'scene' | 'body' | 'arms', tap = false) {
  if (!(await page.getByTestId('pose-library').isVisible())) await (tap ? page.getByTestId('library-toggle').tap() : page.getByTestId('library-toggle').click());
  await (tap ? page.getByTestId(`library-tab-${tab === 'arms' ? 'body' : tab}`).tap() : page.getByTestId(`library-tab-${tab === 'arms' ? 'body' : tab}`).click());
  if (tab === 'arms') await (tap ? page.getByTestId('body-section-arms').tap() : page.getByTestId('body-section-arms').click());
}
const fill = async (page: Page, id: string, value: number) => {
  const input = page.getByTestId(id).getByRole('spinbutton');
  await input.fill(String(value));
  await input.press('Enter');
};
async function applyPreset(page: Page, category: string, id: string) {
  await openTab(page, 'poses');
  await page.getByTestId(`pose-category-${category}`).click();
  await page.getByTestId(`preset-${category}.${id}`).click();
}
async function frameAll(page: Page) {
  await page.getByTestId('views-toggle').click();
  await page.getByTestId('view-default').click();
  await page.waitForTimeout(600);
}

test.describe('Phase 6 — multi-figure composition (desktop)', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop flow');

  test('happy path: three figures posed independently, arranged, viewed from several sides, and restored after a reload', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await open(page);
    const [first] = await figures(page);

    // Figure 1: a standing pose.
    await applyPreset(page, 'basic', 'relaxed-standing');
    const pose1 = await pose(page);

    // Figure 2: the feminine body in a yoga pose, made larger.
    await openTab(page, 'scene');
    await page.getByTestId('add-figure').click();
    await expect.poll(async () => (await figures(page)).length).toBe(2);
    const second = (await figures(page))[1]!;
    expect(await active(page)).toBe(second);
    await chooseBodyModel(page, 'ubc-female');
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await applyPreset(page, 'yoga', 'tree');
    const pose2 = await pose(page);
    // Adding a figure keeps the mode; its size is in the Edit-mode inspector.
    await setMode(page, 'edit');
    await fill(page, 'figure-scale', 1.3);
    await expect.poll(async () => (await placement(page)).scale).toBe(1.3);

    // Figure 3: a duplicate of figure 2, turned to face it, then re-posed.
    await openTab(page, 'scene');
    await page.getByTestId('figure-duplicate-1').click();
    await expect.poll(async () => (await figures(page)).length).toBe(3);
    const third = (await figures(page))[2]!;
    expect(pose2).toEqual(await pose(page));
    await fill(page, 'figure-rotation-y', -90);
    await applyPreset(page, 'martial', 'guard');
    const pose3 = await pose(page);
    expect(pose3).not.toEqual(pose2);

    // Room for two more on a laptop (five since the post-roadmap review; the limit itself: e2e/review.spec.ts).
    await openTab(page, 'scene');
    await expect(page.getByTestId('add-figure')).toBeEnabled();

    // Tapping figure 1 in the scene makes it the one being edited; its pose is untouched.
    await frameAll(page);
    const p = await page.evaluate(() => window.__akritiE2E!.projectJoint('spine2'));
    expect(p).not.toBeNull();
    const firstAt = await page.evaluate(() => window.__akritiE2E!.projectWorld([0, 1.2, 0]));
    await page.mouse.click(firstAt!.x, firstAt!.y);
    await expect.poll(() => active(page)).toBe(first);
    expect(await pose(page)).toEqual(pose1);

    // Several views: switching views never changes any pose.
    for (const v of ['front', 'left', 'top', 'front-right']) {
      await page.getByTestId('views-toggle').click();
      await page.getByTestId(`view-${v}`).click();
      await page.waitForTimeout(350);
    }
    expect(await pose(page)).toEqual(pose1);

    // Saved and restored after a reload: every figure keeps its pose, body and placement.
    await waitSaved(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    expect(await figures(page)).toEqual([first, second, third]);
    expect(await pose(page)).toEqual(pose1);
    await openTab(page, 'scene');
    await page.getByTestId('figure-select-1').click();
    await expect.poll(() => active(page)).toBe(second);
    expect(await pose(page)).toEqual(pose2);
    expect((await placement(page)).scale).toBe(1.3);
    await page.getByTestId('figure-select-2').click();
    expect(await pose(page)).toEqual(pose3);
    expect((await placement(page)).rotation[1]).toBe(-90);
    expect(errors).toEqual([]);
  });

  test('figures selected together move as one; undo covers the figures; the outline renames and removes', async ({ page }) => {
    const errors = await open(page);
    await openTab(page, 'scene');
    await page.getByTestId('add-figure').click();
    await expect.poll(async () => (await figures(page)).length).toBe(2);
    const [a, b] = await figures(page);

    // Select both and move them back half a metre together.
    await page.getByTestId('select-all-figures').click();
    await expect(page.getByTestId('figure-inspector-title')).toHaveText('2 figures');
    await fill(page, 'figure-position-z', -0.5);
    await expect.poll(async () => (await placement(page)).position[2]).toBe(-0.5);
    await page.getByTestId('figure-select-0').click();
    await expect.poll(() => active(page)).toBe(a);
    expect((await placement(page)).position[2]).toBe(-0.5);

    // Rename through the outline.
    await page.getByTestId('figure-rename-1').click();
    await page.getByTestId('figure-name-input-1').fill('Mahishasura');
    await page.getByTestId('figure-name-input-1').press('Enter');
    await expect(page.getByTestId('figure-row-1')).toContainText('Mahishasura');

    // Remove the second figure, then undo brings it back with its name.
    await page.getByTestId('figure-remove-1').click();
    await expect.poll(async () => (await figures(page)).length).toBe(1);
    await page.getByTestId('undo').click();
    await expect.poll(async () => figures(page)).toEqual([a, b]);
    await expect(page.getByTestId('figure-row-1')).toContainText('Mahishasura');
    expect(errors).toEqual([]);
  });

  test('scene look, projection and guides: saved with the project, guides measure what is shown', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await open(page);
    await openTab(page, 'scene');
    await page.getByTestId('lighting-rim').click();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-lighting', 'rim');
    await page.getByTestId('background-23324a').click();
    await page.getByTestId('floor-solid').click();

    // Orthographic view: the camera swaps and its zoom is kept with the project.
    await page.getByTestId('views-toggle').click();
    await page.getByTestId('projection-orthographic').click();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-projection', 'orthographic');
    await expect.poll(async () => (await page.evaluate(() => window.__akritiE2E!.cameraInfo())).orthographic).toBe(true);
    await expect.poll(async () => (await camera(page)).projection).toBe('orthographic');

    // Heights beside the figure: about the body's height (feet to head, at rest).
    await page.getByTestId('guide-heights').check();
    const label = page.locator('[data-testid^="guide-height-"]');
    await expect(label).toHaveCount(1);
    await expect.poll(async () => Number(await label.getAttribute('data-height'))).toBeGreaterThan(1.6);
    expect(Number(await label.getAttribute('data-height'))).toBeLessThan(2.0);

    // Angle at a selected elbow: straight at rest (about 180°), then bent.
    await page.getByTestId('guide-angles').check();
    await setMode(page, 'edit');
    // The camera may still be settling under load: project and click again until the forearm is picked.
    await expect(async () => {
      const elbow = await page.evaluate(() => window.__akritiE2E!.projectBetween('forearm.L', 'hand.L', 0.35));
      await page.mouse.click(elbow!.x, elbow!.y);
      await expect(page.getByTestId('viewport')).toHaveAttribute('data-selection', 'forearm.L', { timeout: 1500 });
    }).toPass({ timeout: 15_000 });
    await expect.poll(async () => Number(await page.getByTestId('guide-angle').getAttribute('data-angle'))).toBeGreaterThan(160);

    // The tape: two floor points 0.5 m apart, in front of the figure, seen from above
    // (nothing selected and Camera mode, so the whole viewport is free).
    await page.keyboard.press('Escape');
    await setMode(page, 'camera');
    await page.getByTestId('guide-measure').check();
    await page.getByTestId('views-toggle').click();
    await page.getByTestId('view-top').click();
    await page.waitForTimeout(600);
    for (const x of [-0.5, 0]) {
      const at = await page.evaluate((px) => window.__akritiE2E!.projectWorld([px, 0, 0.45]), x);
      expect(await page.evaluate(({ x: cx, y: cy }) => document.elementFromPoint(cx, cy)?.tagName, at!)).toBe('CANVAS');
      await page.mouse.click(at!.x, at!.y);
    }
    await expect(page.getByTestId('measure-banner')).toContainText('Distance');
    const d = Number(await page.getByTestId('guide-distance').getAttribute('data-distance'));
    expect(d).toBeGreaterThan(0.48);
    expect(d).toBeLessThan(0.52);
    await page.getByTestId('measure-done').click();
    await expect(page.getByTestId('measure-banner')).toHaveCount(0);

    // Saved with the project.
    await waitSaved(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-lighting', 'rim');
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-projection', 'orthographic');
    await expect.poll(async () => (await page.evaluate(() => window.__akritiE2E!.cameraInfo())).orthographic).toBe(true);
    await openTab(page, 'scene');
    await expect(page.getByTestId('background-23324a')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('floor-solid')).toHaveAttribute('aria-checked', 'true');

    // Back to perspective.
    await page.getByTestId('views-toggle').click();
    await page.getByTestId('projection-perspective').click();
    await expect.poll(async () => (await page.evaluate(() => window.__akritiE2E!.cameraInfo())).orthographic).toBe(false);
    expect(errors).toEqual([]);
  });
});

test.describe('Phase 6 — one figure on a phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'phone flow');

  test('adding figures is disabled; a three-figure project from a laptop opens with every figure', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await open(page);
    await openTab(page, 'scene', true);
    await expect(page.getByTestId('add-figure')).toBeDisabled();
    await expect(page.getByTestId('figure-limit-note')).toBeVisible();

    // A laptop project with three figures, imported as a file.
    expect((await figures(page)).length).toBe(1);
    await openSettings(page, 'project');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByTestId('import-project').tap()]);
    await chooser.setFiles({ name: 'battle.akriti.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(threeFigureProject())) });
    await expect.poll(async () => (await figures(page)).length).toBe(3);
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    // Every figure is kept: switching to another figure works; still no adding.
    await openTab(page, 'scene', true);
    await page.getByTestId('figure-select-2').tap();
    await expect.poll(() => active(page)).toBe('fig-c');
    expect(await pose(page)).toEqual({ 'forearm.L': { x: 0, y: 30, z: 0 } });
    // (Selecting a figure opens the inspector, which takes the place of the library on a phone.)
    await openTab(page, 'scene', true);
    await expect(page.getByTestId('add-figure')).toBeDisabled();
    expect(errors).toEqual([]);
  });
});

function threeFigureProject() {
  const t = '2026-01-01T00:00:00.000Z';
  const figure = (id: string, name: string, x: number) => ({
    id,
    name,
    bodyModelId: 'ubc-male',
    skin: null,
    shape: null,
    transform: { position: [x, 0, 0], rotation: [0, 0, 0] },
    pose: { joints: { 'forearm.L': { x: 0, y: 30, z: 0 } }, hips: [0, 0, 0] },
    limbs: [],
    attachments: [],
  });
  return {
    format: 'akriti.project',
    version: 7,
    id: 'battle-1',
    name: 'Battle',
    createdAt: t,
    updatedAt: t,
    figures: [figure('fig-a', 'One', -1.1), figure('fig-b', 'Two', 0), figure('fig-c', 'Three', 1.1)],
    scene: { showGrid: true, materialMode: 'clay', objects: [], wind: { direction: 90, strength: 0 }, lighting: { preset: 'studio', intensity: 1 }, background: null, floor: 'shadow' },
    camera: { position: [0, 1.4, 6], target: [0, 0.95, 0] },
  };
}
