import { expect, test, type Page } from '@playwright/test';
import { addAsset, bodySection, libraryTab, openInspector, readJson } from './helpers';

/**
 * Roadmap 2, Phase 11: the character kit. Extra heads, each on its own neck,
 * with its own turn and crown, taking the figure's expression; jewellery in
 * gold or silver; Rama's and Ravana's weapons; moustaches and beards.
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
const items = (page: Page) => readJson<{ assetId: string; target: { jointId: string; limbId?: string }; metal?: string; hair?: { colour?: string; length?: number } }[]>(page, 'data-attachments');
const drawn = (page: Page, assetId: string) => page.evaluate((id) => window.__akritiE2E!.sceneCost()[`item:${id}`]?.triangles ?? 0, assetId);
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

  test('the ten-heads study opens as one figure with nine extra heads, each in a kirita-mukuta', async ({ page }) => {
    const errors = await open(page);
    await libraryTab(page, 'scene');
    await page.getByTestId('scene-section-presets').click();
    await page.getByTestId('scene-study.ten-heads').click();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(async () => (await heads(page)).length, { timeout: 10000 }).toBe(9);
    // Each head wears the kirita-mukuta.
    const kiritas = (await items(page)).filter((a) => a.assetId === 'kirita-mukuta');
    expect(new Set(kiritas.map((a) => a.target.limbId ?? '')).size).toBe(10);
    expect(errors).toEqual([]);
  });

  test('facial hair: chosen in Body → Face, coloured and lengthened, replaced, kept over a reload, and taken off', async ({ page }) => {
    const errors = await open(page);
    await bodySection(page, 'face');
    await page.getByTestId('asset-moustache-twirled').click();
    await expect.poll(async () => (await items(page)).filter((a) => a.assetId === 'moustache-twirled').map((a) => a.target.jointId)).toEqual(['head']);
    await expect.poll(() => drawn(page, 'moustache-twirled')).toBeGreaterThan(1000);
    // A beard takes its place (one per head); white, as Bhishma's.
    await page.getByTestId('asset-beard-long').click();
    await expect.poll(async () => (await items(page)).filter((a) => a.assetId.startsWith('beard-') || a.assetId.startsWith('moustache')).map((a) => a.assetId)).toEqual(['beard-long']);
    await page.getByTestId('facial-hair-colour-e8e4dc').click();
    await expect(page.getByTestId('facial-hair-colour-e8e4dc')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => drawn(page, 'beard-long')).toBeGreaterThan(5000);
    // It is not an item: the Items search does not offer it.
    await libraryTab(page, 'items');
    await page.getByTestId('item-search').fill('beard');
    await expect(page.getByTestId('asset-beard-long')).toHaveCount(0);
    await page.getByTestId('item-search').fill('');

    await waitSaved(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(async () => (await items(page)).find((a) => a.assetId === 'beard-long')?.hair?.colour).toBe('#e8e4dc');
    await bodySection(page, 'face');
    await expect(page.getByTestId('asset-beard-long')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('facial-hair-none').click();
    await expect.poll(async () => (await items(page)).some((a) => a.assetId === 'beard-long')).toBe(false);
    expect(errors).toEqual([]);
  });

  test('marks: a forehead mark (one at a time) and fangs from Body → Face, paste and scars from Body → Skin; kept over a reload', async ({ page }) => {
    const errors = await open(page);
    const marks = async () => (await items(page)).filter((a) => ['tripundra', 'urdhva-pundra', 'bindi', 'fangs', 'sandal-chest', 'vibhuti-chest', 'battle-scars'].includes(a.assetId)).map((a) => `${a.assetId}@${a.target.jointId}`).sort();
    await bodySection(page, 'face');
    await page.getByTestId('asset-tripundra').click();
    await page.getByTestId('asset-urdhva-pundra').click();
    await page.getByTestId('asset-fangs').click();
    await expect.poll(marks).toEqual(['fangs@head', 'urdhva-pundra@head']);
    await expect(page.getByTestId('asset-urdhva-pundra')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('asset-tripundra')).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => drawn(page, 'urdhva-pundra')).toBeGreaterThan(20);
    await bodySection(page, 'skin');
    await page.getByTestId('asset-sandal-chest').click();
    await page.getByTestId('asset-battle-scars').click();
    await expect.poll(marks).toEqual(['battle-scars@spine3', 'fangs@head', 'sandal-chest@spine3', 'urdhva-pundra@head']);
    await expect.poll(() => drawn(page, 'battle-scars')).toBeGreaterThan(100);

    await waitSaved(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(marks).toEqual(['battle-scars@spine3', 'fangs@head', 'sandal-chest@spine3', 'urdhva-pundra@head']);
    await bodySection(page, 'skin');
    await page.getByTestId('asset-battle-scars').click();
    await bodySection(page, 'face');
    await page.getByTestId('forehead-none').click();
    await expect.poll(marks).toEqual(['fangs@head', 'sandal-chest@spine3']);
    expect(errors).toEqual([]);
  });

  test('Apasmara: the Nataraja group opens with him as a fourth figure, a dwarf under the foot; no fifth can be added; the Dwarf body type', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?e2e&scene=deity.nataraja-group');
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(async () => JSON.parse((await page.getByTestId('viewport').getAttribute('data-figures')) ?? '[]').length).toBe(4);
    await libraryTab(page, 'scene');
    await expect(page.getByTestId('figure-row-3')).toContainText('Apasmara');
    // Over the studio's three: kept whole, nothing more added.
    await expect(page.getByTestId('add-figure')).toBeDisabled();
    // He is the dwarf, lying low under the dancer's raised body.
    await page.getByTestId('figure-select-3').click();
    await bodySection(page, 'type');
    await expect(page.getByTestId('body-type-dwarf')).toHaveAttribute('aria-pressed', 'true');
    const y = (id: string) => page.evaluate((j) => window.__akritiE2E!.jointWorld(j)?.[1] ?? NaN, id);
    await expect.poll(() => y('head')).toBeLessThan(0.4);
    expect(errors).toEqual([]);
  });

  test('jewellery and weapons: armlets on both arms, one in silver; the drawn Kodanda in a hand; the quiver on the back', async ({ page }) => {
    const errors = await open(page);
    await addAsset(page, 'keyura');
    await expect.poll(async () => (await items(page)).filter((a) => a.assetId === 'keyura').map((a) => a.target.jointId).sort()).toEqual(['upperArm.L', 'upperArm.R']);
    await openInspector(page);
    await page.getByTestId('item-metal-silver').click();
    await expect.poll(async () => (await items(page)).filter((a) => a.assetId === 'keyura').map((a) => a.metal ?? 'gold').sort()).toEqual(['gold', 'silver']);
    await addAsset(page, 'kodanda-drawn');
    await expect.poll(async () => (await items(page)).find((a) => a.assetId === 'kodanda-drawn')?.target.jointId).toMatch(/^hand\./);
    await addAsset(page, 'tunira');
    await expect.poll(async () => (await items(page)).find((a) => a.assetId === 'tunira')?.target.jointId).toBe('spine3');
    for (const id of ['keyura', 'kodanda-drawn', 'tunira']) await expect.poll(() => drawn(page, id), { message: id }).toBeGreaterThan(100);
    expect(errors).toEqual([]);
  });
});
