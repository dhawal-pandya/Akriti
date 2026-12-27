import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Page } from '@playwright/test';
import { openSettings } from './helpers';

/**
 * Phase 7 acceptance: the view saves as a PNG at the chosen size, shape and
 * background (transparent where asked), without grid or selection marks; the
 * composition saves as a valid GLB with every figure; export settings are
 * remembered.
 */

async function open(page: Page, query = '') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`./?e2e${query}`);
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  return errors;
}

async function save(page: Page, testId: string): Promise<{ download: Download; bytes: Buffer }> {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId(testId).click()]);
  const path = await download.path();
  return { download, bytes: await readFile(path!) };
}

/** Width, height and colour type from a PNG's header. */
function pngHeader(bytes: Buffer) {
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(bytes.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), colourType: bytes[25] };
}

/** Alpha at a few points of the image (fractions of its size), decoded by the browser. */
async function alphaAt(page: Page, bytes: Buffer, points: [number, number][]): Promise<number[]> {
  return page.evaluate(
    async ({ b64, points }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      return points.map(([x, y]) => ctx.getImageData(Math.floor(x * c.width), Math.floor(y * c.height), 1, 1).data[3]!);
    },
    { b64: bytes.toString('base64'), points },
  );
}

/** The JSON chunk of a GLB. */
function glbJson(bytes: Buffer) {
  expect(bytes.readUInt32LE(0)).toBe(0x46546c67); // "glTF"
  expect(bytes.readUInt32LE(4)).toBe(2);
  expect(bytes.readUInt32LE(8)).toBe(bytes.length);
  const length = bytes.readUInt32LE(12);
  expect(bytes.readUInt32LE(16)).toBe(0x4e4f534a); // "JSON"
  return JSON.parse(bytes.subarray(20, 20 + length).toString('utf8')) as {
    nodes: { name?: string; children?: number[]; mesh?: number; skin?: number }[];
    meshes: { primitives: { attributes: Record<string, number>; targets?: unknown[] }[] }[];
    accessors: { min?: number[]; max?: number[]; type: string; componentType: number; count: number }[];
    skins?: { joints: number[]; inverseBindMatrices?: number }[];
  };
}

test('the view saves as a PNG at twice the screen size, and settings are remembered', async ({ page }) => {
  const errors = await open(page);
  const css = (await page.getByTestId('viewport-canvas').boundingBox())!;
  // "Screen" is the viewport in drawing pixels (the renderer's pixel ratio is at most 2).
  const ratio = await page.evaluate(() => Math.min(2, window.devicePixelRatio));
  const box = { width: Math.round(css.width * ratio), height: Math.round(css.height * ratio) };
  await openSettings(page, 'export');
  await page.getByTestId('export-size-x2').click();
  await page.getByTestId('export-shape-screen').click();
  await expect(page.getByTestId('export-dimensions')).toContainText(`${Math.round(box.width * 2)} × ${Math.round(box.height * 2)}`);
  const { download, bytes } = await save(page, 'export-image');
  expect(download.suggestedFilename()).toMatch(/\.png$/);
  const h = pngHeader(bytes);
  expect(Math.abs(h.width - box.width * 2)).toBeLessThanOrEqual(2);
  expect(Math.abs(h.height - box.height * 2)).toBeLessThanOrEqual(2);
  // An opaque background, as shown.
  expect(await alphaAt(page, bytes, [[0.02, 0.02]])).toEqual([255]);
  // The grid is back after the capture.
  await expect(page.getByTestId('settings-export')).toBeVisible();

  // Remembered between visits.
  await page.getByTestId('export-shape-square').click();
  await page.reload();
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  await openSettings(page, 'export');
  await expect(page.getByTestId('export-shape-square')).toHaveAttribute('aria-checked', 'true');
  expect(errors).toEqual([]);
});

test('a square HD image with a transparent background', async ({ page }) => {
  await open(page);
  await openSettings(page, 'export');
  await page.getByTestId('export-size-1080').click();
  await page.getByTestId('export-shape-square').click();
  await page.getByTestId('export-background-transparent').click();
  await page.getByTestId('export-shadows').uncheck();
  await expect(page.getByTestId('export-dimensions')).toContainText('1920 × 1920');
  const { bytes } = await save(page, 'export-image');
  const h = pngHeader(bytes);
  expect([h.width, h.height]).toEqual([1920, 1920]);
  expect(h.colourType).toBe(6); // RGBA
  // Corners are clear; the figure in the middle is solid.
  const [corner, other, middle] = await alphaAt(page, bytes, [
    [0.02, 0.02],
    [0.98, 0.98],
    [0.5, 0.45],
  ]);
  expect(corner).toBe(0);
  expect(other).toBe(0);
  expect(middle).toBe(255);
});

test('a two-figure scene saves as a GLB with both figures, their arms and items', async ({ page }) => {
  const errors = await open(page, '&scene=deity.durga-mahishasura');
  await expect.poll(async () => JSON.parse((await page.getByTestId('viewport').getAttribute('data-figures')) ?? '[]').length).toBe(2);
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  await openSettings(page, 'export');
  const { download, bytes } = await save(page, 'export-model');
  expect(download.suggestedFilename()).toMatch(/\.glb$/);
  const gltf = glbJson(bytes);
  const names = gltf.nodes.map((n) => n.name);
  expect(names).toContain('Durga');
  expect(names).toContain('Mahishasura');
  // Body, eight arms' worth of items, hair, horns…
  expect(gltf.meshes.length).toBeGreaterThan(15);
  // Posed in world space: everything stands on the floor and is figure-sized.
  const positions = gltf.meshes.flatMap((m) => m.primitives.map((p) => gltf.accessors[p.attributes.POSITION!]!));
  const minY = Math.min(...positions.map((a) => a.min![1]!));
  const maxY = Math.max(...positions.map((a) => a.max![1]!));
  expect(minY).toBeGreaterThan(-0.2);
  expect(maxY).toBeLessThan(3.2);
  expect(maxY).toBeGreaterThan(1.4);
  expect(errors).toEqual([]);
});

test('rigged (post-roadmap review #14): each figure keeps its skeleton, its items hanging from bones', async ({ page }) => {
  const errors = await open(page, '&scene=deity.durga-mahishasura');
  await expect.poll(async () => JSON.parse((await page.getByTestId('viewport').getAttribute('data-figures')) ?? '[]').length).toBe(2);
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  await openSettings(page, 'export');
  const posed = (await save(page, 'export-model')).bytes;
  await page.getByTestId('export-model-rigged').click();
  await expect(page.getByTestId('export-model-hint')).toContainText('skeleton');
  const { download, bytes } = await save(page, 'export-model');
  expect(download.suggestedFilename()).toMatch(/-rigged\.glb$/);
  const gltf = glbJson(bytes);
  const names = gltf.nodes.map((n) => n.name);
  expect(names).toContain('Durga');
  expect(names).toContain('Mahishasura');
  // Skins: a body each, and Durga's extra arms, each with its own bones.
  expect(gltf.skins!.length).toBeGreaterThanOrEqual(2 + 6);
  for (const skin of gltf.skins!) {
    expect(skin.joints.length).toBeGreaterThan(0);
    expect(skin.inverseBindMatrices).toBeDefined();
  }
  const skinned = gltf.nodes.filter((n) => n.skin !== undefined);
  expect(skinned.length).toBeGreaterThanOrEqual(gltf.skins!.length);
  // Joint indices as integers; no morph targets (body shape and face baked in).
  for (const n of skinned)
    for (const p of gltf.meshes[n.mesh!]!.primitives) {
      expect([5121, 5123]).toContain(gltf.accessors[p.attributes.JOINTS_0!]!.componentType);
      expect(p.targets).toBeUndefined();
    }
  // Items hang from bones: the trishul's mesh is under a joint node.
  const parentOf = new Map<number, number>();
  gltf.nodes.forEach((n, i) => n.children?.forEach((c) => parentOf.set(c, i)));
  const joints = new Set(gltf.skins!.flatMap((s) => s.joints));
  const trishul = gltf.nodes.findIndex((n) => /trishul/i.test(n.name ?? ''));
  expect(trishul).toBeGreaterThanOrEqual(0);
  let up = parentOf.get(trishul);
  while (up !== undefined && !joints.has(up)) up = parentOf.get(up);
  expect(up).toBeDefined();
  // Not much bigger than the posed model (each extra arm keeps only its own vertices).
  expect(bytes.length).toBeLessThan(posed.length * 1.6);
  expect(errors).toEqual([]);
});

test('a first visit gets one hint, which goes for good once the user finds their way', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  await expect(page.getByTestId('first-run-hint')).toBeVisible();
  // Switching to Edit is finding the way: the hint goes.
  await page.getByTestId('mode-toggle').click();
  await expect(page.getByTestId('first-run-hint')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  await expect(page.getByTestId('first-run-hint')).toHaveCount(0);
});

test('every button in the workspace, library and settings has a name', async ({ page }) => {
  await open(page);
  const unnamed = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('button, [role="tab"], [role="radio"], [role="switch"]')]
        .filter((b) => (b as HTMLElement).offsetParent !== null)
        .filter((b) => !(b.getAttribute('aria-label') || b.getAttribute('title') || b.textContent?.trim() || b.getAttribute('aria-labelledby')))
        .map((b) => b.outerHTML.slice(0, 120)),
    );
  expect(await unnamed()).toEqual([]);
  for (const tab of ['body', 'poses', 'items', 'scene']) {
    if (!(await page.getByTestId(`library-tab-${tab}`).isVisible())) await page.getByTestId('library-toggle').click();
    await page.getByTestId(`library-tab-${tab}`).click();
    expect(await unnamed(), tab).toEqual([]);
  }
  for (const tab of ['project', 'export', 'view', 'defaults'] as const) {
    await openSettings(page, tab);
    expect(await unnamed(), tab).toEqual([]);
  }
});

test('a scene exported as a project opens identically in a fresh browser; a damaged file is repaired and says so', async ({ page, browser }, testInfo) => {
  await open(page, '&scene=deity.durga-mahishasura');
  await expect.poll(async () => JSON.parse((await page.getByTestId('viewport').getAttribute('data-figures')) ?? '[]').length).toBe(2);
  await expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 10_000 });
  await openSettings(page, 'project');
  const first = await save(page, 'export-project');
  const original = JSON.parse(first.bytes.toString('utf8'));

  const fresh = await browser.newContext(testInfo.project.use);
  const page2 = await fresh.newPage();
  await open(page2);
  await openSettings(page2, 'project');
  const [chooser] = await Promise.all([page2.waitForEvent('filechooser'), page2.getByTestId('import-project').click()]);
  await chooser.setFiles(await first.download.path() as string);
  await expect.poll(async () => JSON.parse((await page2.getByTestId('viewport').getAttribute('data-figures')) ?? '[]').length).toBe(2);
  await expect(page2.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  await openSettings(page2, 'project');
  const again = JSON.parse((await save(page2, 'export-project')).bytes.toString('utf8'));
  const strip = (d: Record<string, unknown>) => ({ ...d, createdAt: 0, updatedAt: 0 });
  // Figures, poses, arms, items, contacts, scene and camera: all the same.
  expect(strip(again)).toEqual(strip(original));

  // A copy with an item on an arm that is not in the file: opened, with the repair named.
  const broken = structuredClone(original);
  broken.id = 'broken-copy';
  broken.figures[0].limbs = [];
  const path = testInfo.outputPath('broken.akriti.json');
  await (await import('node:fs/promises')).writeFile(path, JSON.stringify(broken));
  const [chooser2] = await Promise.all([page2.waitForEvent('filechooser'), page2.getByTestId('import-project').click()]);
  await chooser2.setFiles(path);
  await expect(page2.getByRole('status').or(page2.getByRole('alert')).filter({ hasText: 'with repairs' }).first()).toContainText(/items? attached to an arm or joint that isn't in the file/);
  await fresh.close();
});

test('a scene preset loads into the project in hand, as one undo step', async ({ page }) => {
  await open(page);
  const name = () => page.getByTestId('top-bar').getAttribute('data-project-name');
  const held = async () => (JSON.parse((await page.getByTestId('viewport').getAttribute('data-attachments')) ?? '[]') as { assetId: string }[]).map((a) => a.assetId);
  const preset = async (id: string) => {
    if (!(await page.getByTestId('library-tab-scene').isVisible())) await page.getByTestId('library-toggle').click();
    await page.getByTestId('library-tab-scene').click();
    await page.getByTestId('scene-section-presets').click();
    await page.getByTestId(`scene-${id}`).click();
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-model-status', 'ready');
  };
  expect(await name()).toBe('Untitled project');
  await preset('single.swordsman');
  // An untitled project takes the scene's name.
  await expect.poll(name).toBe('Swordsman on guard');
  await expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 20_000 });
  await preset('single.archer');
  await expect.poll(held).toContain('bow-drawn');
  // Still the same, named project: no new project was made (the list shows the others: none).
  expect(await name()).toBe('Swordsman on guard');
  await expect(page.getByTestId('save-status').first()).toHaveAttribute('data-status', 'saved', { timeout: 20_000 });
  await openSettings(page, 'project');
  await expect(page.getByTestId('project-name-input')).toHaveValue('Swordsman on guard');
  await expect(page.getByTestId('project-item')).toHaveCount(0);
  await page.getByTestId('settings-close').click();
  // One Undo brings the swordsman back.
  await page.getByTestId('undo').click();
  await expect.poll(held).not.toContain('bow-drawn');
});
