import { expect, test, type Page } from '@playwright/test';
import { bodySection } from './helpers';
import { ICONIC_SKINS } from '../src/data/defaults/skinTones';

/**
 * Roadmap 2, Phase 9 (look development): a bronze or stone finish for the
 * whole composition, saved with the project; the Pandal light; iconographic
 * skin colours; face expressions.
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
const face = (page: Page) => page.evaluate(() => window.__akritiE2E!.face());
const waitSaved = (page: Page) => expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 5000 });

async function openScene(page: Page) {
  if (!(await page.getByTestId('pose-library').isVisible())) await page.getByTestId('library-toggle').click();
  await page.getByTestId('library-tab-scene').click();
}

test.describe('Phase 9 — look development', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop flow');

  test('the whole figure takes a bronze or stone finish, extra arms too; saved; and back as it was', async ({ page }) => {
    const errors = await open(page);
    // An extra pair of arms first: they must take the finish as well.
    await bodySection(page, 'arms');
    await page.getByTestId('add-arm-pair').click();
    await expect.poll(async () => (await skin(page))?.armsMatch).toBe(true);

    await openScene(page);
    await page.getByTestId('finish-bronze').click();
    await expect.poll(async () => (await skin(page))?.material).toBe('akriti-finish-bronze');
    await expect.poll(async () => (await skin(page))?.armsMatch).toBe(true);
    await page.getByTestId('finish-stone').click();
    await expect.poll(async () => (await skin(page))?.material).toBe('akriti-finish-stone');

    await waitSaved(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(async () => (await skin(page))?.material).toBe('akriti-finish-stone');
    await openScene(page);
    await expect(page.getByTestId('finish-stone')).toHaveAttribute('aria-checked', 'true');

    await page.getByTestId('finish-natural').click();
    await expect.poll(async () => (await skin(page))?.material).toBe('akriti-clay-skin-tinted');
    await expect.poll(async () => (await skin(page))?.armsMatch).toBe(true);
    expect(errors).toEqual([]);
  });

  test('the Pandal light, and iconographic skin colours', async ({ page }) => {
    const errors = await open(page);
    await openScene(page);
    await page.getByTestId('lighting-pandal').click();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-lighting', 'pandal');

    await bodySection(page, 'skin');
    await page.getByTestId('skin-mode-custom').click();
    const shyama = ICONIC_SKINS.find((s) => s.id === 'shyama')!;
    await page.getByTestId('skin-iconic-shyama').click();
    await expect.poll(async () => (await skin(page))?.hex).toBe(shyama.hex);
    await expect(page.getByTestId('skin-iconic-shyama')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('skin-hex')).toHaveValue(shyama.hex);
    expect(errors).toEqual([]);
  });

  test('a face expression, its strength, on the body and brows; saved; undoable', async ({ page }) => {
    const errors = await open(page);
    await bodySection(page, 'face');
    await expect(page.getByTestId('face-neutral')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('face-amount')).toHaveCount(0);
    await expect.poll(async () => (await face(page))?.body).toEqual({ serene: 0, smile: 0, fierce: 0 });

    // A new expression starts at 50%, the usual look (100% is the extreme).
    await page.getByTestId('face-serene').click();
    await expect.poll(async () => (await face(page))?.body).toEqual({ serene: 0.5, smile: 0, fierce: 0 });
    await expect.poll(async () => (await face(page))?.brows.serene).toBe(0.5);
    await expect(page.getByTestId('face-amount').locator('input[type="number"]')).toHaveValue('50');
    await expect(page.getByTestId('face-note')).toContainText('half closed');

    await page.getByTestId('face-fierce').click();
    await expect.poll(async () => (await face(page))?.body).toEqual({ serene: 0, smile: 0, fierce: 0.5 });
    const slider = page.getByTestId('face-amount').locator('input[type="range"]');
    await slider.fill('40');
    await expect.poll(async () => (await face(page))?.body.fierce).toBeCloseTo(0.4, 2);

    await waitSaved(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(async () => (await face(page))?.body.fierce).toBeCloseTo(0.4, 2);
    await bodySection(page, 'face');
    await expect(page.getByTestId('face-fierce')).toHaveAttribute('aria-pressed', 'true');

    await page.getByTestId('face-neutral').click();
    await expect.poll(async () => (await face(page))?.body).toEqual({ serene: 0, smile: 0, fierce: 0 });
    await page.getByTestId('undo').click();
    await expect.poll(async () => (await face(page))?.body.fierce).toBeCloseTo(0.4, 2);
    expect(errors).toEqual([]);
  });
});
