import { expect, test, type Page } from '@playwright/test';
import { chooseBodyModel, CORNER_RING } from './helpers';
import { hexToRgb, naturalSkinHex, NEUTRAL_CLAY_HEX } from '../src/data/defaults/skinTones';

/**
 * Phase 5.3: skin colour. Natural tones (ebony → pale) and any RGB colour,
 * in clay and textured modes, matching on extra arms, undoable and saved.
 */

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}

const skin = (page: Page) => page.evaluate(() => window.__akritiE2E!.skin());
const near = (a: string, b: string) => {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return Math.max(...x.map((v, i) => Math.abs(v - y[i]!))) <= 1;
};
const expectSkin = async (page: Page, hex: string) => expect.poll(async () => near((await skin(page))?.hex ?? '#000000', hex)).toBe(true);
const waitSaved = (page: Page) => expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 5000 });

/** Skin colour lives in the toolbar's material menu, next to Clay / Textured. */
async function openFigureInspector(page: Page, tap = false) {
  if (!(await page.getByTestId('material-panel').isVisible())) await (tap ? page.getByTestId('material-menu').tap() : page.getByTestId('material-menu').click());
  await expect(page.getByTestId('skin-control')).toBeVisible();
}

test.describe('Phase 5.3 — skin colour', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop flow');

  test('natural and custom colours, in clay and textured, on extra arms, undoable and saved', async ({ page }) => {
    const errors = await open(page);
    await expectSkin(page, NEUTRAL_CLAY_HEX);
    await openFigureInspector(page);
    await expect(page.getByTestId('skin-reset')).toBeDisabled();

    // Natural: deep ebony end of the scale.
    await page.getByTestId('skin-tone').fill('100');
    await expectSkin(page, naturalSkinHex(0.1));
    await expect(page.getByTestId('skin-tone-name')).toHaveText('Espresso');

    // Extra arms show the same skin.
    if (!(await page.getByTestId('pose-library').isVisible())) await page.getByTestId('library-toggle').click();
    await page.getByTestId('library-tab-arms').click();
    await page.getByTestId('add-arm-pair').click();
    await expect.poll(async () => (await skin(page))?.armsMatch).toBe(true);
    await openFigureInspector(page);

    // Custom keeps the look, then takes any colour.
    await page.getByTestId('skin-mode-custom').click();
    await expectSkin(page, naturalSkinHex(0.1));
    await page.getByTestId('skin-hex').fill('#1f3c88');
    await expectSkin(page, '#1f3c88');
    await page.waitForTimeout(600); // edits closer together than this are one undo step
    await page.getByTestId('skin-g').fill('100');
    await expectSkin(page, '#1f6488');
    expect((await skin(page))?.armsMatch).toBe(true);

    // Textured mode: the body's own material, retinted.
    await page.getByTestId('material-textured').click();
    await expect.poll(async () => (await skin(page))?.material).toMatch(/-akriti-skin$/);
    await expectSkin(page, '#1f6488');
    await page.getByTestId('material-clay').click();

    // Undo walks back through the changes; Neutral resets.
    await page.keyboard.press('Escape');
    await page.getByTestId('undo').click();
    await openFigureInspector(page);
    await expectSkin(page, '#1f3c88');
    await page.getByTestId('skin-reset').click();
    await expectSkin(page, NEUTRAL_CLAY_HEX);
    await page.getByTestId('undo').click();
    await expectSkin(page, '#1f3c88');

    // Saved with the project.
    await waitSaved(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expectSkin(page, '#1f3c88');
    expect(errors).toEqual([]);
  });
});

test.describe('Phase 5.3 — skin colour on touch', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch flow');

  test('pick a natural tone and a custom colour with taps', async ({ page }) => {
    const errors = await open(page);
    await openFigureInspector(page, true);
    await page.getByTestId('skin-tone').fill('900');
    await expectSkin(page, naturalSkinHex(0.9));
    await page.getByTestId('skin-mode-custom').tap();
    await page.getByTestId('skin-hex').fill('2b4c9a');
    await expectSkin(page, '#2b4c9a');
    expect(errors).toEqual([]);
  });
});

test.describe('Phase 5.3 — body parts stay out of the body', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop flow');

  const pose = async (page: Page) => JSON.parse((await page.getByTestId('viewport').getAttribute('data-pose')) ?? '{}');
  const field = (page: Page, axis: string) => page.getByTestId(`axis-${axis}`).getByRole('spinbutton');

  test('an elbow cannot fold the forearm into the chest unless limits are off', async ({ page }) => {
    const errors = await open(page);
    await page.getByTestId('inspector-toggle').click();
    await page.getByTestId('joint-upperArm.L').click();
    await field(page, 'y').fill('90');
    await field(page, 'z').fill('-10');
    await page.getByTestId('joint-forearm.L').click();
    await field(page, 'y').fill('150');
    const stopped = (await pose(page))['forearm.L'].y as number;
    expect(stopped).toBeGreaterThan(60);
    expect(stopped).toBeLessThan(140);
    // Moving back out is always allowed.
    await field(page, 'y').fill('30');
    await expect.poll(async () => (await pose(page))['forearm.L'].y).toBe(30);
    await page.getByTestId('limits-toggle').uncheck();
    await field(page, 'y').fill('150');
    await expect.poll(async () => (await pose(page))['forearm.L'].y).toBe(150);
    expect(errors).toEqual([]);
  });

  test('zooming in never puts the camera inside the body', async ({ page }) => {
    await open(page);
    const v = (await page.getByTestId('viewport').boundingBox())!;
    const belly = await page.evaluate(() => window.__akritiE2E!.projectJoint('spine1')!);
    await page.mouse.move(belly.x, belly.y);
    for (let i = 0; i < 50; i++) await page.mouse.wheel(0, -400);
    await page.waitForTimeout(1200);
    const cam = JSON.parse((await page.getByTestId('viewport').getAttribute('data-camera'))!) as { position: number[] };
    const spine = await page.evaluate(() => window.__akritiE2E!.jointWorld('spine1')!);
    expect(Math.hypot(...cam.position.map((p, i) => p - spine[i]!))).toBeGreaterThan(0.18);
    expect(v.width).toBeGreaterThan(0);
  });
});

test.describe('Phase 5.3 — corner joint handle on touch', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch flow');

  test('one-finger drag in the corner panel turns the selected joint', async ({ page, context }) => {
    await open(page);
    await page.getByTestId('inspector-toggle').tap();
    await page.getByTestId('joint-forearm.R').tap();
    await page.getByTestId('mode-edit').tap();
    await expect(page.getByTestId('corner-gizmo')).toContainText('Right elbow');
    await expect(page.getByTestId('corner-gizmo')).toHaveAttribute('data-ready', 'true');
    const box = (await page.getByTestId('corner-gizmo').boundingBox())!;
    const cdp = await context.newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: { x: number; y: number }[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ x: Math.round(p.x), y: Math.round(p.y), id })) });
    const cx = box.x + box.width / 2;
    const top = box.y + box.height / 2 - box.height * CORNER_RING;
    const cam = await page.getByTestId('viewport').getAttribute('data-camera');
    await touch('touchStart', [{ x: cx, y: top }]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [{ x: cx + i * 6, y: top + i * 3 }]);
    await touch('touchEnd', []);
    await expect.poll(async () => JSON.parse((await page.getByTestId('viewport').getAttribute('data-pose')) ?? '{}')['forearm.R']).toBeTruthy();
    expect(await page.getByTestId('viewport').getAttribute('data-camera')).toBe(cam);
  });
});

test.describe('Phase 5.3 — fitting in the browser', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop flow');

  test('the in-browser fitter (Web Worker) reproduces the stored fits on both bodies', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await open(page);
    for (const body of ['ubc-male', 'ubc-female']) {
      if (body !== 'ubc-male') {
        await chooseBodyModel(page, body);
        await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
      }
      await page.waitForFunction(() => !!window.__akritiE2E?.fitInBrowser);
      const pose = await page.getByTestId('viewport').getAttribute('data-pose');
      const r = await page.evaluate(() => window.__akritiE2E!.fitInBrowser());
      expect(r.skull, `${body} skull`).toBeLessThan(0.001);
      expect(r.garlands, `${body} garlands`).toBeLessThan(0.003);
      expect(r.hair, `${body} hair`).toBeLessThan(0.003);
      expect(r.palm, `${body} palm`).toBeLessThan(0.003);
      expect(r.tip, `${body} tip`).toBeLessThan(0.003);
      expect(r.grip, `${body} grip`).toBeLessThan(0.003);
      // Reading the mesh leaves the figure as it was.
      expect(await page.getByTestId('viewport').getAttribute('data-pose')).toBe(pose);
      console.log(body, r.ms, 'ms', JSON.stringify(r.timings));
    }
    expect(errors).toEqual([]);
  });
});

test.describe('Phase 5.3 — contact solving speed', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop flow');

  test('switching body with a kneeling pose re-solves the knees quickly, in one undo step', async ({ page }) => {
    await open(page);
    await page.getByTestId('library-toggle').click();
    await page.getByTestId('pose-category-everyday').click();
    await page.getByTestId('preset-everyday.kneeling').click();
    await chooseBodyModel(page, 'ubc-female');
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(() => page.evaluate(() => window.__akritiE2E?.lastSolveMs() ?? 0)).toBeGreaterThan(0);
    // Desktop budget (the phone budget, 100 ms, is checked under 4× CPU throttle in the phase report).
    expect(await page.evaluate(() => window.__akritiE2E!.lastSolveMs())).toBeLessThan(100);
    await page.getByTestId('undo').click();
    await expect(page.getByTestId('body-model-select')).toHaveValue('ubc-male');
  });
});
