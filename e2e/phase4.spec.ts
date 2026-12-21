import { expect, test, type Page } from '@playwright/test';
import { readJson } from './helpers';

/**
 * Phase 4 acceptance: hands, fingers and mudras. Happy path from the spec:
 * select a hand, apply Abhaya, adjust individual fingers, mirror the gesture
 * to another hand, save the composition and recover it after a reload.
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

const waitSaved = (page: Page) => expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 5000 });

const gap = (page: Page, a: string, b: string) =>
  page.evaluate(
    ([a, b]) => {
      const p = window.__akritiE2E!.jointWorld(a)!;
      const q = window.__akritiE2E!.jointWorld(b)!;
      return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    },
    [a, b],
  );

const handOnSide = (p: Pose, side: 'L' | 'R') =>
  Object.fromEntries(
    Object.entries(p)
      .filter(([k]) => k.endsWith(`.${side}`) && /^(hand|thumb|index|middle|ring|pinky)/.test(k))
      .map(([k, v]) => [k.slice(0, -2), v]),
  );

test.describe('Phase 4 — hands & mudras (desktop)', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop flow');

  test('happy path: Abhaya on the right hand, edit fingers, copy to the left, save and reload', async ({ page }) => {
    const errors = await open(page);
    await page.getByTestId('inspector-toggle').click();
    await page.getByTestId('joint-hand.R').click();
    await expect(page.getByTestId('hand-editor')).toBeVisible();

    // Apply Abhaya: arm raised, palm flat; its description and sources are shown.
    await page.getByTestId('mudra-abhaya').click();
    await expect(page.getByTestId('mudra-info')).toContainText('fearlessness');
    await expect(page.getByTestId('mudra-info').getByRole('link').first()).toHaveAttribute('href', /^https:/);
    await expect.poll(async () => (await pose(page))['upperArm.R']).toBeTruthy();
    // Forearm upright: the wrist sits well above the elbow, at about shoulder height.
    await expect
      .poll(() => page.evaluate(() => window.__akritiE2E!.jointWorld('hand.R')![1] - window.__akritiE2E!.jointWorld('forearm.R')![1]))
      .toBeGreaterThan(0.18);

    // Adjust individual fingers: curl the little finger, then set one joint exactly.
    await page.getByTestId('hand-fingers').locator('summary').click();
    await page.getByTestId('curl-pinky').getByRole('spinbutton').fill('60');
    await expect.poll(async () => (await pose(page))['pinky2.R']?.z).toBe(60);
    await page.getByTestId('finger-joint-ring3').click();
    await expect(page.getByTestId('selected-joint-label')).toHaveText('Right ring finger (tip joint)');
    await page.getByTestId('axis-z').getByRole('spinbutton').fill('45');
    await expect.poll(async () => (await pose(page))['ring3.R']?.z).toBe(45);

    // Mirror the gesture to the left hand.
    await page.getByTestId('hand-actions').locator('summary').click();
    await page.getByTestId('copy-hand-target').selectOption({ label: 'Left hand' });
    await page.getByTestId('copy-hand').click();
    await expect.poll(async () => handOnSide(await pose(page), 'L')).toEqual(handOnSide(await pose(page), 'R'));

    // Save and recover the exact hands after a reload.
    await waitSaved(page);
    const saved = await pose(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(() => pose(page)).toEqual(saved);
    expect(errors).toEqual([]);
  });

  test('a circle mudra brings thumb and index together on the rendered skeleton; two-handed mudras set both hands', async ({ page }) => {
    const errors = await open(page);
    await page.getByTestId('inspector-toggle').click();
    await page.getByTestId('joint-hand.L').click();
    const tips = () => gap(page, 'index3.L', 'thumb3.L');
    const open0 = await tips();
    await page.getByTestId('mudra-vitarka').click();
    await expect.poll(tips).toBeLessThan(open0 - 0.02);
    expect(await tips()).toBeLessThan(0.035);

    await page.getByTestId('mudra-anjali').click();
    await expect.poll(() => gap(page, 'hand.L', 'hand.R')).toBeLessThan(0.12);
    // Undo restores the previous hand in one step.
    await page.getByTestId('undo').click();
    await expect.poll(async () => (await pose(page))['upperArm.R']).toBeUndefined();
    expect(errors).toEqual([]);
  });

  test('saved hands persist across reloads and apply to any hand, including an extra arm', async ({ page }) => {
    const errors = await open(page);
    await page.getByTestId('inspector-toggle').click();
    await page.getByTestId('joint-hand.L').click();
    await page.getByTestId('mudra-chin').click();
    await page.getByTestId('hand-actions').locator('summary').click();
    await page.getByTestId('save-hand-name').fill('My chin');
    await page.getByTestId('save-hand').click();
    await expect(page.getByTestId('hands-status')).toContainText('Saved');
    const leftHand = handOnSide(await pose(page), 'L');
    await waitSaved(page);

    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(async () => handOnSide(await pose(page), 'L')).toEqual(leftHand);

    // Add an extra arm, select its wrist and apply the saved hand.
    await page.getByTestId('library-toggle').click();
    await page.getByTestId('library-tab-arms').click();
    await page.getByTestId('add-arm-R').click();
    await page.getByTestId('inspector-toggle').click();
    await page.getByTestId('limb-joint-0-hand').click();
    await page.getByTestId('hand-actions').locator('summary').click();
    await page.getByTestId('saved-hand').getByRole('button', { name: 'My chin', exact: true }).click();
    const limbs = await readJson<{ id: string; pose: Pose }[]>(page, 'data-limbs');
    await expect.poll(async () => handOnSide((await readJson<{ pose: Pose }[]>(page, 'data-limbs'))[0]!.pose, 'R')).toEqual(leftHand);
    expect(limbs.length).toBe(1);
    expect(errors).toEqual([]);
  });
});

test.describe('Phase 4 — hands & mudras (touch)', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch flow');

  test('pick a hand, apply a mudra and curl a finger from the bottom sheet', async ({ page }) => {
    const errors = await open(page);
    await page.getByTestId('inspector-toggle').tap();
    await page.getByTestId('joint-hand.R').tap();
    await page.getByTestId('mudra-varada').tap();
    await expect.poll(async () => (await pose(page))['upperArm.R']).toBeTruthy();
    await page.getByTestId('hand-fingers').locator('summary').tap();
    await page.getByTestId('curl-index').getByRole('button', { name: /Increase/ }).tap();
    await expect.poll(async () => (await pose(page))['index2.R']?.z ?? 0).toBeGreaterThan(0);
    await page.getByTestId('undo').tap();
    await expect.poll(async () => (await pose(page))['index2.R']).toBeUndefined();
    expect(errors).toEqual([]);
  });
});
