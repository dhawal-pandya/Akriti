import { expect, type Page } from '@playwright/test';

export interface CameraState {
  position: [number, number, number];
  target: [number, number, number];
}

export async function readCamera(page: Page): Promise<CameraState> {
  const raw = await page.getByTestId('viewport').getAttribute('data-camera');
  return JSON.parse(raw ?? 'null') as CameraState;
}

export function distance(c: CameraState): number {
  const [x, y, z] = c.position;
  const [tx, ty, tz] = c.target;
  return Math.hypot(x - tx, y - ty, z - tz);
}

/** Opens the app and waits for the figure to finish loading. Collects page errors. */
export async function openApp(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}

/** Waits until the camera state attribute changes from `before`. */
export async function waitForCameraChange(page: Page, before: CameraState): Promise<CameraState> {
  await expect.poll(async () => JSON.stringify(await readCamera(page))).not.toBe(JSON.stringify(before));
  return readCamera(page);
}

/** The camera once it has stopped moving (the first framing, after the model loads, lands a moment later). */
export async function settledCamera(page: Page): Promise<CameraState> {
  let last = JSON.stringify(await readCamera(page));
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(150);
    const now = JSON.stringify(await readCamera(page));
    if (now === last) return JSON.parse(now) as CameraState;
    last = now;
  }
  return JSON.parse(last) as CameraState;
}

export async function viewportCentre(page: Page) {
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}

/** Pixel snapshot of the WebGL canvas, for "did the render change" assertions. */
export async function canvasSnapshot(page: Page): Promise<Buffer> {
  return page.locator('[data-testid="viewport"] canvas').first().screenshot();
}

/** Opens a library tab (opening the library first if needed). */
/**
 * Puts the figure in its rest pose (the T-pose) with Reset pose, for tests of
 * posing from rest: a new figure stands relaxed (post-roadmap review #3).
 */
export async function startFromRest(page: Page) {
  await libraryTab(page, 'poses');
  await page.getByTestId('reset-pose').click();
  await expect.poll(async () => JSON.parse((await page.getByTestId('viewport').getAttribute('data-pose')) ?? '{}')).toEqual({});
  await page.getByTestId('library-toggle').click();
  await expect(page.getByTestId('library-tab-poses')).toBeHidden();
}

export async function libraryTab(page: Page, tab: 'body' | 'poses' | 'items' | 'scene') {
  if (!(await page.getByTestId(`library-tab-${tab}`).isVisible())) await page.getByTestId('library-toggle').click();
  await page.getByTestId(`library-tab-${tab}`).click();
}

/** Opens a sub-tab of Body. */
export async function bodySection(page: Page, section: 'type' | 'shape' | 'face' | 'hair' | 'arms' | 'heads' | 'hands' | 'skin') {
  await libraryTab(page, 'body');
  await page.getByTestId(`body-section-${section}`).click();
}

/** Body model (Body → Type). */
export async function chooseBodyModel(page: Page, id: string) {
  await bodySection(page, 'type');
  await page.getByTestId(`body-model-${id}`).click();
}

/**
 * Adds a catalogue item: hair from Body → Hair, anything else through the
 * Items search. A held item asks which hand: `hand` ('hand.R', 'hand.L' or an
 * extra arm's id), else the hand the picker suggests.
 */
export async function addAsset(page: Page, id: string, hand?: string) {
  if (id.startsWith('hair-')) {
    await bodySection(page, 'hair');
    await page.getByTestId(`asset-${id}`).click();
    return;
  }
  await libraryTab(page, 'items');
  await page.getByTestId('item-search').fill(id);
  await page.getByTestId(`asset-${id}`).click();
  const picker = page.getByTestId('hand-picker');
  if (await picker.isVisible().catch(() => false)) {
    const choices = picker.locator('[data-testid^="hand-pick-"]');
    // Default: the hand the picker suggests (the selected arm's, else the first free one).
    const choice = hand ? picker.getByTestId(`hand-pick-${hand}`) : picker.locator('[data-suggested="true"]').or(choices.first()).first();
    await choice.click();
  }
  // (On a phone, adding switches to the inspector sheet: the search is gone with the library.)
  if (await page.getByTestId('item-search').isVisible()) await page.getByTestId('item-search').fill('');
}

/** Camera or Edit mode (the round 📷 / ✋ switch). */
export async function setMode(page: Page, mode: 'camera' | 'edit') {
  const toggle = page.getByTestId('mode-toggle');
  if ((await toggle.getAttribute('data-mode')) === mode) return;
  await toggle.click();
  await expect(toggle).toHaveAttribute('data-mode', mode);
  // The inspector opens or closes with the mode, resizing the viewport: let the layout settle.
  await page.waitForTimeout(300);
}

/** The inspector: it belongs to Edit mode, and opens when Edit mode starts. */
export async function openInspector(page: Page) {
  await setMode(page, 'edit');
  if (!(await page.getByTestId('inspector').isVisible())) {
    await setMode(page, 'camera');
    await setMode(page, 'edit');
  }
  await expect(page.getByTestId('inspector')).toBeVisible();
}

/** Settings overlay, on a tab. */
export async function openSettings(page: Page, tab: 'project' | 'export' | 'view' | 'defaults' = 'project') {
  if (!(await page.getByTestId('settings-dialog').isVisible())) await page.getByTestId('settings-toggle').click();
  await page.getByTestId(`settings-tab-${tab}`).click();
}

export async function closeSettings(page: Page) {
  if (await page.getByTestId('settings-dialog').isVisible()) await page.getByTestId('settings-close').click();
}

/** The current project's name (kept on the top bar for tests; edited in Settings → Project). */
export async function projectName(page: Page): Promise<string> {
  return (await page.getByTestId('top-bar').getAttribute('data-project-name')) ?? '';
}

/** Theme switch (top bar, all screen sizes). */
export async function toggleTheme(page: Page) {
  await page.getByTestId('theme-toggle').click();
}

export async function readJson<T>(page: Page, attr: string): Promise<T> {
  return JSON.parse((await page.getByTestId('viewport').getAttribute(attr)) ?? 'null') as T;
}

/** The corner handle's outer ring, as a fraction of the panel's height from its centre. */
export const CORNER_RING = 0.41;

/**
 * Drags the corner joint handle's outer (view-facing) ring: a press on the ring
 * near its top, then a slow sweep. `steps` × `pause` ms keeps it one gesture.
 */
export async function dragCornerRing(page: Page, steps = 8, pause = 0) {
  await expect(page.getByTestId('corner-gizmo')).toHaveAttribute('data-ready', 'true');
  const box = (await page.getByTestId('corner-gizmo').boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const r = box.height * CORNER_RING;
  await page.mouse.move(cx, cy - r);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(cx + i * 6, cy - r + i * 3);
    if (pause) await page.waitForTimeout(pause);
  }
  await page.mouse.up();
}
