import { expect, test, type Page } from '@playwright/test';
import { addAsset, bodySection, libraryTab, openSettings, readJson } from './helpers';

/**
 * Phase 6.5 acceptance: starter scenes open as the user's own project, their
 * contacts are made on the real bodies and kept when a body or a weapon
 * changes; held items ask which hand and replace what it held; contacts are
 * listed and can be removed; everything survives a reload; the template is
 * never changed.
 */
interface Item {
  assetId: string;
  target: { jointId: string; limbId?: string };
}
const items = (page: Page) => readJson<Item[]>(page, 'data-attachments');
const figures = (page: Page) => readJson<string[]>(page, 'data-figures');
const heldIn = async (page: Page, hand: string) => (await items(page)).filter((a) => a.target.jointId === hand && !a.target.limbId).map((a) => a.assetId);

async function open(page: Page, query = '') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`./?e2e${query}`);
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}
const waitSaved = (page: Page) => expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 10_000 });

/** Library → Scene → Presets, then a scene. */
async function presets(page: Page) {
  await libraryTab(page, 'scene');
  await page.getByTestId('scene-section-presets').click();
  await expect(page.getByTestId('scenes-gallery')).toBeVisible();
}
async function startScene(page: Page, id: string) {
  await presets(page);
  await page.getByTestId(`scene-${id}`).click();
  // Back to the scene being built.
  await expect(page.getByTestId('scene-section-new')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
}

/** The first contact, as the Scene tab shows it. */
async function contactState(page: Page, i = 0) {
  return page.getByTestId(`contact-${i}`).getAttribute('data-state');
}
const holds = (page: Page, i = 0) => expect.poll(() => contactState(page, i), { timeout: 30_000 }).toBe('holds');

test.describe('Phase 6.5: action poses, contacts and starter scenes', () => {
  test.skip(({ isMobile }) => isMobile, 'two-figure scenes are listed on laptops and desktops');

  test('happy path: a duel from the gallery, re-made after a body and a weapon change, restored after a reload', async ({ page }) => {
    const errors = await open(page);
    const before = await figures(page);
    await startScene(page, 'duel.swords');
    const duel = await figures(page);
    expect(duel).toHaveLength(2);
    expect(duel).not.toContain(before[0]);
    expect(await heldIn(page, 'hand.R')).toEqual(['sword']);

    // The blade meets the shield once both bodies are on screen.
    await libraryTab(page, 'scene');
    await expect(page.getByTestId('contact-list')).toBeVisible();
    await expect(page.getByTestId('contact-0')).toContainText('sword');
    await holds(page);

    // A heavier attacker: the arm is solved again to keep the contact.
    await bodySection(page, 'type');
    await page.getByTestId('body-type-heavy').click();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await libraryTab(page, 'scene');
    await holds(page);

    // A different weapon in the same hand: it replaces the sword, and still lands on the shield.
    await addAsset(page, 'gada', 'hand.R');
    expect(await heldIn(page, 'hand.R')).toEqual(['gada']);
    await libraryTab(page, 'scene');
    await expect(page.getByTestId('contact-0')).toContainText('gada');
    await holds(page);

    // It is the user's own project: saved, and back after a reload with its contact.
    await waitSaved(page);
    await page.reload();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    expect(await figures(page)).toEqual(duel);
    expect(await heldIn(page, 'hand.R')).toEqual(['gada']);
    await libraryTab(page, 'scene');
    await holds(page);

    // The template itself never changed: starting it again gives the sword and fresh figures.
    await startScene(page, 'duel.swords');
    expect(await heldIn(page, 'hand.R')).toEqual(['sword']);
    const again = await figures(page);
    expect(again.some((id) => duel.includes(id))).toBe(false);
    expect(errors).toEqual([]);
  });

  test('a scene link opens the scene once, and the address forgets it', async ({ page }) => {
    const errors = await open(page, '&scene=gentle.ashirwad');
    await expect.poll(async () => (await figures(page)).length).toBe(2);
    expect(page.url()).not.toContain('scene=');
    await libraryTab(page, 'scene');
    await holds(page);
    expect(errors).toEqual([]);
  });

  test('contacts can be removed and come back on undo; iconographic pieces are in the Gallery', async ({ page }) => {
    await open(page);
    await startScene(page, 'gentle.hug');
    await libraryTab(page, 'scene');
    await expect(page.getByTestId('contact-list').locator('[data-testid^="contact-"][data-state]')).toHaveCount(4);
    await page.getByTestId('contact-remove-0').click();
    await expect(page.getByTestId('contact-list').locator('[data-testid^="contact-"][data-state]')).toHaveCount(3);
    await page.getByTestId('undo').first().click();
    await expect(page.getByTestId('contact-list').locator('[data-testid^="contact-"][data-state]')).toHaveCount(4);

    // Published pieces, with their stories and sources, are in the Gallery (Roadmap 2): their scenes are not presets.
    // The leaping Durga stays a studio scene (Phase 14.5: the pandal image became her piece).
    await presets(page);
    await expect(page.getByTestId('presets-gallery-link')).toHaveAttribute('href', /gallery\/$/);
    await expect(page.getByTestId('scene-deity.durga-pandal')).toHaveCount(0);
    await expect(page.getByTestId('scene-deity.rama-ravana')).toHaveCount(0);
    await expect(page.getByTestId('scene-deity.durga-mahishasura')).toHaveCount(1);
  });
});

test('held items ask which hand, and replace what that hand held (one undo step)', async ({ page }) => {
  const errors = await open(page);
  await addAsset(page, 'trishul', 'hand.R');
  expect(await heldIn(page, 'hand.R')).toEqual(['trishul']);
  await addAsset(page, 'lotus', 'hand.L');
  expect(await heldIn(page, 'hand.L')).toEqual(['lotus']);

  // The picker says what each hand holds now.
  await libraryTab(page, 'items');
  await page.getByTestId('item-search').fill('sword');
  await page.getByTestId('asset-sword').click();
  await expect(page.getByTestId('hand-pick-hand.R')).toContainText('Trishul');
  await page.getByTestId('hand-pick-hand.R').click();
  expect(await heldIn(page, 'hand.R')).toEqual(['sword']);
  expect(await heldIn(page, 'hand.L')).toEqual(['lotus']);

  await page.getByTestId('undo').first().click();
  await expect.poll(() => heldIn(page, 'hand.R')).toEqual(['trishul']);
  expect(errors).toEqual([]);
});

test('on a phone the gallery lists one-figure scenes', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout');
  await open(page);
  await page.getByTestId('library-toggle').tap();
  await page.getByTestId('library-tab-scene').tap();
  await page.getByTestId('scene-section-presets').tap();
  await expect(page.getByTestId('scenes-gallery')).toBeVisible();
  await expect(page.getByTestId('scene-single.archer')).toBeVisible();
  await expect(page.getByTestId('scene-duel.swords')).toHaveCount(0);
  await page.getByTestId('scene-single.archer').tap();
  // The phone shows the new scene: the library sheet steps aside.
  await expect(page.getByTestId('scenes-gallery')).toBeHidden();
  await expect.poll(async () => (await figures(page)).length).toBe(1);
  expect(await heldIn(page, 'hand.L')).toEqual(['bow-drawn']);
});

test('Settings → Project → Load a scene opens the scene presets in the library', async ({ page }) => {
  await open(page);
  await openSettings(page, 'project');
  await page.getByTestId('start-from-scene').click();
  await expect(page.getByTestId('settings-dialog')).toBeHidden();
  await expect(page.getByTestId('scenes-gallery')).toBeVisible();
  await expect(page.getByTestId('scene-section-presets')).toHaveAttribute('aria-selected', 'true');
});
