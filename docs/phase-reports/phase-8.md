PHASE: 8 (Roadmap 2) — Gallery shell and shareable pieces
STATUS: COMPLETE (on the `gallery` branch; goes live when the branch is merged)

IMPLEMENTED:
- **Gallery page** (`gallery/index.html`, `src/gallery/`): a second, light
  entry (9 KB of its own code).
  - The index has a card per piece: image, title, tradition, summary.
  - A piece page has its image, story, *Inspired by* note and sources, plus
    *View in 3D*, *Open in studio* and *Share* (the share sheet, else copy
    the link, else show it).
  - "More from the gallery" links, light and dark themes, and pages for a
    missing piece and for an unknown address.
- **3D viewer** (`PieceViewer.tsx`), loaded only on *View in 3D* (4.6 KB):
  - the baked model through drei's `useGLTF`, already in the studio's
    bundle (meshopt on, Draco off);
  - the studio's light presets, with the shadow fitted to the piece;
  - orbit, pan and zoom within limits;
  - the staged view kept in narrower frames (a taller 4:5 frame on phones);
  - clear messages when WebGL is unavailable or the piece is not
    published.
- **Pages per piece** (`vite/galleryPages.ts`):
  - each piece has a real `gallery/<id>/index.html` with its own title,
    description and preview image (`og:*`, absolute via `SITE_ORIGIN`, set
    in the deploy workflow);
  - the site's `404.html`;
  - dev-server rewrites, and `vite preview` serving 404s as GitHub Pages
    does.
- **Publishing** (`scripts/publish-gallery.mjs`):
  - stages each piece in the studio and saves the Phase 7 image and model
    exports;
  - compresses the model (weld, quantise, meshopt): Durga 10 MB → 2.0 MB,
    Nataraja with Shivakami 4.0 → 0.9 MB, Nataraja 1.7 → 0.5 MB;
  - writes `cover.webp`, `card.webp`, `share.jpg` and `view.json`.
- **Three pieces moved from the presets into the Gallery,** with stories and
  sources:
  - *Durga, slayer of Mahisha* (Devi Mahatmya);
  - *Nataraja with Shivakami*;
  - *Nataraja, Lord of the Dance*.

  Their templates are marked `gallery` and take their credit from the
  piece data. The presets list the other 19 scenes and point to the
  Gallery.
- **The studio's door:** a *Gallery* button in the top bar.

TESTS:
- Unit: 604 pass (1 skipped), 31 of them new:
  - piece data and published files (`pieces.test.ts`);
  - addresses (`route.test.ts`);
  - page generation and the 404 page (`galleryPages.test.ts`);
  - the gallery page (`GalleryApp.test.tsx`).
- End to end: `e2e/phase8.spec.ts`, 11 tests on desktop and phone, all
  passing. The iconographic-presets check in `phase65.spec.ts` now checks
  the pointer to the Gallery. Full suite: 101 passed, 0 failed (59 skipped
  by project: phone-only and desktop-only tests).
- Typecheck and production build pass.

HAPPY PATH:
- Studio → *Gallery* → *Durga, slayer of Mahisha* → story and sources →
  *View in 3D*, walk around → *Share* → the link opens straight on the piece
  → *Open in studio* gives an editable copy. Checked on laptop and phone
  (screenshots); the 3D view matches the published image.

WIN CONDITION: PASS
- Links work under the subpath: tested under `/akriti/`, with per-piece
  pages generated at build.
- A piece downloads only when visited: the gallery index loads no three.js
  (tested), and the model loads only on *View in 3D*.
- The gallery works on a phone.
- The studio is not slower to load: its three.js chunk is byte-identical to
  `main`'s.

KNOWN LIMITATIONS:
- Covers use each scene's camera, which was set for the studio: Durga's
  cover crops the sword tips and the chakra at the top. Gallery-specific
  framing comes with the first new piece (Phase 12).
- A frozen piece does not follow improvements until it is published again.
  *Open in studio* builds from the current template, so the copy can differ
  slightly.
- Publishing is manual (needs the dev server), not part of CI.
- The viewer has no lower-quality mode for weak phones yet (2048 shadow
  map).
- Published GLBs are committed; each republish grows the repository.
- Not live until the `gallery` branch is merged into `main`.

ARCHITECTURAL DECISIONS:
- [ADR 0017](../decisions/0017-gallery-published-pieces.md): pieces are
  scene templates published into frozen files; the gallery is a second
  page; every piece has a real page with preview tags; the 404 page is the
  gallery.

FILES / MODULES CHANGED:
- New:
  - `gallery/index.html`;
  - `src/gallery/{main.tsx, GalleryApp.tsx, PieceViewer.tsx, route.ts}`
    and tests;
  - `src/data/gallery/pieces.ts` and test;
  - `vite/galleryPages.ts` and test;
  - `scripts/publish-gallery.mjs`;
  - `public/gallery/<id>/*` for three pieces;
  - `e2e/phase8.spec.ts`;
  - ADR 0017.
- Changed:
  - `vite.config.ts` (two inputs, plugin, tests in `vite/`) and
    `tsconfig.node.json`;
  - `sceneTemplates.ts` (`gallery`, `PRESET_SCENES`, credits from the
    pieces) and `ScenePresets.tsx`;
  - `scripts/render-scene-thumbs.mjs` (presets only; three thumbnails
    removed);
  - `TopBar.tsx` and `Icon.tsx` (gallery);
  - `.github/workflows/deploy.yml` (`SITE_ORIGIN`);
  - `package.json`: `@gltf-transform/core`, `@gltf-transform/functions`
    and `meshoptimizer` as dev dependencies.
- Docs: ARCHITECTURE, DEPLOYMENT, TESTING, MOBILE_UX, ASSET_PIPELINE,
  README, PHASES2.

NEXT PHASE:
- Phase 9 — Look development: reference boards for Rama and Ravana; the
  pandal light set; skin, gold and stone; faces and expressions. It ends
  with a gate: you approve the look before clothes.

RESUME INSTRUCTIONS:
- `git switch gallery`; `npm ci`; `npx vite --port 5173`.
- Gallery: http://127.0.0.1:5173/gallery/
- Re-publish pieces: `node scripts/publish-gallery.mjs`.
- Tests: `npx tsc -b --noEmit`, `npx vitest run`, `npx playwright test`.
