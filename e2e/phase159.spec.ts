import { expect, test, type Page } from '@playwright/test';
import { libraryTab } from './helpers';

/**
 * Roadmap 2, Phase 15.9: crowds of light copies. Library → Scene → Crowd adds
 * a crowd of the figure in hand; its copies are drawn (baked once the figure
 * holds still); how many, Vary and removal change what is drawn, each undone
 * as a step. A phone draws a third of them.
 */

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready', { timeout: 60_000 });
  return errors;
}

const copies = (page: Page) => page.evaluate(() => window.__akritiE2E!.crowdCopies().copies);

test.describe('Phase 15.9 — crowds', () => {
  test('a crowd of the figure: drawn, fewer, varied, removed, and undone', async ({ page, isMobile }) => {
    const drawn = (n: number) => (isMobile ? Math.ceil(n / 3) : n);
    const errors = await open(page);
    await libraryTab(page, 'scene');
    await page.getByTestId('scene-section-crowd').click();
    await expect(page.getByTestId('crowd-panel')).toBeVisible();
    await page.getByTestId('crowd-add').click();
    await expect(page.getByTestId('crowd-0')).toHaveAttribute('data-count', '24');
    await expect.poll(() => copies(page), { timeout: 20_000 }).toBe(drawn(24));

    // Fewer: typed into the count.
    await page.getByTestId('crowd-0-count').getByRole('spinbutton').fill('10');
    await expect.poll(() => copies(page)).toBe(drawn(10));
    await page.getByTestId('crowd-vary-0').click();
    await expect.poll(() => copies(page)).toBe(drawn(10));

    // Removed, then brought back by undo.
    await page.getByTestId('crowd-remove-0').click();
    await expect(page.getByTestId('crowd-list')).toHaveCount(0);
    await expect.poll(() => copies(page)).toBe(0);
    await page.getByTestId('undo').first().click();
    await expect(page.getByTestId('crowd-0')).toBeVisible();
    await expect.poll(() => copies(page)).toBe(drawn(10));
    expect(errors).toEqual([]);
  });
});
