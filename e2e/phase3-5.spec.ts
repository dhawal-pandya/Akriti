import { expect, test, type Page } from '@playwright/test';
import { readJson, chooseBodyModel } from './helpers';

/**
 * Phase 3.5 acceptance: presets apply the values solved for the current body
 * (contacts depend on proportions), measured on the real rendered skeleton.
 */
type Pose = Record<string, { x: number; y: number; z: number }>;
const pose = (page: Page) => readJson<Pose>(page, 'data-pose');

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}

const wristGap = (page: Page) =>
  page.evaluate(() => {
    const a = window.__akritiE2E!.jointWorld('hand.L')!;
    const b = window.__akritiE2E!.jointWorld('hand.R')!;
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  });

test.describe('Phase 3.5 — per-body presets', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop flow');

  test('prayer uses each body’s own values and brings the hands together on both', async ({ page }) => {
    const errors = await open(page);
    await page.getByTestId('library-toggle').click();
    await page.getByTestId('pose-category-yoga').click();
    await page.getByTestId('preset-yoga.prayer').click();
    const masculine = await pose(page);
    expect(await wristGap(page)).toBeLessThan(0.12);

    await chooseBodyModel(page, 'ubc-female');
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await page.getByTestId('library-tab-poses').click();
    await page.getByTestId('pose-category-yoga').click();
    await page.getByTestId('preset-yoga.prayer').click();
    await expect.poll(async () => (await pose(page))['upperArm.L']).not.toEqual(masculine['upperArm.L']);
    await expect.poll(() => wristGap(page)).toBeLessThan(0.12);
    expect(errors).toEqual([]);
  });
});
