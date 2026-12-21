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

export async function viewportCentre(page: Page) {
  const box = await page.getByTestId('viewport').boundingBox();
  if (!box) throw new Error('viewport not visible');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}

/** Pixel snapshot of the WebGL canvas, for "did the render change" assertions. */
export async function canvasSnapshot(page: Page): Promise<Buffer> {
  return page.locator('[data-testid="viewport"] canvas').screenshot();
}

/** Body model picker: in the top bar on wide screens, in the whole-figure inspector on phones. */
export async function chooseBodyModel(page: Page, id: string) {
  const top = page.getByTestId('body-model-select');
  if (await top.isVisible()) {
    await top.selectOption(id);
    return;
  }
  if (!(await page.getByTestId('inspector').isVisible())) await page.getByTestId('inspector-toggle').click();
  await page.getByTestId('select-figure').click();
  await page.getByTestId('figure-body-model').selectOption(id);
}

/** Theme switch (top bar, all screen sizes). */
export async function toggleTheme(page: Page) {
  await page.getByTestId('theme-toggle').click();
}

export async function readJson<T>(page: Page, attr: string): Promise<T> {
  return JSON.parse((await page.getByTestId('viewport').getAttribute(attr)) ?? 'null') as T;
}
