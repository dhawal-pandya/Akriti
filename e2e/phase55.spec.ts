import { expect, test, type Page } from '@playwright/test';
import { readJson, addAsset } from './helpers';

/**
 * Phase 5.5 acceptance: sculpting the body. Body types and sliders reshape
 * the figure without changing its pose; extra arms follow; held items keep
 * their size; fits are re-measured in the browser; contacts are re-made;
 * the shape is one undo step and survives a reload; "My bodies" saves and
 * re-applies a shape.
 */
interface Shape {
  type: string | null;
  values: Record<string, number>;
}
const shape = (page: Page) => readJson<Shape | null>(page, 'data-shape');
const pose = (page: Page) => readJson<Record<string, unknown>>(page, 'data-pose');
const joint = (page: Page, id: string) => page.evaluate((k) => window.__akritiE2E!.jointWorld(k), id);
const dist = (a: number[] | null, b: number[] | null) => Math.hypot(a![0]! - b![0]!, a![1]! - b![1]!, a![2]! - b![2]!);

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}
const waitSaved = (page: Page) => expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 5000 });

async function openTab(page: Page, tab: 'poses' | 'mudras' | 'arms' | 'items' | 'body', tap = false) {
  if (!(await page.getByTestId('pose-library').isVisible())) await (tap ? page.getByTestId('library-toggle').tap() : page.getByTestId('library-toggle').click());
  // Arms and Hands are sub-tabs of Body.
  const sub = tab === 'arms' ? 'arms' : tab === 'mudras' ? 'hands' : null;
  const top = sub ? 'body' : tab;
  await (tap ? page.getByTestId(`library-tab-${top}`).tap() : page.getByTestId(`library-tab-${top}`).click());
  if (sub) await (tap ? page.getByTestId(`body-section-${sub}`).tap() : page.getByTestId(`body-section-${sub}`).click());
}
/** Shape sliders are in Body → Shape. */
const setSlider = async (page: Page, id: string, percent: number) => {
  if (!(await page.getByTestId(`shape-${id}`).isVisible())) await page.getByTestId('body-section-shape').click();
  await page.getByTestId(`shape-${id}`).getByRole('spinbutton').fill(String(percent));
};
const section = (page: Page, id: 'type' | 'shape') => page.getByTestId(`body-section-${id}`).click();

test.describe('Phase 5.5 — body sculpting (desktop)', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop flow');

  test('body types and sliders reshape the figure, never its pose; one undo step; survives reload', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await open(page);
    await openTab(page, 'poses');
    await page.getByTestId('pose-category-basic').click();
    await page.getByTestId('preset-basic.relaxed-standing').click();
    const posed = await pose(page);
    const headBefore = await joint(page, 'head');

    await openTab(page, 'body');
    await section(page, 'type');
    await expect(page.getByTestId('body-type-superhero')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('body-type-heavy').click();
    await expect(page.getByTestId('body-type-heavy')).toHaveAttribute('aria-pressed', 'true');
    expect((await shape(page))?.type).toBe('heavy');
    await expect.poll(() => page.evaluate(() => window.__akritiE2E!.body()?.key)).toMatch(/^ubc-male~/);

    // Height: the head rises; the pose (joint angles) is untouched.
    await page.waitForTimeout(600);
    await setSlider(page, 'height', 112);
    await expect.poll(async () => (await shape(page))?.values.height).toBe(1.12);
    await expect.poll(async () => (await joint(page, 'head'))![1]).toBeGreaterThan(headBefore![1] + 0.1);
    expect(await pose(page)).toEqual(posed);
    await section(page, 'type');
    await expect(page.getByTestId('body-type-heavy')).toHaveAttribute('aria-pressed', 'false');

    // Fits are measured for the new body in the browser.
    await expect.poll(() => page.evaluate(() => window.__akritiE2E!.body()?.measured), { timeout: 15_000 }).toBe(true);

    // Undo: the slider step, then the body type; redo both.
    await page.getByTestId('undo').first().click();
    await expect.poll(async () => (await shape(page))?.values.height).toBeUndefined();
    expect((await shape(page))?.type).toBe('heavy');
    await page.getByTestId('undo').first().click();
    await expect.poll(() => shape(page)).toBeNull();
    expect(await pose(page)).toEqual(posed);
    await page.getByTestId('redo').first().click();
    await page.getByTestId('redo').first().click();
    await expect.poll(async () => (await shape(page))?.values.height).toBe(1.12);

    // Survives a reload (undo history does not: it is per session).
    await waitSaved(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    expect(await shape(page)).toEqual({ type: 'heavy', values: expect.objectContaining({ height: 1.12, weight: 1 }) });
    await expect.poll(async () => (await joint(page, 'head'))![1]).toBeGreaterThan(headBefore![1] + 0.1);
    expect(errors).toEqual([]);
  });

  test('extra arms follow the sculpt; held items keep their size; contacts are re-made', async ({ page }) => {
    const errors = await open(page);
    // Prayer on the stock body: how close the palms' knuckles are when pressed together.
    await openTab(page, 'poses');
    await page.getByTestId('pose-category-yoga').click();
    await page.getByTestId('preset-yoga.prayer').click();
    const palms = async () => dist(await joint(page, 'middle1.L'), await joint(page, 'middle1.R'));
    const palms0 = await palms();
    await page.getByTestId('pose-category-basic').click();
    await page.getByTestId('preset-basic.t-pose').click();

    await openTab(page, 'arms');
    await page.getByTestId('add-arm-pair').click();
    const arm = (await readJson<{ id: string }[]>(page, 'data-limbs'))[0]!.id;
    const armLength = async () => dist(await joint(page, `${arm}/upperArm.L`), await joint(page, `${arm}/hand.L`));
    const bodyArm = async () => dist(await joint(page, 'upperArm.L'), await joint(page, 'hand.L'));
    const [arm0, body0] = [await armLength(), await bodyArm()];

    // A trishul in the figure's own hand.
    await openTab(page, 'items');
    await addAsset(page, 'trishul');
    const trishul = (await readJson<{ id: string }[]>(page, 'data-attachments'))[0]!.id;
    const scale0 = await page.evaluate((k) => window.__akritiE2E!.attachmentWorldScale(k), trishul);

    await openTab(page, 'body');
    await setSlider(page, 'armLength', 125);
    await setSlider(page, 'handSize', 130);
    await expect.poll(bodyArm).toBeGreaterThan(body0 * 1.15);
    await expect.poll(armLength).toBeGreaterThan(arm0 * 1.15);
    const scale1 = await page.evaluate((k) => window.__akritiE2E!.attachmentWorldScale(k), trishul);
    expect(Math.abs(scale1! - scale0!)).toBeLessThan(1e-4);

    // Prayer on a long-armed, big-handed body: the palms still meet (bigger hands are thicker).
    const pressed = palms0 * 1.3 + 0.01;
    await openTab(page, 'poses');
    await page.getByTestId('pose-category-yoga').click();
    await page.getByTestId('preset-yoga.prayer').click();
    expect(await palms()).toBeLessThan(pressed);
    // Sculpting further re-makes the contact.
    await openTab(page, 'body');
    await page.waitForTimeout(600);
    await setSlider(page, 'shoulderWidth', 120);
    await expect.poll(async () => (await shape(page))?.values.shoulderWidth).toBe(1.2);
    await expect.poll(palms, { timeout: 5000 }).toBeLessThan(pressed);
    expect(errors).toEqual([]);
  });

  test('iconographic proportions, reset, and My bodies (save, re-apply, delete)', async ({ page }) => {
    const errors = await open(page);
    await openTab(page, 'body');
    await section(page, 'type');
    await page.getByTestId('iconographic-ajanubahu').click();
    expect((await shape(page))?.values.armLength).toBe(1.35);
    await section(page, 'shape');
    await page.getByTestId('save-body-name').fill('Long-armed hero');
    await page.getByTestId('save-body').click();
    await expect(page.getByTestId('saved-body')).toHaveCount(1);
    await section(page, 'type');
    await page.getByTestId('shape-reset').click();
    await expect.poll(() => shape(page)).toBeNull();
    await section(page, 'shape');
    await page.getByTestId('saved-body').getByRole('button', { name: 'Long-armed hero', exact: true }).click();
    await expect.poll(async () => (await shape(page))?.values.armLength).toBe(1.35);
    await page.getByTestId('saved-body').getByRole('button', { name: 'Delete Long-armed hero' }).click();
    await expect(page.getByTestId('saved-body')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe('Phase 5.5 — body sculpting (mobile)', () => {
  test.skip(({ isMobile }) => !isMobile, 'mobile flow');

  test('a body type and a slider from the bottom sheet', async ({ page }) => {
    const errors = await open(page);
    await openTab(page, 'body', true);
    await page.getByTestId('body-section-type').tap();
    await page.getByTestId('body-type-lean').tap();
    expect((await shape(page))?.type).toBe('lean');
    await setSlider(page, 'headSize', 110);
    await expect.poll(async () => (await shape(page))?.values.headSize).toBe(1.1);
    expect(errors).toEqual([]);
  });
});
