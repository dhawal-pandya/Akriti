/**
 * Face-type thumbnails (Roadmap 2, Phase 13.7): renders every face type on
 * its own base body (a woman's types on the feminine body, a man's on the
 * masculine), and each body's face as modelled, head and shoulders, a little
 * to the side, into public/thumbs/faces/<type>.webp and
 * <masculine|feminine>-stock.webp (88×88, shown at 44×44).
 *
 * Needs a running dev server:   npx vite --port 5173
 * Then:   node scripts/render-face-thumbs.mjs [baseUrl] [type,type,…]
 * Re-run when a face type's values, the face sliders or the base bodies
 * change (only the types named, when given; 'stock' for the faces as
 * modelled). The figure is set up through the stores, not the panels.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const base = process.argv[2] ?? 'http://127.0.0.1:5173/';
const only = process.argv[3]?.split(',').filter(Boolean);
const out = 'public/thumbs/faces';
const BODIES = [
  ['ubc-male', 'masculine'],
  ['ubc-female', 'feminine'],
];
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 700, height: 700 } });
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
const types = await inApp(async (mod) => (await mod('/src/data/bodies/faceTypes.ts')).FACE_TYPES.map((t) => [t.id, t.gender]));
let n = 0;
for (const [body, gender] of BODIES) {
  const todo = [['stock', `${gender}-stock`], ...types.filter(([, g]) => g === gender).map(([id]) => [id, id])].filter(([id]) => !only || only.includes(id));
  if (!todo.length) continue;
  // Bald, in plain grey clay (no skin colour), no grid: the face's shape alone.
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
    (await mod('/src/features/figures/shapeActions.ts')).applyFaceType('rugged');
    await new Promise((r) => setTimeout(r, 4000));
  });
  for (const [id, file] of todo) {
    await inApp(async (mod, id) => {
      const s = await mod('/src/features/figures/shapeActions.ts');
      if (id === 'stock') s.resetFace();
      else s.applyFaceType(id);
      // Until the reshaped body is drawn (its key carries the shape).
      for (let i = 0; i < 60 && (window.__akritiE2E.body()?.key.includes('~') ?? false) === (id === 'stock'); i++) await new Promise((r) => setTimeout(r, 250));
      await new Promise((r) => setTimeout(r, 1500));
    }, id);
    await page.waitForTimeout(800);
    // Head and shoulders, a little to the figure's right.
    await page.evaluate(() => window.__akritiE2E.lookAtJoint('head', [-0.2, 0.04, 0.64], [0, 0.075, 0]));
    await page.waitForTimeout(600);
    const vp = page.getByTestId('viewport');
    const box = await vp.boundingBox();
    const side = Math.round(Math.min(box.width, box.height) * 0.64);
    const shot = await page.screenshot({ clip: { x: box.x + (box.width - side) / 2, y: box.y + (box.height - side) / 2 - box.height * 0.02, width: side, height: side } });
    await sharp(shot).resize(88, 88).webp({ quality: 82 }).toFile(`${out}/${file}.webp`);
    n++;
  }
}
console.log(`${n} thumbnails → ${out}`);
await browser.close();
