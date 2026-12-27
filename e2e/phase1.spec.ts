import { expect, test, type Page } from '@playwright/test';
import { canvasSnapshot, dragCornerRing, readCamera, viewportCentre, waitForCameraChange, openInspector, setMode, openSettings, closeSettings, startFromRest } from './helpers';

/**
 * Phase 1 acceptance tests: the core posing engine on the real figure.
 * `?e2e` installs read-only hooks that project joints to screen coordinates.
 */

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./?e2e');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  await page.waitForFunction(() => !!window.__akritiE2E);
  return errors;
}

const viewport = (page: Page) => page.getByTestId('viewport');
const pose = async (page: Page) => JSON.parse((await viewport(page).getAttribute('data-pose')) ?? '{}');
const between = (page: Page, a: string, b: string, t: number) =>
  page.evaluate(([a, b, t]) => window.__akritiE2E!.projectBetween(a as string, b as string, t as number)!, [a, b, t] as const);
const joint = (page: Page, id: string) => page.evaluate((id) => window.__akritiE2E!.projectJoint(id)!, id);

test.describe('Phase 1 — posing (desktop)', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop pointer flow');

  test('happy path: select shoulder on the figure, rotate it, bend the elbow and torso, view from another angle', async ({ page }) => {
    const errors = await open(page);
    await startFromRest(page);

    // Select by clicking the actual mesh (skin-weight picking). The view then centres on it.
    const upperArm = await between(page, 'upperArm.L', 'forearm.L', 0.5);
    const framed = await readCamera(page);
    await page.mouse.click(upperArm.x, upperArm.y);
    await expect(viewport(page)).toHaveAttribute('data-selection', 'upperArm.L');
    const centred = await waitForCameraChange(page, framed);
    const shoulder = await page.evaluate(() => window.__akritiE2E!.jointWorld('upperArm.L')!);
    expect(Math.hypot(...centred.target.map((v, i) => v - shoulder[i]!))).toBeLessThan(0.01);
    // Camera mode only marks the part; Edit mode shows its inspector.
    await expect(page.getByTestId('inspector')).toBeHidden();
    await setMode(page, 'edit');
    await expect(page.getByTestId('selected-joint-label')).toHaveText('Left shoulder');

    // Gizmo: in Edit mode the joint's rotation handle sits in the corner panel; drag its ring.
    await setMode(page, 'edit');
    await expect(page.getByTestId('corner-gizmo')).toContainText('Left shoulder');
    const before = await canvasSnapshot(page);
    await dragCornerRing(page);
    await expect.poll(async () => (await pose(page))['upperArm.L']).toBeTruthy();
    await expect.poll(async () => (await canvasSnapshot(page)).equals(before)).toBe(false);

    // The handle can also be drawn on the body. (The shoulder is at the centre of the view,
    // where an edge-on ring covers the free-rotation handle; the rings are what users grab.)
    await openSettings(page, 'view');
    await page.getByTestId('gizmo-placement-body').click();
    await closeSettings(page);
    await expect(page.getByTestId('corner-gizmo')).toHaveCount(0);
    const dragged = (await pose(page))['upperArm.L'];
    const c = await joint(page, 'upperArm.L');
    await page.mouse.move(c.x, c.y - 70);
    await page.mouse.down();
    await page.mouse.move(c.x + 60, c.y - 70, { steps: 12 });
    await page.mouse.up();
    await expect.poll(async () => JSON.stringify((await pose(page))['upperArm.L'])).not.toBe(JSON.stringify(dragged));
    await openSettings(page, 'view');
    await page.getByTestId('gizmo-placement-corner').click();
    await closeSettings(page);

    // Inspector sliders write the same state: lower the arm, bend the elbow, bend the torso.
    await page.getByTestId('axis-z').getByRole('spinbutton').fill('-70');
    await expect.poll(async () => (await pose(page))['upperArm.L'].z).toBe(-70);
    await page.getByTestId('joint-forearm.L').click();
    await page.getByTestId('axis-y').getByRole('spinbutton').fill('90');
    await page.getByTestId('joint-spine2').click();
    await page.getByTestId('axis-x').getByRole('spinbutton').fill('20');
    const posed = await pose(page);
    expect(posed['forearm.L']).toEqual({ x: 0, y: 90, z: 0 });
    expect(posed.spine2).toEqual({ x: 20, y: 0, z: 0 });

    // Another camera angle: the pose must not change.
    const cam = await readCamera(page);
    await page.getByTestId('views-toggle').click();
    await page.getByTestId('view-left').click();
    const left = await waitForCameraChange(page, cam);
    // Looking at the figure's left side (+X), straight along X (framed on what is shown, so the target need not be the origin).
    expect(left.position[0] - left.target[0]).toBeGreaterThan(2);
    expect(Math.abs(left.position[2] - left.target[2])).toBeLessThan(0.05);
    expect(await pose(page)).toEqual(posed);

    expect(errors).toEqual([]);
  });

  test('every named view moves the camera and preserves the pose', async ({ page }) => {
    await open(page);
    await openInspector(page);
    await page.getByTestId('joint-head').click();
    await page.getByTestId('axis-y').getByRole('spinbutton').fill('30');
    const posed = await pose(page);
    for (const view of ['front', 'back', 'right', 'top', 'bottom', 'front-left', 'front-right']) {
      const cam = await readCamera(page);
      await page.getByTestId('views-toggle').click();
      await page.getByTestId(`view-${view}`).click();
      const after = await waitForCameraChange(page, cam);
      if (view === 'top') expect(after.position[1]).toBeGreaterThan(after.target[1] + 2);
      if (view === 'bottom') expect(after.position[1]).toBeLessThan(after.target[1] - 2);
      if (view === 'back') expect(after.position[2]).toBeLessThan(-2);
      expect(await pose(page)).toEqual(posed);
    }
  });

  test('reset joint and reset limb', async ({ page }) => {
    await open(page);
    await startFromRest(page);
    await openInspector(page);
    await page.getByTestId('joint-upperArm.R').click();
    await page.getByTestId('axis-z').getByRole('spinbutton').fill('40');
    await page.getByTestId('joint-forearm.R').click();
    await page.getByTestId('axis-y').getByRole('spinbutton').fill('60');
    await page.getByTestId('reset-joint').click();
    expect(await pose(page)).toEqual({ 'upperArm.R': { x: 0, y: 0, z: 40 } });
    await page.getByTestId('joint-forearm.R').click();
    await page.getByTestId('axis-y').getByRole('spinbutton').fill('60');
    await page.getByTestId('joint-upperArm.R').click();
    await page.getByTestId('reset-limb').click();
    expect(await pose(page)).toEqual({});
  });

  test('limits clamp; turning them off allows extreme poses', async ({ page }) => {
    await open(page);
    await openInspector(page);
    await page.getByTestId('joint-shin.L').click();
    await page.getByTestId('axis-x').getByRole('spinbutton').fill('170');
    expect((await pose(page))['shin.L'].x).toBe(150);
    await openSettings(page, 'view');
    await page.getByTestId('limits-toggle').uncheck();
    await closeSettings(page);
    await page.getByTestId('axis-x').getByRole('spinbutton').fill('170');
    expect((await pose(page))['shin.L'].x).toBe(170);
  });

  test('whole-figure move/rotate does not change joint rotations', async ({ page }) => {
    await open(page);
    await openInspector(page);
    await page.getByTestId('joint-neck').click();
    await page.getByTestId('axis-x').getByRole('spinbutton').fill('15');
    const posed = await pose(page);
    await page.getByTestId('select-figure').click();
    await page.getByTestId('figure-position-x').getByRole('spinbutton').fill('1');
    await page.getByTestId('figure-rotation-y').getByRole('spinbutton').fill('90');
    const t = JSON.parse((await viewport(page).getAttribute('data-figure-transform'))!);
    expect(t).toEqual({ position: [1, 0, 0], rotation: [0, 90, 0] });
    expect(await pose(page)).toEqual(posed);

    // "Front" follows the figure: rotated 90° about Y, its front faces +X.
    const cam = await readCamera(page);
    await page.getByTestId('views-toggle').click();
    await page.getByTestId('view-front').click();
    const front = await waitForCameraChange(page, cam);
    expect(front.position[0] - front.target[0]).toBeGreaterThan(2);
    // Framed on the moved figure (its shown extent: within a few centimetres of where it stands).
    expect(Math.abs(front.target[0] - 1)).toBeLessThan(0.05);
  });

  test('clicking empty space deselects', async ({ page }) => {
    await open(page);
    const p = await between(page, 'thigh.R', 'shin.R', 0.5);
    await page.mouse.click(p.x, p.y);
    await expect(viewport(page)).toHaveAttribute('data-selection', 'thigh.R');
    const { box } = await viewportCentre(page);
    await page.mouse.click(box.x + 40, box.y + box.height / 2);
    await expect(viewport(page)).toHaveAttribute('data-selection', '');
  });
});

test.describe('Phase 1 — posing (touch)', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch flow');

  test('tap selects a joint; in Edit mode one finger never moves the camera', async ({ page, context }) => {
    await open(page);
    const cdp = await context.newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: { x: number; y: number }[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ x: Math.round(p.x), y: Math.round(p.y), id })) });
    const drag = async (from: { x: number; y: number }, dx: number) => {
      await touch('touchStart', [from]);
      for (let i = 1; i <= 10; i++) await touch('touchMove', [{ x: from.x + (i * dx) / 10, y: from.y }]);
      await touch('touchEnd', []);
    };

    const knee = await between(page, 'shin.L', 'foot.L', 0.3);
    const framed = await readCamera(page);
    await page.touchscreen.tap(knee.x, knee.y);
    await expect(viewport(page)).toHaveAttribute('data-selection', 'shin.L');
    await waitForCameraChange(page, framed); // the tapped knee becomes the centre of the view
    await expect(page.getByTestId('inspector')).toBeHidden(); // Camera mode: no inspector

    await setMode(page, 'edit');
    const { box } = await viewportCentre(page);
    const empty = { x: box.x + 30, y: box.y + 120 };
    const cam = await readCamera(page);
    await drag(empty, 150);
    await page.waitForTimeout(400);
    expect(await readCamera(page)).toEqual(cam);

    // Camera mode: the same gesture orbits.
    await setMode(page, 'camera');
    await drag(empty, 150);
    await waitForCameraChange(page, cam);
  });

  test('mobile inspector sliders pose the figure', async ({ page }) => {
    await open(page);
    await openInspector(page);
    await page.getByTestId('joint-upperArm.L').tap();
    await page.getByTestId('axis-z').getByRole('spinbutton').fill('-75');
    expect((await pose(page))['upperArm.L'].z).toBe(-75);
  });
});
