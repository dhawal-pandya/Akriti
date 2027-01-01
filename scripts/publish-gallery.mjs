/**
 * Publish gallery pieces (Roadmap 2, Phase 8). Each piece is staged once in
 * the studio and frozen into files under public/gallery/<id>/:
 *
 *   piece.glb   the composition baked as it is shown (Phase 7 model export),
 *               dense solid meshes simplified, compressed with meshopt and quantised;
 *   cover.webp  the piece's image (1600 × 900), card.webp (800 × 450);
 *   share.jpg   the link-preview image (1200 × 630);
 *   view.json   the view it is shown from: camera, light, background, floor,
 *               and its set (Phase 15), which the gallery draws from this data
 *               (so the set is left out of piece.glb: nothing more to download).
 *
 * Needs a running dev server:   npx vite --port 5173
 * Then:   node scripts/publish-gallery.mjs [baseUrl] [id,id,…]
 * Re-run when a piece, a pose, an item or the bodies it uses change.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, quantize, simplifyPrimitive, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const base = process.argv[2] ?? 'http://127.0.0.1:5173/';
const only = process.argv[3]?.split(',');

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 960 }, acceptDownloads: true });

const page0 = await ctx.newPage();
await page0.goto(`${base}?e2e`);
await page0.waitForSelector('[data-model-status="ready"]');
const pieces = await page0.evaluate(async () => (await import('/src/data/gallery/pieces.ts')).GALLERY_PIECES.map((p) => ({ id: p.id, scene: p.scene })));
await page0.close();

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

async function download(page, testId) {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 180_000 }), page.getByTestId(testId).click()]);
  return readFileSync(await d.path());
}

for (const { id, scene } of pieces.filter((p) => !only || only.includes(p.id))) {
  const out = `public/gallery/${id}`;
  mkdirSync(out, { recursive: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error(id, 'PAGEERROR', e.message));
  // `publish`: hanging cloth and hair are settled finely.
  await page.goto(`${base}?e2e&publish&scene=${scene}`);
  // A set is slow to build in software rendering.
  await page.waitForSelector('[data-model-status="ready"]', { timeout: 180_000 });
  await page.waitForFunction(() => !document.body.textContent?.includes('Loading figure'), null, { timeout: 60_000 });
  // Contacts are made, then hair, flowing items and cloth settle (finely: a full drape has come back).
  await page.waitForTimeout(6000);
  await page.waitForFunction(() => (window.__akritiE2E?.drapeStats().full ?? 1) > 0, null, { timeout: 60_000 });
  // The ape heads and masks are built in a worker (Phase 13.7): wait for them to arrive, then a frame or two.
  await page.waitForFunction(() => (window.__akritiE2E?.itemBuilds() ?? 0) === 0, null, { timeout: 60_000 });
  await page.waitForTimeout(1500);

  // The view, read from the running app's own store (the same module instance it loaded).
  const view = await page.evaluate(async () => {
    const entry = performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('/src/store/workspaceStore.ts'));
    const ws = await import(entry ?? '/src/store/workspaceStore.ts');
    const s = ws.useWorkspaceStore.getState();
    const find = (q) => performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes(q)) ?? q;
    const figure = (await import(find('/src/store/figureStore.ts'))).useFigureStore.getState();
    const parked = (await import(find('/src/store/compositionStore.ts'))).useCompositionStore.getState().parked;
    const { figureSpots } = await import(find('/src/engine/sets/SetScene.tsx'));
    const canvas = document.querySelector('[data-testid="viewport"] canvas');
    const r = canvas.getBoundingClientRect();
    return {
      camera: { position: s.camera.position, target: s.camera.target },
      fov: ws.CAMERA_FOV_DEG,
      aspect: Math.round((r.width / r.height) * 1000) / 1000,
      lighting: s.lighting,
      lightIntensity: s.lightIntensity,
      background: s.background,
      floor: s.floor,
      ...(figure.set ? { set: figure.set, spots: figureSpots([figure.transform, ...Object.values(parked).map((d) => d.transform)]) } : {}),
      // The wind, for the set's trees, drawn live.
      ...(figure.set && figure.wind.strength > 0 ? { wind: figure.wind } : {}),
    };
  });

  await page.getByTestId('settings-toggle').click();
  await page.getByTestId('settings-tab-export').click();
  await page.getByTestId('export-size-1080').click();
  await page.getByTestId('export-shape-landscape').click();
  await page.getByTestId('export-background-scene').click();
  const png = await download(page, 'export-image');
  const glb = await download(page, 'export-model');
  await page.close();

  // The model: welded, quantised and meshopt-compressed with its filters for normals and rotations (decoded by three's MeshoptDecoder in the viewer).
  const doc = await io.readBinary(new Uint8Array(glb));
  // The set is drawn by the gallery from view.json: its meshes leave the model.
  const setNodes = [];
  for (const node of doc.getRoot().listNodes()) if (/^Set(:|$)/.test(node.getName())) node.traverse((n) => setNodes.push(n));
  for (const node of setNodes) node.dispose();
  await doc.transform(dedup(), prune(), weld());
  // Dense solid meshes (a creature's body, a crown's filigree) simplified where no one would see it: within
  // 0.04% of each mesh's size, its open edges and seams kept. Hair is left as baked (thinning ribbons ruins them).
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh || /strand-hair/.test(node.getName())) continue;
    for (const prim of mesh.listPrimitives())
      if ((prim.getAttribute('POSITION')?.getCount() ?? 0) > 20000) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: 0, error: 0.0004, lockBorder: true });
  }
  await doc.transform(prune(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const packed = await io.writeBinary(doc);
  writeFileSync(`${out}/piece.glb`, packed);

  await sharp(png).resize(1600, 900, { fit: 'cover' }).webp({ quality: 82 }).toFile(`${out}/cover.webp`);
  await sharp(png).resize(800, 450, { fit: 'cover' }).webp({ quality: 78 }).toFile(`${out}/card.webp`);
  await sharp(png).resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 84, mozjpeg: true }).toFile(`${out}/share.jpg`);
  writeFileSync(`${out}/view.json`, JSON.stringify(view, null, 2) + '\n');

  console.log(`${id}: model ${(glb.length / 1e6).toFixed(1)} MB → ${(packed.length / 1e6).toFixed(1)} MB`);
}
await browser.close();
