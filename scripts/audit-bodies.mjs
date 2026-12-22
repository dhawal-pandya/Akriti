/**
 * Body-type audit (Phase 5.5): every pose preset on every built-in body type
 * of both bodies, wearing a crown, jata, a rudraksha mala and holding a
 * trishul, front and ¾ views. One contact sheet per body and type: rows of
 * presets, two tiles each. Look for contacts that fail to meet, items in the
 * skin, folded skin and feet off the floor.
 *
 * Needs a running dev server:   npx vite --port 5173
 * Then:   node scripts/audit-bodies.mjs [outDir] [typeFilter] [baseUrl]
 * Output: <outDir>/<gender>-<type>.png
 */
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const out = process.argv[2] ?? 'audit-bodies';
const typeFilter = process.argv[3] ?? '';
const base = process.argv[4] ?? 'http://127.0.0.1:5173/';
const BODIES = [
  ['ubc-male', 'masculine'],
  ['ubc-female', 'feminine'],
];
const ITEMS = ['crown-mukut', 'hair-jata', 'rudraksha-mala', 'trishul'];
const VIEWS = [
  [0, 0.15, 3.4],
  [-2.4, 0.6, 2.4],
];
const TILE = 200;
const PER_ROW = 6; // presets per sheet row (each two tiles wide)
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1300, height: 1000 } });
page.on('pageerror', (e) => console.error('PAGEERROR', e.message));
await page.goto(`${base}?e2e`);
await page.waitForSelector('[data-model-status="ready"]');
await page.getByTestId('grid-toggle').click();
await page.addStyleTag({ content: '[data-testid="viewport"] *:not(canvas):not(:has(canvas)) { visibility: hidden !important; }' });
await page.getByTestId('library-toggle').click();
await page.getByTestId('library-tab-items').click();
for (const id of ITEMS) await page.getByTestId(`asset-${id}`).click();
await page.getByTestId('library-tab-poses').click();
const cats = await page.locator('[data-testid^="pose-category-"]').evaluateAll((els) => els.map((e) => e.dataset.testid.slice(14)));
const presets = [];
for (const c of cats) {
  await page.getByTestId(`pose-category-${c}`).click();
  for (const id of await page.locator('[data-testid^="preset-"]').evaluateAll((els) => els.map((e) => e.dataset.testid.slice(7)))) presets.push([c, id]);
}

for (const [body, gender] of BODIES) {
  await page.getByTestId('body-model-select').selectOption(body);
  await page.waitForSelector('[data-model-status="ready"]');
  await page.getByTestId('library-tab-body').click();
  const types = await page.locator('[data-testid^="body-type-"]').evaluateAll((els) => els.map((e) => e.dataset.testid.slice(10)));
  for (const t of types) {
    if (typeFilter && !typeFilter.split(',').includes(t)) continue;
    await page.getByTestId('library-tab-body').click();
    await page.getByTestId(`body-type-${t}`).click();
    await page.waitForTimeout(2500); // fits re-measured in the worker
    await page.getByTestId('library-tab-poses').click();
    const tiles = [];
    for (const [c, id] of presets) {
      await page.getByTestId(`pose-category-${c}`).click();
      await page.getByTestId(`preset-${id}`).click();
      await page.waitForTimeout(150);
      for (const offset of VIEWS) {
        await page.evaluate((o) => window.__akritiE2E.lookAtJoint('spine1', o), offset);
        await page.waitForTimeout(400);
        tiles.push(await sharp(await page.getByTestId('viewport').screenshot()).resize(TILE, Math.round(TILE * 1.4), { fit: 'cover' }).toBuffer());
      }
    }
    const cols = PER_ROW * VIEWS.length;
    const h = Math.round(TILE * 1.4);
    await sharp({ create: { width: TILE * cols, height: h * Math.ceil(tiles.length / cols), channels: 3, background: '#000' } })
      .composite(tiles.map((input, i) => ({ input, left: (i % cols) * TILE, top: Math.floor(i / cols) * h })))
      .png()
      .toFile(`${out}/${gender}-${t}.png`);
    console.log(`${gender}-${t}: ${presets.length} presets`);
  }
}
await browser.close();
