# Phase 7 report — Export & finishing

```text
PHASE: 7 — Export & finishing
STATUS: COMPLETE

IMPLEMENTED:
- Image export (Settings → Export → Save image):
  - size: Screen (the viewport in drawing pixels), ×2, ×4, HD (1920 long
    edge), 4K (3840);
  - shape: as on screen, square, portrait 4:5, landscape 16:9; a different
    shape widens the view so everything on screen stays in the picture
    (perspective and orthographic);
  - background as shown, or transparent with floor shadows kept or not;
  - grid, guides, gizmos, skeleton and selection marks are left out (a
    `capturing` flag);
  - drawn by the live renderer at the export size (the screen's lights,
    shadows and tone mapping), copied and restored in one task, so the
    screen never flickers;
  - capped at what the GPU can draw (renderbuffer, viewport, texture) and
    at about 33 MP; the size line says when it was reduced.
- 3D model export (Settings → Export → Save 3D model): a GLB of the
  composition as posed.
  - Every visible mesh is baked into static world-space geometry:
    three.js's CPU skinning with body-shape morphs; normals through the
    blended skinning matrix; extra arms (only the vertices they draw);
    instanced meshes expanded; hair ribbons widened toward the export
    camera, with their shading as vertex colours; items, horns and crowns.
  - Grouped per figure under its name. GLTFExporter is loaded on demand.
- Export settings are remembered on the device (`akriti.export`).
- Import repairs. An imported project file is upgraded, repaired, then
  validated:
  - unknown joints are dropped;
  - items on missing arms or joints are dropped;
  - repeated ids are renumbered;
  - contacts naming missing figures are dropped;
  - an unknown body gets the default body;
  - the notice lists every repair. Damaged files are still refused with a
    message; stored projects are read strictly.
- Asset portability: documented. Every asset is bundled and built in-house,
  so a project file is complete on its own. Unknown asset ids are kept and
  shown as placeholders. There are no user-imported meshes to package.
- Polish:
  - a first-run hint, once per device, beside the mode switch: how to start
    posing and where the library is. It goes when dismissed, when the user
    switches to Edit, or when they open the library;
  - on phones, "Screen" means real drawing pixels, so a ×1 image is as sharp
    as the display;
  - every visible button has an accessible name (tested across the
    workspace, library tabs and settings tabs);
  - export failures and an unavailable 3D view are shown as notices.

TESTS:
- Unit (Vitest): 572 pass, 1 skipped. New:
  - modelExport.test.ts: the bake matches three.js's skinning on both
    bodies, posed, to 0.1 mm;
  - exportSettings.test.ts: sizes, shapes, device caps, keeping the screen's
    view;
  - repair.test.ts: each repair, its report, the input left unchanged, and
    damaged files still refused.
- End-to-end (Playwright, desktop and phone): 88 pass (58 skipped: tests for
  the other layout). New in e2e/phase7.spec.ts:
  - PNG at ×2 screen size; settings remembered after a reload;
  - square HD transparent PNG, decoded in the browser (clear corners, solid
    figure);
  - GLB of a two-figure scene, parsed: both figures, more than 15 meshes,
    standing on the floor;
  - a scene exported as a project, imported in a fresh browser and exported
    again: identical files;
  - a damaged file is opened with its repair named;
  - the first-run hint; accessible names for every button.
- The GLB of the Durga scene was also reloaded in a plain three.js
  renderer and inspected: both poses, eight arms, weapons, chakra, hair,
  horns and crown.

HAPPY PATH:
- Library → Scene → Presets → Durga and Mahishasura.
- Settings → Export → 4K, Landscape → Save image: matches the view, no grid
  or handles.
- Transparent, Portrait → Save image: figures and shadows on a clear
  background.
- Save 3D model: the GLB opens in any glTF viewer, posed.
- Settings → Project → Export project. Import it in a private window: the
  same scene.

WIN CONDITION: PASS
- Exports are valid: PNG headers and pixels checked; GLB parsed and
  rendered.
- Imported projects reproduce the original composition: export → import →
  export gives identical files.
- No backend is required: everything runs and saves in the browser.
- Core workflows work on desktop and mobile: the full e2e suite runs both.
- GitHub Pages deployment: pushed to main (the Pages workflow builds the
  site).

KNOWN LIMITATIONS:
- The GLB has no skeleton, so figures cannot be re-posed in Blender. A
  rigged export would have to carry the extra arms' attached skeletons and
  the hair in glTF terms.
- Exported hair faces the camera it was exported from; from behind it reads
  as flat ribbons.
- A 4K capture briefly needs a 4K drawing buffer; phones may get a smaller
  image (the size line says so).
- No real phone was measured.

ARCHITECTURAL DECISIONS:
- ADR 0016: images are drawn again by the live renderer (not into a render
  target, which would skip tone mapping); models are baked to static meshes
  instead of exporting the rig.
- ADR 0006 updated: asset portability and import repairs.

FILES / MODULES CHANGED:
- New:
  - engine/rendering/capture.ts;
  - engine/scene/ExportBridge.tsx;
  - export/modelExport.ts (+ test);
  - features/export/exportSettings.ts (+ test), exportActions.ts;
  - components/dialogs/ExportSection.tsx;
  - components/layout/FirstRunHint.tsx;
  - persistence/migrations/repair.ts (+ test);
  - e2e/phase7.spec.ts;
  - ADR 0016.
- Changed:
  - workspaceStore (`capturing`, the Export settings tab);
  - Viewport and FigureModel (hidden marks while capturing);
  - SettingsDialog;
  - migrations/index.ts (readProjectFile);
  - projectService (import repairs);
  - export/download.ts (downloadBlob);
  - docs: PHASES, ARCHITECTURE, DATA_MODEL, TESTING, MOBILE_UX, ADR 0006.

NEXT PHASE:
- The roadmap's phases are complete. Next is the scene-by-scene review and
  the first-time-user improvement list. Back-compatibility of saved projects
  starts to matter from here.

RESUME INSTRUCTIONS:
- npm install; npm run dev; npx vitest run; npx playwright test.
- Read docs/PHASES.md and this report.
```
