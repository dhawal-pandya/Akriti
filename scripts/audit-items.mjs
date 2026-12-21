/**
 * Item audit (Phase 5): renders every catalogue item on every body model —
 * front, side, a close-up of where it sits and a ¾ close-up — into one sheet
 * per item (rows = bodies). Held items are shown in the right hand, posed
 * for how the item is held (Grip, Cupped palm-up, or Abhaya for the chakra).
 *
 * Needs a running dev server:   npx vite --port 5173
 * Then:   node scripts/audit-items.mjs [outDir] [filter,filter] [baseUrl]
 */
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const out = process.argv[2] ?? 'audit-items';
const filter = process.argv[3] ?? '';
const base = process.argv[4] ?? 'http://127.0.0.1:5173/';
const BODIES = ['ubc-male', 'ubc-female'];
const FOCUS = { head: 'head', chest: 'spine3', hand: 'hand.R' };
const TILE = 360;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 1100 } });
page.on('pageerror', (e) => console.error('PAGEERROR', e.message));
await page.goto(`${base}?e2e`);
await page.waitForSelector('[data-model-status="ready"]');
await page.getByTestId('library-toggle').click();
await page.getByTestId('library-tab-items').click();
const assets = await page.locator('[data-testid^="asset-"]').evaluateAll((els) => els.map((e) => e.dataset.testid.slice(6)));

const shots = {};
for (const body of BODIES) {
  await page.getByTestId('library-tab-poses').click();
  await page.getByTestId('body-model-select').selectOption(body);
  await page.waitForSelector('[data-model-status="ready"]');
  await page.getByTestId('pose-category-basic').click();
  await page.getByTestId('preset-basic.relaxed-standing').click();
  await page.getByTestId('library-tab-items').click();
  for (const id of assets) {
    if (filter && !filter.split(',').some((f) => id.includes(f))) continue;
    while (await page.getByTestId('item-remove-0').count()) await page.getByTestId('item-remove-0').click();
    const hold = await page.getByTestId(`asset-${id}`).getAttribute('data-hold');
    if (hold) {
      // The right hand in the shape this item is held with, arm placed: Grip
      // (forearm forward, shaft upright), Cupped (palm up) or Abhaya (raised).
      await page.getByTestId('library-tab-mudras').click();
      await page.getByTestId('mudra-target-hand').selectOption({ index: 1 });
      await page.getByTestId('library-mudra-place-arm').check();
      await page.getByTestId(`library-mudra-${{ grip: 'grip', open: 'cupped', none: 'abhaya' }[hold]}`).click();
      await page.getByTestId('library-tab-items').click();
    }
    await page.getByTestId(`asset-${id}`).click();
    await page.evaluate(() => document.activeElement?.blur());
    const mount = await page.evaluate((assetId) => {
      const sel = document.querySelector('[data-testid="item-target"]');
      return sel ? sel.options[sel.selectedIndex].textContent : '';
    }, id);
    const focus = /wrist|hand/i.test(mount) ? FOCUS.hand : /chest/i.test(mount) ? FOCUS.chest : FOCUS.head;
    const near = focus === 'spine3' ? 1.1 : focus === 'head' ? 0.85 : 0.75;
    // Head items: aim at the top of the head, where they sit.
    const shift = focus === 'head' ? [0, 0.1, 0] : [0, 0, 0];
    const views = [
      ['spine1', [0, 0.2, 3.4]],
      ['spine1', [-3.4, 0.2, 0.3]],
      [focus, [0, 0.05, near]],
      focus === 'hand.R' ? [focus, [-near * 0.9, near * 0.3, near * 0.3]] : focus === 'head' ? [focus, [-near * 0.7, near * 0.2, -near * 0.7]] : [focus, [-near * 0.75, near * 0.25, near * 0.6]],
    ];
    const tiles = [];
    for (const [joint, offset] of views) {
      await page.evaluate(([j, o, sh]) => window.__akritiE2E.lookAtJoint(j, o, sh), [joint, offset, joint === focus ? shift : [0, 0, 0]]);
      await page.waitForTimeout(400);
      tiles.push(await sharp(await page.getByTestId('viewport').screenshot()).resize(TILE, TILE, { fit: 'cover' }).toBuffer());
    }
    (shots[id] ??= {})[body] = tiles;
    if (await page.getByText('The 3D renderer stopped responding.').isVisible()) console.error(`WEBGL CONTEXT LOST after ${id} on ${body}`);
  }
}
for (const [id, byBody] of Object.entries(shots)) {
  const tiles = BODIES.flatMap((b) => byBody[b] ?? []);
  await sharp({ create: { width: TILE * 4, height: TILE * BODIES.length, channels: 3, background: '#000' } })
    .composite(tiles.map((input, i) => ({ input, left: (i % 4) * TILE, top: Math.floor(i / 4) * TILE })))
    .png()
    .toFile(`${out}/${id}.png`);
}
console.log(`${Object.keys(shots).length} items → ${out}`);
await browser.close();
