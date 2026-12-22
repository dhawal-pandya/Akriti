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
const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.error('PAGEERROR', e.message));
await page.goto(`${base}?e2e`);
await page.waitForSelector('[data-model-status="ready"]');
const ids = only ?? (await page.evaluate(async () => {
  const entry = performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('/src/data/scenes/sceneTemplates.ts'));
  const mod = await import(entry ?? '/src/data/scenes/sceneTemplates.ts');
  return mod.SCENE_TEMPLATES.map((t) => t.id);
}));

let n = 0;
for (const id of ids) {
  const p = await ctx.newPage();
  await p.goto(`${base}?e2e&scene=${id}`);
  await p.waitForSelector('[data-model-status="ready"]');
  // Only the 3D view: no grid, no floating controls over it.
  await p.addStyleTag({ content: '[data-testid="viewport"] *:not(canvas):not(:has(canvas)) { visibility: hidden !important; }' });
  await p.evaluate(async () => {
    const entry = performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('/src/store/workspaceStore.ts'));
    if (entry) (await import(entry)).useWorkspaceStore.getState().setShowGrid(false);
  });
  // Every figure loads, then the keeper makes the contacts and hair settles.
  await p.waitForFunction(() => !document.body.textContent?.includes('Loading figure'), null, { timeout: 60_000 });
  await p.waitForTimeout(4000);
  const shot = await p.getByTestId('viewport').screenshot();
  // Trim to the figures (the background is one flat colour), then centre them in a square.
  const { data } = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
  const background = { r: data[0], g: data[1], b: data[2] };
  const trimmed = await sharp(shot).trim({ background, threshold: 12 }).toBuffer();
  await sharp(trimmed)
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
