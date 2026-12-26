import { expect, test, type Page } from '@playwright/test';

/**
 * Phase 8 (Roadmap 2): the Gallery. Finished pieces at their own addresses,
 * shown as images, walked round in 3D on request, opened in the studio as
 * editable copies. Runs against the production build under /akriti/, so the
 * per-piece pages are the real generated files.
 */

const PIECES = ['rama-ravana', 'durga-mahishasuramardini', 'nataraja-with-shivakami', 'nataraja'];

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

test('the gallery lists every piece without loading the 3D engine', async ({ page }) => {
  const errors = collectErrors(page);
  const scripts: string[] = [];
  page.on('request', (r) => {
    if (r.resourceType() === 'script') scripts.push(r.url());
  });
  await page.goto('./gallery/');
  const cards = page.getByTestId('gallery-pieces').locator('a');
  await expect(cards).toHaveCount(PIECES.length);
  for (const id of PIECES) {
    const card = page.getByTestId(`gallery-piece-${id}`);
    await expect(card).toHaveAttribute('href', `/akriti/gallery/${id}/`);
    // The card's image is published and loads.
    await expect.poll(() => card.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  }
  // Images and text only: three.js waits for "View in 3D".
  expect(scripts.some((u) => /\/three-[^/]*\.js/.test(u))).toBe(false);
  expect(errors).toEqual([]);
});

test('a piece has its own address with its own preview, and walks round in 3D on request', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('./gallery/durga-mahishasuramardini/');
  await expect(page).toHaveTitle('Durga, slayer of Mahisha · Akriti');
  // The page itself carries the link preview, before any script runs.
  const html = await (await page.request.get('./gallery/durga-mahishasuramardini/')).text();
  expect(html).toContain('<meta property="og:title" content="Durga, slayer of Mahisha · Akriti" />');
  expect(html).toMatch(/<meta property="og:image" content="[^"]*\/akriti\/gallery\/durga-mahishasuramardini\/share\.jpg" \/>/);
  expect((await page.request.get('./gallery/durga-mahishasuramardini/share.jpg')).ok()).toBe(true);

  await expect(page.getByTestId('piece-story')).toContainText('Devi Mahatmya');
  await expect(page.getByTestId('piece-sources').locator('li')).toHaveCount(5);
  await expect(page.getByTestId('piece-note')).toContainText('not a canonical depiction');

  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('piece-viewer')).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
  await expect(page.getByTestId('view-3d')).toHaveText('Show the image');
  expect(errors).toEqual([]);
});

test('Open in studio gives an editable copy as a new project', async ({ page }) => {
  await page.goto('./gallery/nataraja-with-shivakami/');
  await page.getByTestId('open-in-studio').click();
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  // Nataraja, Shivakami, the devotee and Apasmara: more than the studio adds, opened whole.
  await expect.poll(async () => JSON.parse((await page.getByTestId('viewport').getAttribute('data-figures')) ?? '[]').length).toBe(4);
  await expect(page.getByTestId('top-bar')).toHaveAttribute('data-project-name', 'Nataraja with Shivakami and a devotee');
  // The address is cleaned up, so a refresh reopens the project, not a second copy.
  expect(page.url()).not.toContain('scene=');
});

test('the studio and the gallery link to each other', async ({ page }) => {
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  await page.getByTestId('gallery-link').click();
  await expect(page.getByTestId('gallery-pieces')).toBeVisible();
  await page.getByTestId('gallery-studio-link').click();
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
});

test('an address that does not exist says so, with a way back', async ({ page }) => {
  // The site's 404 page (served by GitHub Pages for any unknown address) is the gallery, which says what is missing.
  const response = await page.goto('./gallery/no-such-piece/');
  expect(response?.status()).toBe(404);
  await expect(page.getByTestId('gallery-missing')).toContainText('no-such-piece');
  await page.goto('./no-such-page');
  await expect(page.getByTestId('page-not-found')).toBeVisible();
  await expect(page).toHaveTitle('Not found · Akriti');
});

test('sharing copies the link where there is no share sheet', async ({ page, context, isMobile }) => {
  test.skip(isMobile, 'phones use the system share sheet');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./gallery/nataraja/');
  await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }));
  await page.getByTestId('share-piece').click();
  await expect(page.getByTestId('share-copied')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/akriti\/gallery\/nataraja\/$/);
});
