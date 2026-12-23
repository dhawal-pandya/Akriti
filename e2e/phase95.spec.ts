import { expect, test, type Page } from '@playwright/test';
import { bodySection } from './helpers';

/**
 * Roadmap 2, Phase 9.5: face and body colours (eyes, lips, eyelids, palms
 * and fingertips, soles), and the iconographic skins that bring their own.
 */

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}

const colours = (page: Page) => page.evaluate(() => window.__akritiE2E!.bodyColours());
const waitSaved = (page: Page) => expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 5000 });
/** Within one step per channel of a colour (the shader keeps it in linear light). */
const near = (a: string | null | undefined, b: string) => !!a && [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 1);

test.describe('Phase 9.5 — face and body colours', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop flow');

  test('lips, eyes and the rest from Body → Face, on the body and extra arms; saved; undoable', async ({ page }) => {
    const errors = await open(page);
    await bodySection(page, 'arms');
    await page.getByTestId('add-arm-pair').click();
    await expect.poll(async () => (await colours(page))?.regions).toBe(true);

    await bodySection(page, 'face');
    await expect(page.getByTestId('colour-lips-value')).toHaveText('As modelled');
    await page.getByTestId('colour-lips-pink').click();
    await expect.poll(async () => near((await colours(page))?.parts.lips, '#c4707c')).toBe(true);
    await expect(page.getByTestId('colour-lips-value')).toHaveText('Pink');
    await page.getByTestId('colour-eyes-blue').click();
    await expect.poll(async () => (await colours(page))?.eyes).toMatch(/-akriti-iris$/);
    await page.getByTestId('colour-feet-alta-red').click();
    await expect.poll(async () => near((await colours(page))?.parts.feet, '#b3242c')).toBe(true);

    await waitSaved(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(async () => near((await colours(page))?.parts.lips, '#c4707c')).toBe(true);
    await expect.poll(async () => (await colours(page))?.eyes).toMatch(/-akriti-iris$/);

    await bodySection(page, 'face');
    await page.getByTestId('colour-lips-none').click();
    await expect.poll(async () => (await colours(page))?.parts.lips).toBeNull();
    await page.getByTestId('undo').click();
    await expect.poll(async () => near((await colours(page))?.parts.lips, '#c4707c')).toBe(true);
    await page.getByTestId('colours-reset').click();
    await expect.poll(async () => (await colours(page))?.eyes).not.toMatch(/-akriti-iris$/);
    expect(errors).toEqual([]);
  });

  test('Shyama brings pink eyelids, lips, palms and soles, in one undo step', async ({ page }) => {
    const errors = await open(page);
    await bodySection(page, 'skin');
    await page.getByTestId('skin-mode-custom').click();
    await page.getByTestId('skin-iconic-shyama').click();
    await expect.poll(async () => {
      const p = (await colours(page))?.parts;
      return !!p && ['lips', 'lids', 'hands', 'feet'].every((k) => p[k]);
    }).toBe(true);
    await bodySection(page, 'face');
    await expect(page.getByTestId('colour-lids-value')).toHaveText('Pink');
    // One step: undo takes back the skin and its colours together.
    await page.getByTestId('undo').click();
    await expect.poll(async () => (await colours(page))?.parts.lips ?? null).toBeNull();
    await bodySection(page, 'skin');
    await expect(page.getByTestId('skin-iconic-shyama')).toHaveAttribute('aria-pressed', 'false');
    expect(errors).toEqual([]);
  });
});
