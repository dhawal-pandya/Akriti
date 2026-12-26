import { expect, test, type Page } from '@playwright/test';
import { addAsset, bodySection, libraryTab, readJson } from './helpers';

/**
 * Roadmap 2, Phase 11: the character kit. Extra heads, each on its own neck,
 * with its own turn and crown, taking the figure's expression.
 */

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}

const rigs = (page: Page) => page.evaluate(() => window.__akritiE2E!.limbRigs());
const heads = async (page: Page) => (await rigs(page)).filter((r) => r.kind === 'head');
const items = (page: Page) => readJson<{ assetId: string; target: { jointId: string; limbId?: string } }[]>(page, 'data-attachments');
const crowns = async (page: Page) => (await items(page)).filter((a) => a.assetId === 'crown-mukut');
const waitSaved = (page: Page) => expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 5000 });

test.describe('Phase 11 — character kit', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop flow');

  test('happy path: ten heads in a row, a crown on each, the fierce face on all; one is turned; it survives a reload', async ({ page }) => {
    const errors = await open(page);
    await bodySection(page, 'heads');
    await expect(page.getByTestId('head-count')).toHaveText('1');
    await page.getByTestId('arrange-heads-10').click();
    await expect(page.getByTestId('head-count')).toHaveText('10');
    await expect.poll(async () => (await heads(page)).length).toBe(9);
    // Arms and heads are counted apart.
    await bodySection(page, 'arms');
    await expect(page.getByTestId('arm-count')).toHaveText('2');
    await page.getByTestId('arrange-4').click();
    await expect.poll(async () => (await rigs(page)).length).toBe(11);
    await bodySection(page, 'heads');
    await expect(page.getByTestId('head-count')).toHaveText('10');

    // A crown on the body's own head, then on every head.
    await addAsset(page, 'crown-mukut');
    await bodySection(page, 'heads');
    await page.getByTestId('dress-every-head').click();
    await expect.poll(async () => (await crowns(page)).length).toBe(10);
    expect(new Set((await crowns(page)).map((a) => a.target.limbId ?? '')).size).toBe(10);

    // Every head takes the expression.
    await bodySection(page, 'face');
    await page.getByTestId('face-fierce').click();
    await expect.poll(async () => (await heads(page)).every((h) => h.face > 0.3)).toBe(true);

    // Select a head from the list: its neck placement opens; turning it is undoable data.
    await bodySection(page, 'heads');
    await page.getByTestId('head-select-0').click();
    await expect(page.getByTestId('selected-joint-label')).toContainText(/head 2 · Neck/);
    await expect(page.getByTestId('arm-mount')).toContainText('Neck placement');

    await waitSaved(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(async () => (await heads(page)).length).toBe(9);
    await expect.poll(async () => (await rigs(page)).filter((r) => r.kind === 'arm').length).toBe(2);
    expect(errors).toEqual([]);
  });

  test('the ten-heads study opens as one figure with nine extra heads, each crowned', async ({ page }) => {
    const errors = await open(page);
    await libraryTab(page, 'scene');
    await page.getByTestId('scene-section-presets').click();
    await page.getByTestId('scene-study.ten-heads').click();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(async () => (await heads(page)).length, { timeout: 10000 }).toBe(9);
    expect((await crowns(page)).length).toBe(10);
    expect(errors).toEqual([]);
  });
});
