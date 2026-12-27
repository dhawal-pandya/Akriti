import { expect, test, type Page } from '@playwright/test';
import { bodySection, libraryTab } from './helpers';

/**
 * Roadmap 2, Phase 13.5: character classes. Picking a character in
 * Body → Type dresses the figure (an ape's head for Hanuman, ten heads and
 * twenty arms for Ravana, the feminine body for Sita) and is one undo step;
 * the character studies open with their figures.
 */

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}

const cost = (page: Page) => page.evaluate(() => window.__akritiE2E!.sceneCost());
const rigs = (page: Page) => page.evaluate(() => window.__akritiE2E!.limbRigs());
const bodyKey = (page: Page) => page.evaluate(() => window.__akritiE2E!.body()?.key ?? '');

async function pick(page: Page, cls: string, id: string) {
  await page.getByTestId(`character-class-${cls}`).click();
  await page.getByTestId(`character-${id}`).click();
  await expect(page.getByTestId(`character-${id}`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready', { timeout: 20000 });
}

test.describe('Phase 13.5 — characters', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop flow');

  test('Hanuman, Ravana and Sita from the picker, each in one step, the pose kept; undo goes back', async ({ page }) => {
    test.setTimeout(120000);
    const errors = await open(page);
    await bodySection(page, 'type');

    // Vali and Sugriva share a look: the one picked is the one shown picked.
    await pick(page, 'vanara', 'vali');
    await expect(page.getByTestId('character-sugriva')).toHaveAttribute('aria-pressed', 'false');

    await pick(page, 'vanara', 'hanuman');
    // The ape's head is worn in place of the body's, on the Mighty build with long arms.
    await expect.poll(async () => Object.keys(await cost(page)), { timeout: 30000 }).toEqual(expect.arrayContaining(['item:vanara-head', 'item:vanara-tail']));
    await expect.poll(() => bodyKey(page)).toMatch(/^ubc-male~/);
    await expect.poll(async () => (await page.evaluate(() => window.__akritiE2E!.bodyColours()))?.parts.face ?? null).toBe('#a9473a');

    await pick(page, 'rakshasa', 'ravana');
    await expect.poll(async () => (await rigs(page)).filter((r) => r.kind === 'head').length, { timeout: 20000 }).toBe(9);
    await expect.poll(async () => (await rigs(page)).filter((r) => r.kind === 'arm').length).toBe(18);
    // Hanuman's head and tail are gone: the character replaced them.
    expect(Object.keys(await cost(page))).not.toContain('item:vanara-head');

    await pick(page, 'human', 'sita');
    await expect.poll(async () => (await rigs(page)).length, { timeout: 20000 }).toBe(0);
    // The feminine body with Sita's own face (Phase 13.7: Regal), no other shape.
    await expect.poll(() => bodyKey(page)).toMatch(/^ubc-female~/);
    expect(await bodyKey(page)).toContain('noseBridge=0.7');
    expect(await bodyKey(page)).not.toMatch(/weight|height|muscle/);

    // One step back is Ravana again, ten heads and all.
    await page.getByTestId('undo').click();
    await expect.poll(async () => (await rigs(page)).filter((r) => r.kind === 'head').length, { timeout: 20000 }).toBe(9);
    await page.getByTestId('character-class-rakshasa').click();
    await expect(page.getByTestId('character-ravana')).toHaveAttribute('aria-pressed', 'true');
    expect(errors).toEqual([]);
  });

  test('the character studies open with their figures', async ({ page }) => {
    test.setTimeout(120000);
    const errors = await open(page);
    for (const id of ['study.vanaras', 'study.rakshasas', 'study.shurpanakha', 'study.devas']) {
      await libraryTab(page, 'scene');
      await page.getByTestId('scene-section-presets').click();
      await page.getByTestId(`scene-${id}`).click();
      await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready', { timeout: 30000 });
      await expect.poll(async () => JSON.parse((await page.getByTestId('viewport').getAttribute('data-figures')) ?? '[]').length, { timeout: 20000 }).toBe(3);
    }
    expect(errors).toEqual([]);
  });
});
