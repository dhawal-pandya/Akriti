/**
 * Garment stress bench (Roadmap 2, Phase 10): every clothing study in hard
 * poses, on its own body and a heavy one. For each case it reports how much
 * of each garment lies inside the posed skin (as drawn, the fitted cloth's
 * give included), and renders a front and a side view into one contact sheet.
 *
 * Needs a running dev server:   npx vite --port 5173
 * Then:   node scripts/garment-bench.mjs [baseUrl] [outDir] [scene,…] [pose,…] [stock,heavy,…]
 *         (a scene as `id@2` measures its third figure)
 * Writes <outDir>/bench.jpg and <outDir>/bench.json (default outDir: test-results/garment-bench).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const base = process.argv[2] ?? 'http://127.0.0.1:5173/';
const out = process.argv[3] ?? 'test-results/garment-bench';
const scenes = process.argv[4]?.split(',') ?? ['study.rama-dhoti', 'study.ravana-dress', 'study.girdle'];
const poses = process.argv[5]?.split(',') ?? [
  'basic.relaxed-standing',
  'everyday.sitting',
  'yoga.easy-seat',
  'everyday.kneeling',
  'athletic.lunge',
  'dance.aramandi',
  'action.leaping-strike',
];
const bodyTypes = process.argv[6] ? process.argv[6].split(',').map((t) => (t === 'stock' ? null : t)) : [null, 'heavy'];
const W = 260;
const H = 360;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 700, height: 900 } });

/** Imports an app module by its source path (the dev server's own URL for it, so the store is the app's). */
const using = (page, path, fn, arg) =>
  page.evaluate(
    async ({ path, fn, arg }) => {
      const entry = performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes(path));
      const mod = await import(entry ?? path);
      return new Function('mod', 'arg', `return (${fn})(mod, arg);`)(mod, arg);
    },
    { path, fn: fn.toString(), arg },
  );

/** The test hooks, waited for: they are put back when the figure remounts. */
const hooks = (page, fn, arg) => page.waitForFunction(() => !!window.__akritiE2E, null, { timeout: 30_000 }).then(() => page.evaluate(fn, arg));

const results = [];
const tiles = [];
for (const scene of scenes) {
  for (const type of bodyTypes) {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.error('PAGEERROR', e.message));
    // `scene@2`: the scene's third figure, made the active one.
    const [sceneId, figure] = scene.split('@');
    await page.goto(`${base}?e2e&scene=${sceneId}`);
    await page.waitForSelector('[data-model-status="ready"]');
    if (figure) {
      await page.waitForFunction(() => window.__akritiE2E?.garments().length > 0, null, { timeout: 60_000 });
      await using(page, '/src/store/compositionStore.ts', async (c, k) => {
        const f = (p) => performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes(p)) ?? p;
        const a = await import(f('/src/features/figures/compositionActions.ts'));
        a.activateFigure(c.useCompositionStore.getState().figures[k].id);
      }, +figure);
      await page.waitForSelector('[data-model-status="ready"]');
      await page.waitForTimeout(1000);
    }
    await page.addStyleTag({ content: '[data-testid="viewport"] *:not(canvas):not(:has(canvas)) { visibility: hidden !important; }' });
    await using(page, '/src/store/workspaceStore.ts', (m) => m.useWorkspaceStore.getState().setShowGrid(false));
    await page.waitForFunction(() => window.__akritiE2E?.garments().length > 0, null, { timeout: 60_000 });
    if (type) {
      await using(page, '/src/features/figures/shapeActions.ts', (m, id) => m.applyBodyType(id), type);
      await page.waitForSelector('[data-model-status="ready"]');
      await page.waitForTimeout(500);
      await page.waitForFunction(() => window.__akritiE2E?.garments().length > 0, null, { timeout: 60_000 });
    }
    for (const pose of poses) {
      const before = await hooks(page, () => window.__akritiE2E.drapeStats().full);
      await using(
        page,
        '/src/features/posing/contactActions.ts',
        async (m, id) => {
          const presets = await import(performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('/src/data/presets/poses.ts')) ?? '/src/data/presets/poses.ts');
          m.applyPreset(presets.POSE_PRESETS.find((p) => p.id === id));
        },
        pose,
      );
      await page.waitForFunction((b) => window.__akritiE2E?.drapeStats().full > b, before, { timeout: 30_000 }).catch(() => console.error('no full drape', scene, type, pose));
      // Then until no further drape arrives for a while (a body change measures the new body's fits
      // and drapes again, and a slow drape for the last pose may land after this one's request).
      for (let quiet = 0, last = -1; quiet < 3; ) {
        const now = await hooks(page, () => window.__akritiE2E.drapeStats().full);
        quiet = now === last ? quiet + 1 : 0;
        last = now;
        await page.waitForTimeout(1000);
      }
      const clipping = await hooks(page, () => window.__akritiE2E.garmentClipping());
      const drape = await hooks(page, () => window.__akritiE2E.drapeStats());
      results.push({ scene, body: type ?? 'stock', pose, clipping, drapeMs: drape.lastFullMs });
      const label = `${scene.replace('study.', '')} · ${type ?? 'stock'} · ${pose.split('.')[1]}`;
      const worst = Math.max(0, ...clipping.map((c) => c.inside));
      console.log(label.padEnd(48), clipping.map((c) => `${c.material.replace('garment:', '')}/${c.kind} ${(c.inside * 100).toFixed(2)}%${c.kind === 'fitted' ? ` (${(c.unpressed * 100).toFixed(2)}%, buried ${(c.buried * 100).toFixed(1)}%)` : ''}`).join('  '), `${drape.lastFullMs | 0} ms`);
      const shots = [];
      for (const offset of [[0, 0.15, 2.4], [2.4, 0.15, 0.25]]) {
        await hooks(page, (o) => window.__akritiE2E.lookAtJoint('pelvis', o, [0, -0.1, 0]), offset);
        await page.waitForTimeout(250);
        const shot = await page.getByTestId('viewport').screenshot();
        shots.push(await sharp(shot).resize(W, H, { fit: 'cover' }).toBuffer());
      }
      const text = `<svg width="${W * 2}" height="22"><rect width="100%" height="100%" fill="#202020"/><text x="6" y="15" font-family="Helvetica" font-size="12" fill="${worst > 0.01 ? '#ff8a70' : '#e0e0e0'}">${label} · worst ${(worst * 100).toFixed(2)}%</text></svg>`;
      tiles.push(
        await sharp({ create: { width: W * 2, height: H + 22, channels: 3, background: '#202020' } })
          .composite([
            { input: Buffer.from(text), top: 0, left: 0 },
            { input: shots[0], top: 22, left: 0 },
            { input: shots[1], top: 22, left: W },
          ])
          .jpeg()
          .toBuffer(),
      );
    }
    await page.close();
  }
}
await browser.close();

const cols = 4;
const rows = Math.ceil(tiles.length / cols);
await sharp({ create: { width: cols * W * 2, height: rows * (H + 22), channels: 3, background: '#101010' } })
  .composite(tiles.map((input, i) => ({ input, left: (i % cols) * W * 2, top: Math.floor(i / cols) * (H + 22) })))
  .jpeg({ quality: 78 })
  .toFile(`${out}/bench.jpg`);
writeFileSync(`${out}/bench.json`, JSON.stringify(results, null, 2));
console.log(`${tiles.length} cases; ${out}/bench.jpg, ${out}/bench.json`);
