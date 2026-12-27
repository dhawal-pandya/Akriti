import { expect, test, type Page } from '@playwright/test';
import { closeSettings, libraryTab, openSettings, readJson, settledCamera, startFromRest } from './helpers';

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

/** Roadmap 1's post-roadmap review: the friction a first-time user meets, fixed (docs/PHASES.md). */

const viewport = (page: Page) => page.getByTestId('viewport');
const pose = (page: Page) => readJson<Record<string, { x: number; y: number; z: number }>>(page, 'data-pose');
const figures = (page: Page) => readJson<string[]>(page, 'data-figures');

/** The middle of the left upper arm on screen, and the arm's thickness there (about 6 cm from its bone: more than the skin). */
function armOnScreen(page: Page) {
  return page.evaluate(() => {
    const e = window.__akritiE2E!;
    const mid = e.projectBetween('upperArm.L', 'forearm.L', 0.5)!;
    const a = e.jointWorld('upperArm.L')!;
    const b = e.jointWorld('forearm.L')!;
    const above = e.projectWorld([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.06, (a[2] + b[2]) / 2])!;
    return { x: mid.x, y: mid.y, radius: Math.abs(mid.y - above.y) };
  });
}

test.describe('post-roadmap review (desktop)', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop flow');

  test('#2: a tap just beside a thin part picks it; one well away still deselects', async ({ page }) => {
    const errors = await openApp(page);
    await startFromRest(page);
    // Zoom right out, so the arms are a few pixels thick.
    const box = (await page.getByTestId('viewport-canvas').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < 40; i++) await page.mouse.wheel(0, 400);
    await settledCamera(page);
    const at = await armOnScreen(page);
    const off = Math.ceil(at.radius) + 2;
    expect(off).toBeLessThan(12); // beside the skin, within the mouse's reach of the bone
    await page.mouse.click(at.x, at.y + off);
    await expect(viewport(page)).toHaveAttribute('data-selection', 'upperArm.L');
    await page.mouse.click(at.x, at.y + 80);
    await expect(viewport(page)).toHaveAttribute('data-selection', '');
    expect(errors).toEqual([]);
  });

  test('#8: a scene’s figures join the ones here; Undo in the notice takes them away', async ({ page }) => {
    const errors = await openApp(page);
    const mine = await figures(page);
    expect(mine).toHaveLength(1);
    await libraryTab(page, 'scene');
    await page.getByTestId('scene-section-presets').click();
    await page.getByTestId('scene-mode-add').click();
    await page.getByTestId('scene-gentle.hug').click();
    await expect.poll(async () => (await figures(page)).length).toBe(3);
    expect((await figures(page))[0]).toBe(mine[0]);
    await expect(viewport(page)).toHaveAttribute('data-active-figure', mine[0]!);
    await page.getByTestId('notice-action').click();
    await expect.poll(() => figures(page)).toEqual(mine);
    expect(errors).toEqual([]);
  });

  test('#10: one search across the library applies a result as its own tab would', async ({ page }) => {
    const errors = await openApp(page);
    await libraryTab(page, 'body');
    await page.getByTestId('library-search-toggle').click();
    await page.getByTestId('library-search').fill('abhaya');
    const before = await pose(page);
    await page.getByTestId('search-gesture-abhaya').click();
    await expect.poll(async () => JSON.stringify(await pose(page))).not.toBe(JSON.stringify(before));
    await page.getByTestId('library-search').fill('trishul');
    await page.getByTestId('search-item-trishul').click();
    await expect.poll(async () => (await readJson<{ assetId: string }[]>(page, 'data-attachments')).some((a) => a.assetId === 'trishul')).toBe(true);
    await page.getByTestId('library-search').press('Escape');
    await expect(page.getByTestId('library-tab-body')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('#16: five figures on a laptop; a five-figure battle loads whole', async ({ page }) => {
    const errors = await openApp(page);
    await libraryTab(page, 'scene');
    for (let n = 2; n <= 5; n++) {
      await page.getByTestId('add-figure').click();
      await expect.poll(async () => (await figures(page)).length).toBe(n);
    }
    await expect(page.getByTestId('add-figure')).toBeDisabled();
    await page.getByTestId('scene-section-presets').click();
    await page.getByTestId('scene-battle.melee').click();
    await expect.poll(async () => (await figures(page)).length).toBe(5);
    // All five drawn: five bodies' worth of triangles in the frame.
    await expect.poll(() => page.evaluate(() => window.__akritiE2E!.sceneCost().body?.meshes ?? 0), { timeout: 30_000 }).toBeGreaterThanOrEqual(5);
    expect(errors).toEqual([]);
  });

  test('#13: light drawing draws at one pixel per screen pixel, without shadows', async ({ page }) => {
    const errors = await openApp(page);
    const full = await page.evaluate(() => window.__akritiE2E!.renderSettings());
    expect(full.shadowLights).toBeGreaterThan(0);
    await openSettings(page, 'view');
    await page.getByTestId('light-drawing-toggle').click();
    await closeSettings(page);
    await expect.poll(() => page.evaluate(() => window.__akritiE2E!.renderSettings())).toMatchObject({ pixelRatio: 1, shadowLights: 0 });
    // Saved on the device.
    await page.reload();
    await expect(viewport(page)).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(() => page.evaluate(() => window.__akritiE2E!.renderSettings().shadowLights)).toBe(0);
    expect(errors).toEqual([]);
  });
});

test.describe('post-roadmap review (touch)', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch flow');

  test('#2: on a phone a tap a fingertip away from a thin arm picks it', async ({ page }) => {
    const errors = await openApp(page);
    await startFromRest(page);
    // The view is framed again once the library's sheet closes: measure after.
    await settledCamera(page);
    const at = await armOnScreen(page);
    const off = Math.ceil(at.radius) + 8;
    expect(off).toBeLessThan(24);
    await page.touchscreen.tap(at.x, at.y + off);
    await expect(viewport(page)).toHaveAttribute('data-selection', 'upperArm.L');
    expect(errors).toEqual([]);
  });
});
