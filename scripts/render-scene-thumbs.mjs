/**
 * Starter-scene thumbnails (Phase 6.5): opens every scene template, waits for
 * its contacts to be made, and renders its own camera view into
 * public/thumbs/scenes/<id>.webp (200×200, shown square).
 *
 * Needs a running dev server:   npx vite --port 5173
 * Then:   node scripts/render-scene-thumbs.mjs [baseUrl] [id,id,…]
 * Re-run when a template, a pose it uses or the bodies change.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const base = process.argv[2] ?? 'http://127.0.0.1:5173/';
const only = process.argv[3]?.split(',');
const out = 'public/thumbs/scenes';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
// Wide enough that the 3D view is landscape, as the pieces are framed.
const ctx = await browser.newContext({ viewport: { width: 1400, height: 800 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.error('PAGEERROR', e.message));
await page.goto(`${base}?e2e`);
await page.waitForSelector('[data-model-status="ready"]');
const ids = only ?? (await page.evaluate(async () => {
  const entry = performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('/src/data/scenes/sceneTemplates.ts'));
  const mod = await import(entry ?? '/src/data/scenes/sceneTemplates.ts');
  return mod.PRESET_SCENES.map((t) => t.id);
}));

let n = 0;
for (const id of ids) {
  const p = await ctx.newPage();
  await p.goto(`${base}?e2e&scene=${id}`);
  await p.waitForSelector('[data-model-status="ready"]', { timeout: 180_000 });
  // Only the 3D view: no grid, no floating controls over it.
  await p.addStyleTag({ content: '[data-testid="viewport"] *:not(canvas):not(:has(canvas)) { visibility: hidden !important; }' });
  await p.evaluate(async () => {
    const entry = performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('/src/store/workspaceStore.ts'));
    if (entry) (await import(entry)).useWorkspaceStore.getState().setShowGrid(false);
  });
  // Every figure loads, then the keeper makes the contacts and hair settles.
  await p.waitForFunction(() => !document.body.textContent?.includes('Loading figure'), null, { timeout: 60_000 });
  await p.waitForTimeout(4000);
  // A set's forest is slow to draw in software rendering.
  const shot = await p.getByTestId('viewport').screenshot({ timeout: 180_000 });
  // Trim to the figures (the background is one flat colour), then centre them in a square. A set
  // fills the view and trims to nothing: the whole picture, on the studio's dark grey.
  const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
  const flat = { r: data[0], g: data[1], b: data[2] };
  const trimmed = await sharp(shot).trim({ background: flat, threshold: 12 }).toBuffer({ resolveWithObject: true });
  const filled = trimmed.info.width >= info.width - 4 && trimmed.info.height >= info.height - 4;
  const background = filled ? { r: 31, g: 30, b: 29 } : flat;
  await sharp(trimmed.data)
    .resize(184, 184, { fit: 'contain', background })
    .extend({ top: 8, bottom: 8, left: 8, right: 8, background })
    .webp({ quality: 80 })
    .toFile(`${out}/${id}.webp`);
  await p.close();
  n++;
  console.log(id);
}
await browser.close();
console.log(`${n} scene thumbnails written to ${out}`);
