import { expect, test, type Page } from '@playwright/test';
import { dragCornerRing, readJson, setMode, addAsset, openSettings } from './helpers';

/**
 * Phase 3 acceptance tests: additional arms, independent posing, placement,
 * attachments that follow their limb, and portability of all of it — on the
 * real app (real mesh, real IndexedDB, real files).
 */

type Rot = { x: number; y: number; z: number };
interface Limb {
  id: string;
  side: 'L' | 'R';
  attach: { parentJoint: string; offset: number[]; rotation: number[]; scale: number };
  visible: boolean;
  pose: Record<string, Rot>;
}
interface Item {
  id: string;
  assetId: string;
  target: { jointId: string; limbId?: string };
}

async function open(page: Page, path = './?e2e') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(path);
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}

const limbs = (page: Page) => readJson<Limb[]>(page, 'data-limbs');
const items = (page: Page) => readJson<Item[]>(page, 'data-attachments');
const pose = (page: Page) => readJson<Record<string, Rot>>(page, 'data-pose');
const jointWorld = (page: Page, key: string) => page.evaluate((k) => window.__akritiE2E!.jointWorld(k), key);
const itemWorld = (page: Page, id: string) => page.evaluate((k) => window.__akritiE2E!.attachmentWorld(k), id);
const dist = (a: number[] | null, b: number[] | null) => Math.hypot(a![0]! - b![0]!, a![1]! - b![1]!, a![2]! - b![2]!);

async function waitSaved(page: Page) {
  await expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 5000 });
}

async function openTab(page: Page, tab: 'poses' | 'arms' | 'items', tap = false) {
  if (!(await page.getByTestId('pose-library').isVisible())) await (tap ? page.getByTestId('library-toggle').tap() : page.getByTestId('library-toggle').click());
  await (tap ? page.getByTestId(`library-tab-${tab === 'arms' ? 'body' : tab}`).tap() : page.getByTestId(`library-tab-${tab === 'arms' ? 'body' : tab}`).click());
  if (tab === 'arms') await (tap ? page.getByTestId('body-section-arms').tap() : page.getByTestId('body-section-arms').click());
}

test.describe('Phase 3 — multi-arm figures & attachments (desktop)', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop flow');

  test('happy path: add four arms, arrange them, pose them independently, attach objects; it all survives save/reload and export/import', async ({ page, browser }, testInfo) => {
    const errors = await open(page);

    // Start with one human figure; add four additional arms (6 in total) …
    await openTab(page, 'arms');
    await page.getByTestId('arrange-4').click();
    await page.getByTestId('add-arm-pair').click();
    await expect(page.getByTestId('arm-count')).toHaveText('6');
    let ls = await limbs(page);
    expect(ls.map((l) => l.side)).toEqual(['L', 'R', 'L', 'R']);
    expect(await page.evaluate(() => window.__akritiE2E!.limbRigs().length)).toBe(4);
    const [l2, r2, l3] = ls as [Limb, Limb, Limb, Limb];

    // … arrange them around the torso (shoulder placement inspector).
    await page.getByTestId('arm-select-2').click();
    await expect(page.getByTestId('arm-mount')).toBeVisible();
    const shoulderBefore = await jointWorld(page, `${l3.id}/upperArm.L`);
    await page.getByTestId('arm-offset-1').getByRole('spinbutton').fill('-0.15');
    await page.getByTestId('arm-angle-2').getByRole('spinbutton').fill('-60');
    await expect.poll(async () => (await limbs(page))[2]!.attach.rotation[2]).toBe(-60);
    expect((await limbs(page))[2]!.attach.offset[1]).toBe(-0.15);
    expect(dist(await jointWorld(page, `${l3.id}/upperArm.L`), shoulderBefore)).toBeGreaterThan(0.05);

    // Pose an extra arm independently: the natural arm and the other extra arms do not move.
    const baseHand = await jointWorld(page, 'hand.L');
    const baseForearm = (await pose(page))['forearm.L'];
    const r2Hand = await jointWorld(page, `${r2.id}/hand.R`);
    const l2Hand = await jointWorld(page, `${l2.id}/hand.L`);
    await page.getByTestId('limb-joint-0-forearm').click();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-selection', `${l2.id}/forearm.L`);
    await page.getByTestId('axis-y').getByRole('spinbutton').fill('90');
    await expect.poll(async () => (await limbs(page))[0]!.pose['forearm.L']?.y).toBe(90);
    expect((await pose(page))['forearm.L']).toEqual(baseForearm);
    expect(dist(await jointWorld(page, `${l2.id}/hand.L`), l2Hand)).toBeGreaterThan(0.1);
    expect(dist(await jointWorld(page, 'hand.L'), baseHand)).toBeLessThan(1e-6);
    expect(dist(await jointWorld(page, `${r2.id}/hand.R`), r2Hand)).toBeLessThan(1e-6);

    // The rotation gizmo works on extra-arm joints too (one drag = one change).
    await page.getByTestId('limb-joint-1-upperArm').click();
    await setMode(page, 'edit');
    await expect(page.getByTestId('corner-gizmo')).toContainText('Right arm 2');
    await dragCornerRing(page);
    await expect.poll(async () => Object.keys((await limbs(page))[1]!.pose).length).toBeGreaterThan(0);
    await setMode(page, 'camera');

    // Tapping an extra arm on the figure selects that arm's joint.
    const onArm = await page.evaluate((id) => window.__akritiE2E!.projectBetween(`${id}/forearm.L`, `${id}/hand.L`, 0.5)!, l2.id);
    await page.mouse.click(onArm.x, onArm.y);
    await expect.poll(async () => page.getByTestId('viewport').getAttribute('data-selection')).toMatch(new RegExp(`^${l2.id}/`));
    await setMode(page, 'edit');
    await expect(page.getByTestId('selected-joint-label')).toContainText('Left arm 2');

    // Attach different objects: a trishul to the selected extra arm, a crown to the head.
    await openTab(page, 'items');
    await addAsset(page, 'trishul');
    await addAsset(page, 'crown-mukut');
    let its = await items(page);
    // (A new figure starts with its default hair.)
    expect(its.map((i) => i.assetId)).toEqual(['hair-short', 'trishul', 'crown-mukut']);
    expect(its[1]!.target).toEqual({ jointId: 'hand.L', limbId: l2.id });
    expect(its[2]!.target).toEqual({ jointId: 'head' });
    const trishul = its[1]!.id;
    await expect.poll(() => itemWorld(page, trishul)).not.toBeNull();

    // The object stays attached when its parent limb moves.
    const gap = dist(await itemWorld(page, trishul), await jointWorld(page, `${l2.id}/hand.L`));
    const before = await itemWorld(page, trishul);
    // (Raise it: lowering this bent arm would push it into the body, which collision stops.)
    await page.getByTestId('limb-joint-0-upperArm').click();
    await page.getByTestId('axis-z').getByRole('spinbutton').fill('40');
    await expect.poll(async () => dist(await itemWorld(page, trishul), before)).toBeGreaterThan(0.1);
    expect(Math.abs(dist(await itemWorld(page, trishul), await jointWorld(page, `${l2.id}/hand.L`)) - gap)).toBeLessThan(1e-4);

    // Save, refresh: arms, poses, placement and items come back exactly.
    await waitSaved(page);
    ls = await limbs(page);
    its = await items(page);
    const trishulAt = await itemWorld(page, trishul);
    const l3Shoulder = await jointWorld(page, `${l3.id}/upperArm.L`);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await expect.poll(() => limbs(page)).toEqual(ls);
    expect(await items(page)).toEqual(its);
    await expect.poll(async () => dist(await itemWorld(page, trishul), trishulAt)).toBeLessThan(1e-4);
    expect(dist(await jointWorld(page, `${l3.id}/upperArm.L`), l3Shoulder)).toBeLessThan(1e-4);

    // Export → import into a brand-new browser session reproduces the configuration.
    await openSettings(page, 'project');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-project').click()]);
    const file = await download.path();
    const fresh = await browser.newContext(testInfo.project.use);
    const page2 = await fresh.newPage();
    await open(page2);
    expect(await limbs(page2)).toEqual([]);
    await openSettings(page2, 'project');
    const [chooser] = await Promise.all([page2.waitForEvent('filechooser'), page2.getByTestId('import-project').click()]);
    await chooser.setFiles(file);
    await expect.poll(() => limbs(page2)).toEqual(ls);
    expect(await items(page2)).toEqual(its);
    await expect.poll(async () => dist(await itemWorld(page2, trishul), trishulAt)).toBeLessThan(1e-4);
    await fresh.close();
    expect(errors).toEqual([]);
  });

  test('removing an arm removes what it held (no dangling references); undo restores both', async ({ page }) => {
    await open(page);
    await openTab(page, 'arms');
    await page.getByTestId('add-arm-L').click();
    await page.getByTestId('arm-select-0').click();
    await openTab(page, 'items');
    await addAsset(page, 'damaru');
    await addAsset(page, 'hair-jata');
    expect((await items(page)).length).toBe(2);
    await openTab(page, 'arms');
    await page.getByTestId('arm-delete-0').click();
    await expect(page.getByTestId('arm-count')).toHaveText('2');
    expect((await items(page)).map((i) => i.assetId)).toEqual(['hair-jata']);
    expect(await page.evaluate(() => window.__akritiE2E!.limbRigs().length)).toBe(0);
    await page.getByTestId('undo').click();
    await expect.poll(async () => (await items(page)).map((i) => i.assetId)).toEqual(['damaru', 'hair-jata']);
    expect((await limbs(page)).length).toBe(1);
  });

  test('arm visibility, hair replacement, mirror of the whole figure, and the 8-arm arrangement', async ({ page }) => {
    await open(page);
    await openTab(page, 'arms');
    await page.getByTestId('arrange-8').click();
    await expect(page.getByTestId('arm-count')).toHaveText('8');
    await page.getByTestId('arm-visible-0').click();
    expect((await limbs(page))[0]!.visible).toBe(false);
    await expect.poll(() => page.evaluate(() => window.__akritiE2E!.limbRigs()[0]!.visible)).toBe(false);

    await openTab(page, 'items');
    await addAsset(page, 'hair-short');
    await addAsset(page, 'hair-long');
    expect((await items(page)).map((i) => i.assetId)).toEqual(['hair-long']);
    await addAsset(page, 'lotus'); // first free hand: the natural right hand
    expect((await items(page))[1]!.target).toEqual({ jointId: 'hand.R' });

    await openTab(page, 'poses');
    await page.getByTestId('mirror-pose').click();
    const after = await limbs(page);
    expect(after[0]!.side).toBe('R');
    expect((await items(page))[1]!.target).toEqual({ jointId: 'hand.L' });

    await openTab(page, 'arms');
    await page.getByTestId('arrange-2').click();
    await expect(page.getByTestId('arm-count')).toHaveText('2');
    await expect(page.getByTestId('notice')).toContainText('Undo to restore');
  });
});

test.describe('Phase 3 — mobile', () => {
  test.skip(({ isMobile }) => !isMobile, 'mobile flow');

  test('add arms, pose one, place an object — all by touch', async ({ page }) => {
    const errors = await open(page);
    await openTab(page, 'arms', true);
    await page.getByTestId('arrange-4').tap();
    await expect(page.getByTestId('arm-count')).toHaveText('4');
    await page.getByTestId('arm-select-1').tap();
    await expect(page.getByTestId('inspector')).toBeVisible();
    await expect(page.getByTestId('arm-mount')).toBeVisible();
    await page.getByTestId('arm-angle-2').getByRole('spinbutton').fill('40');
    await expect.poll(async () => (await limbs(page))[1]!.attach.rotation[2]).toBe(40);
    await openTab(page, 'items', true);
    await addAsset(page, 'chakra');
    const chakra = (await items(page)).find((i) => i.assetId === 'chakra');
    expect(chakra!.target.limbId).toBe((await limbs(page))[1]!.id);
    await expect(page.getByTestId('attachment-inspector')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
