/**
 * Body-type thumbnails (Phase 5.5): renders every built-in body type on both
 * base bodies, standing relaxed, front view, into public/thumbs/bodies/
 * <masculine|feminine>-<type>.webp (72×108, shown at 36×54).
 *
 * Needs a running dev server:   npx vite --port 5173
 * Then:   node scripts/render-body-thumbs.mjs [baseUrl] [type,type,…]
 * Re-run when a body type's values or the base bodies change (only the types
 * named, when given). The figure is set up through the stores, not the panels.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const base = process.argv[2] ?? 'http://127.0.0.1:5173/';
const only = process.argv[3]?.split(',').filter(Boolean);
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
// The first load after a change compiles the app on the dev server: give it time.
await page.waitForSelector('[data-model-status="ready"]', { timeout: 120_000 });
// Only the 3D view: hide the floating controls over it.
await page.addStyleTag({ content: '[data-testid="viewport"] *:not(canvas):not(:has(canvas)) { visibility: hidden !important; }' });
/** Runs a function of the app's modules in the page (by their dev-server paths). */
const inApp = (fn, arg) =>
  page.evaluate(
    async ([src, arg]) => {
      const mod = (p) => import(performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes(p)) ?? p);
      return new Function('mod', 'arg', `return (${src})(mod, arg)`)(mod, arg);
    },
    [fn.toString(), arg],
  );
const types = await inApp(async (mod) => (await mod('/src/data/bodies/bodyTypes.ts')).BODY_TYPES.map((t) => [t.id, t.gender ?? null]));
let n = 0;
for (const [body, gender] of BODIES) {
  // Bald, in plain grey clay (no skin colour), standing relaxed, no grid: the type's shape alone.
  await inApp(async (mod, body) => {
    const a = await mod('/src/features/accessories/attachmentActions.ts');
    a.switchBodyModel(body);
    await new Promise((r) => setTimeout(r, 4000));
    a.removeHair();
    (await mod('/src/store/figureStore.ts')).useFigureStore.getState().setSkin(null);
    const w = (await mod('/src/store/workspaceStore.ts')).useWorkspaceStore.getState();
    w.setShowGrid(false);
    w.setMaterialMode('clay');
  }, body);
  await page.waitForSelector('[data-model-status="ready"]');
  // A first reshape on a fresh body is drawn late: warm the shape engine up before the first picture.
  await inApp(async (mod) => {
    (await mod('/src/features/figures/shapeActions.ts')).applyBodyType('lean');
    await new Promise((r) => setTimeout(r, 4000));
  });
  // A type for one body only is drawn on that body only.
  for (const t of types.filter(([id, g]) => (!only || only.includes(id)) && (!g || g === gender)).map(([id]) => id)) {
    await inApp(async (mod, t) => {
      const s = await mod('/src/features/figures/shapeActions.ts');
      if (t === 'superhero') s.resetShape();
      else s.applyBodyType(t);
      // Until the reshaped body is drawn (its key carries the shape).
      for (let i = 0; i < 60 && (window.__akritiE2E.body()?.key.includes('~') ?? false) === (t === 'superhero'); i++) await new Promise((r) => setTimeout(r, 250));
      await new Promise((r) => setTimeout(r, 1500));
      const c = await mod('/src/features/posing/contactActions.ts');
      const p = await mod('/src/data/presets/poses.ts');
      c.applyPreset(p.POSE_PRESET_MAP.get('basic.relaxed-standing'));
    }, t);
    await page.waitForTimeout(1500);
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
