/**
 * Preset audit (Phase 3.5): renders every pose preset on every body model
 * from front, side and ¾ views into one contact sheet per preset, and records
 * measurements that reveal common errors (palms apart in namaste, feet off
 * the floor…).
 *
 * Needs a running dev server:   npx vite --port 5173
 * Then:   node scripts/audit-presets.mjs [outDir] [filter] [baseUrl]
 * Output: <outDir>/<preset>.png (rows = bodies) and <outDir>/metrics.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const out = process.argv[2] ?? 'audit-out';
const filter = process.argv[3] ?? '';
const base = process.argv[4] ?? 'http://127.0.0.1:5173/';
const BODIES = ['ubc-male', 'ubc-female'];
// [label, joint to look at, camera offset in metres (+X = figure's left, +Z = front)]
const VIEWS = [
  ['front', 'spine1', [0, 0.15, 3.6]],
  ['left', 'spine1', [3.6, 0.15, 0]],
  ['front-right', 'spine1', [-2.5, 0.6, 2.5]],
  ['hand L', 'hand.L', [0.25, 0.1, 0.55]],
  ['hand R', 'hand.R', [-0.25, 0.1, 0.55]],
];
const TILE = 360;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 1100 } });
page.on('pageerror', (e) => console.error('PAGEERROR', e.message));
await page.goto(`${base}?e2e`);
await page.waitForSelector('[data-model-status="ready"]');
await page.getByTestId('library-toggle').click();
const cats = await page.locator('[data-testid^="pose-category-"]').evaluateAll((els) => els.map((e) => e.dataset.testid.slice(14)));

const shots = {};
const metrics = {};
for (const body of BODIES) {
  await page.getByTestId('body-model-select').selectOption(body);
  await page.waitForSelector('[data-model-status="ready"]');
  await page.waitForTimeout(500);
  for (const c of cats) {
    await page.getByTestId(`pose-category-${c}`).click();
    const ids = await page.locator('[data-testid^="preset-"]').evaluateAll((els) => els.map((e) => e.dataset.testid.slice(7)));
    for (const id of ids) {
      if (filter && !filter.split(',').some((f) => id.includes(f))) continue;
      await page.getByTestId(`preset-${id}`).click();
      await page.waitForTimeout(150);
      (metrics[id] ??= {})[body] = await page.evaluate(() => {
        const h = window.__akritiE2E;
        const p = (k) => h.jointWorld(k);
        const d = (a, b) => {
          const x = p(a);
          const y = p(b);
          return +Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]).toFixed(3);
        };
        const r = (v) => +v.toFixed(3);
        return {
          wrists: d('hand.L', 'hand.R'),
          fingertips: d('middle3.L', 'middle3.R'),
          handLY: r(p('hand.L')[1]),
          handRY: r(p('hand.R')[1]),
          footLY: r(p('foot.L')[1]),
          footRY: r(p('foot.R')[1]),
          toesLY: r(p('toes.L')[1]),
          toesRY: r(p('toes.R')[1]),
          knees: d('shin.L', 'shin.R'),
          ankles: d('foot.L', 'foot.R'),
        };
      });
      const views = [];
      for (const [, joint, offset] of VIEWS) {
        await page.evaluate(([j, o]) => window.__akritiE2E.lookAtJoint(j, o), [joint, offset]);
        await page.waitForTimeout(450);
        views.push(await sharp(await page.getByTestId('viewport').screenshot()).resize(TILE, TILE, { fit: 'cover' }).toBuffer());
      }
      (shots[id] ??= {})[body] = views;
    }
  }
}
for (const [id, byBody] of Object.entries(shots)) {
  const tiles = BODIES.flatMap((b) => byBody[b] ?? []);
  await sharp({ create: { width: TILE * VIEWS.length, height: TILE * BODIES.length, channels: 3, background: '#000' } })
    .composite(tiles.map((input, i) => ({ input, left: (i % VIEWS.length) * TILE, top: Math.floor(i / VIEWS.length) * TILE })))
    .png()
    .toFile(`${out}/${id}.png`);
}
writeFileSync(`${out}/metrics.json`, JSON.stringify(metrics, null, 1));
console.log(`${Object.keys(shots).length} presets → ${out}`);
await browser.close();
