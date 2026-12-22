/**
 * Body-type thumbnails (Phase 5.5): renders every built-in body type on both
 * base bodies, standing relaxed, front view, into public/thumbs/bodies/
 * <masculine|feminine>-<type>.webp (72×108, shown at 36×54).
 *
 * Needs a running dev server:   npx vite --port 5173
 * Then:   node scripts/render-body-thumbs.mjs [baseUrl]
 * Re-run when a body type's values or the base bodies change.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const base = process.argv[2] ?? 'http://127.0.0.1:5173/';
const out = 'public/thumbs/bodies';
const BODIES = [
  ['ubc-male', 'masculine'],
  ['ubc-female', 'feminine'],
];
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
page.on('pageerror', (e) => console.error('PAGEERROR', e.message));
await page.goto(`${base}?e2e`);
await page.waitForSelector('[data-model-status="ready"]');
await page.getByTestId('grid-toggle').click();
// Only the 3D view: hide the floating controls over it.
await page.addStyleTag({ content: '[data-testid="viewport"] *:not(canvas):not(:has(canvas)) { visibility: hidden !important; }' });
await page.getByTestId('library-toggle').click();
let n = 0;
for (const [body, gender] of BODIES) {
  await page.getByTestId('body-model-select').selectOption(body);
  await page.waitForSelector('[data-model-status="ready"]');
  await page.getByTestId('library-tab-poses').click();
  await page.getByTestId('pose-category-basic').click();
  await page.getByTestId('preset-basic.relaxed-standing').click();
  await page.getByTestId('library-tab-body').click();
  const types = await page.locator('[data-testid^="body-type-"]').evaluateAll((els) => els.map((e) => e.dataset.testid.slice(10)));
  for (const t of types) {
    await page.getByTestId(`body-type-${t}`).click();
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__akritiE2E.lookAtJoint('spine1', [0, -0.1, 3.7]));
    await page.waitForTimeout(600);
    const vp = page.getByTestId('viewport');
    const box = await vp.boundingBox();
    const h = Math.round(box.height * 0.94);
    const w = Math.round(h * (2 / 3));
    const shot = await page.screenshot({ clip: { x: box.x + (box.width - w) / 2, y: box.y + box.height * 0.055, width: w, height: h } });
    await sharp(shot).resize(72, 108).webp({ quality: 82 }).toFile(`${out}/${gender}-${t}.webp`);
    n++;
  }
}
console.log(`${n} thumbnails → ${out}`);
await browser.close();
