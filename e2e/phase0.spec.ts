import { expect, test } from '@playwright/test';
import { canvasSnapshot, distance, openApp, readCamera, viewportCentre, waitForCameraChange } from './helpers';

/**
 * Phase 0 acceptance tests (docs/TESTING.md). Run against a production build
 * served under the /akriti/ subpath, as on GitHub Pages.
 */

test.describe('Phase 0 — foundation', () => {
  test('loads the human model under a repository subpath with no errors', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (r) => {
      const url = new URL(r.url());
      // blob: URLs are in-memory (GLTFLoader decodes embedded textures through them).
      if (url.protocol === 'http:' || url.protocol === 'https:') requests.push(url.pathname);
    });

    const errors = await openApp(page);

    await expect(page.getByRole('heading', { name: /Akriti/ })).toBeVisible();
    await expect(page.locator('[data-testid="viewport"] canvas')).toBeVisible();
    expect(errors).toEqual([]);

    // Every same-origin request stays under the subpath (no root-relative leaks).
    expect(requests.length).toBeGreaterThan(0);
    for (const path of requests) expect(path.startsWith('/akriti/'), path).toBe(true);
    expect(requests.some((p) => p.endsWith('/models/ubc-male.glb'))).toBe(true);
  });

  test('makes no requests to any other origin (no backend / runtime API)', async ({ page }) => {
    const foreign: string[] = [];
    page.on('request', (r) => {
      const url = new URL(r.url());
      if (url.protocol.startsWith('http') && url.host !== 'localhost:4173') foreign.push(r.url());
    });
    await openApp(page);
    await page.getByTestId('body-model-select').selectOption('ubc-female');
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    expect(foreign).toEqual([]);
  });

  test('exposes and maps the skeleton in the rig inspector', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('inspector-toggle').click();
    await expect(page.getByTestId('rig-total-bones')).toHaveText('65');
    await expect(page.getByTestId('rig-mapped-joints')).toHaveText('53');
    await expect(page.getByTestId('rig-missing-required')).toHaveText('none');
  });

  test('applies a state-driven pose that visibly deforms the figure, and resets it', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('inspector-toggle').click();
    const rest = await canvasSnapshot(page);

    await page.getByTestId('rig-check-toggle').click();
    await expect(page.getByTestId('rig-check-toggle')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await canvasSnapshot(page)).equals(rest)).toBe(false);

    await page.getByTestId('rig-check-toggle').click();
    await expect(page.getByTestId('rig-check-toggle')).toHaveAttribute('aria-pressed', 'false');
  });

  test('switches between body models', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('body-model-select').selectOption('ubc-female');
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
    await page.getByTestId('inspector-toggle').click();
    await expect(page.getByTestId('rig-missing-required')).toHaveText('none');
  });

  test('toggles theme and persists it across reloads', async ({ page }) => {
    await openApp(page);
    const html = page.locator('html');
    const wasDark = ((await html.getAttribute('class')) ?? '').includes('dark');
    await page.getByTestId('theme-toggle').click();
    await expect(html).toHaveClass(wasDark ? /^(?!.*dark)/ : /dark/);
    await page.reload();
    await expect(html).toHaveClass(wasDark ? /^(?!.*dark)/ : /dark/);
  });
});

test.describe('Phase 0 — camera (mouse)', () => {
  test.skip(({ isMobile }) => isMobile, 'mouse gestures are desktop-only');

  test('orbits, zooms and pans, and reset restores the framed view', async ({ page }) => {
    await openApp(page);
    const initial = await readCamera(page);
    const { x, y } = await viewportCentre(page);

    // Orbit: left-drag.
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 220, y + 40, { steps: 12 });
    await page.mouse.up();
    const orbited = await waitForCameraChange(page, initial);
    expect(orbited.target).toEqual(initial.target);
    expect(distance(orbited)).toBeCloseTo(distance(initial), 1);

    // Zoom: wheel.
    await page.mouse.move(x, y);
    // OrbitControls zooms a fixed ×0.95 per wheel notch, whatever the delta.
    for (let i = 0; i < 3; i++) {
      await page.mouse.wheel(0, -100);
      await page.waitForTimeout(30);
    }
    // Three notches ≈ ×0.857; poll until the settled state reflects all of them.
    await expect.poll(async () => distance(await readCamera(page))).toBeLessThan(distance(orbited) * 0.88);
    const zoomed = await readCamera(page);

    // Pan: right-drag moves the target.
    await page.mouse.move(x, y);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(x + 120, y + 60, { steps: 10 });
    await page.mouse.up({ button: 'right' });
    const panned = await waitForCameraChange(page, zoomed);
    expect(panned.target).not.toEqual(zoomed.target);

    await page.getByTestId('camera-reset').click();
    await expect.poll(async () => readCamera(page)).toEqual(initial);
  });
});

test.describe('Phase 0 — camera (touch)', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch gestures are tested on the mobile project');

  test('one-finger drag orbits; two-finger pinch zooms', async ({ page, context }) => {
    await openApp(page);
    const cdp = await context.newCDPSession(page);
    const initial = await readCamera(page);
    const { x, y } = await viewportCentre(page);

    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map((p, id) => ({ x: Math.round(p.x), y: Math.round(p.y), id })),
      });

    // One finger: orbit.
    await touch('touchStart', [{ x, y }]);
    for (let i = 1; i <= 10; i++) await touch('touchMove', [{ x: x + i * 15, y }]);
    await touch('touchEnd', []);
    const orbited = await waitForCameraChange(page, initial);
    expect(distance(orbited)).toBeCloseTo(distance(initial), 1);
    expect(orbited.target).toEqual(initial.target);

    // Two fingers spreading apart: zoom in.
    await touch('touchStart', [
      { x: x - 30, y },
      { x: x + 30, y },
    ]);
    for (let i = 1; i <= 10; i++) {
      await touch('touchMove', [
        { x: x - 30 - i * 10, y },
        { x: x + 30 + i * 10, y },
      ]);
    }
    await touch('touchEnd', []);
    const pinched = await waitForCameraChange(page, orbited);
    expect(distance(pinched)).toBeLessThan(distance(orbited) * 0.9);
  });

  test('frames the whole figure in portrait (inspector opens as a bottom sheet)', async ({ page }) => {
    await openApp(page);
    const viewport = page.viewportSize()!;
    expect(viewport.height).toBeGreaterThan(viewport.width);
    await page.getByTestId('inspector-toggle').click();
    const sheet = await page.getByTestId('rig-inspector').boundingBox();
    expect(sheet).not.toBeNull();
    expect(sheet!.width).toBeGreaterThanOrEqual(viewport.width - 1);
    expect(sheet!.y + sheet!.height).toBeGreaterThanOrEqual(viewport.height - 1);
  });
});

test.describe('Phase 0 — resilience', () => {
  test('keeps the shell usable when WebGL is unavailable', async ({ page }) => {
    await page.addInitScript(() => {
      // getContext is heavily overloaded; treat it as a plain function for the shim.
      type AnyGetContext = (this: HTMLCanvasElement, type: string, ...rest: unknown[]) => unknown;
      const proto = HTMLCanvasElement.prototype as unknown as { getContext: AnyGetContext };
      const original = proto.getContext;
      proto.getContext = function (type, ...rest) {
        if (type.includes('webgl')) return null;
        return original.call(this, type, ...rest);
      };
    });
    await page.goto('./');
    await expect(page.getByTestId('renderer-unavailable')).toBeVisible();
    await page.getByTestId('theme-toggle').click();
    await page.getByTestId('inspector-toggle').click();
    await expect(page.getByTestId('rig-inspector')).toBeVisible();
  });

  test('shows a readable error if the model file is missing', async ({ page }) => {
    await page.route('**/models/ubc-male.glb', (route) => route.fulfill({ status: 404, body: 'not found' }));
    await page.goto('./');
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'error');
    await expect(page.getByRole('alert')).toContainText('could not be loaded');
    // Choosing another model recovers.
    await page.getByTestId('body-model-select').selectOption('ubc-female');
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  });
});
