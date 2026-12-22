# Phase 6 report — Advanced figure & scene composition

```text
PHASE: 6 — Advanced figure & scene composition
STATUS: COMPLETE

IMPLEMENTED:
- Compositions of up to three figures on a laptop or desktop and one on a
  phone (ADR 0014):
  - the figure being edited lives in the figure store, as before; the others
    are plain records in a new composition store. Every existing editor
    (posing, mudras, arms, items, sculpting, hair, contacts) works on
    whichever figure is active, unchanged;
  - every figure is drawn all the time, each with its own model, fits,
    colliders and drape. Switching figures re-creates nothing;
  - tapping a figure in the viewport, or its row in the outline, makes it
    the one being edited. Shift-click adds a figure to the selection.
- Figures: add (the default body with its default hair, placed beside the
  others), duplicate (fresh ids, held items re-pointed to the copy's arms),
  remove (never the last), rename. Body type and sculpt per figure.
- Whole-figure placement: move, turn and a new uniform size (0.25–4×, e.g. a
  large deity with smaller attendants). Figures selected together (Select
  all, the With checkbox, or Shift-click) move and turn as one about the
  figure being edited; a size change applies to each. A floor ring marks the
  selected figures in Edit mode.
- Undo covers the whole composition: edits on any figure, and adding,
  removing, duplicating and renaming figures. Switching figures is not an
  undo step and does not save.
- Scene outline (Library → Scene): figures with name, body and size, each
  expanding to its extra arms and items (tap an item to select it on that
  figure); then the scene's free items.
- Scene look, saved with the project:
  - seven lighting presets as data (Studio, Soft, Dramatic, Rim, Lamp-lit,
    Top light, Flat) and a strength slider. Lights and the shadow area
    follow the composition;
  - background: the theme's, eight swatches or any colour;
  - floor: shadows only, solid or none, plus the grid.
- Orthographic and perspective views (Views menu). The orthographic camera
  shows what the perspective one showed at the orbit target and keeps the
  orbit centre; saved with the project's camera. Views and Reset frame all
  figures.
- Measurement and angle guides (Library → Scene → Guides):
  - Heights: a ruler beside each figure with its name and height;
  - Joint angles: the angle at the selected joint, with an arc;
  - Measure: tap two points on a body or the floor. A banner shows the
    distance, Clear and Done; measuring taps never select.
- Phones: Add figure is disabled, with a note. A project from a laptop opens
  with all its figures, which can be switched between and edited. The
  figures not being edited draw Low hair, cast no shadow, and the pixel
  ratio is capped at 1.5.
- Drape requests from several figures get unique ids in the shared worker
  (they collided before).
- Project format v7: figure names, transform.scale, scene lighting,
  background and floor, and an orthographic camera. v6 files open with the
  old look. Up to three figures per file, with unique figure ids and item
  ids unique across figures.

TESTS:
- Unit: 35 files, 414 tests pass. New: features/figures/composition.test.ts
  (14):
  - add, the limit and spacing;
  - switching figures (not an undo step);
  - undo and redo across figures;
  - duplicate (id remapping, no shared state);
  - remove and rename;
  - group move, turn and size (a half turn reads as Y = 180);
  - v7 round trip and v6 migration;
  - a multi-figure project survives a phone opening it;
  - composition framing, orthographic zoom, joint angles, labels and
    lighting presets.
  documents.test.ts updated: three figures accepted; a fourth, duplicate
  figure ids and shared item ids rejected.
- e2e: e2e/phase6.spec.ts (4: desktop × 3, phone × 1):
  - the happy path, with a reload;
  - group move, rename, remove and undo;
  - lighting, background, floor and orthographic view saved; the height
    ruler, a 180° elbow and a 0.50 m tape measured in the app;
  - phone: adding disabled, a three-figure import kept whole.
  Full suite: 63 passed, 49 skipped (the desktop-only or phone-only half of
  each spec).
- Visual checks (headless, real meshes): three figures in Studio and in
  Dramatic with a solid floor; orthographic; height rulers; the elbow angle;
  group rings; a figure at 1.4×.

HAPPY PATH:
1. Library → Scene → Add figure twice. Figure 2: Feminine, Yoga → Tree,
   Size 1.3. Figure 3: a duplicate of figure 2, turned −90°, Martial arts →
   Guard.
2. Tap figure 1 in the viewport: it becomes the one being edited, and its
   pose is untouched.
3. Select all, move: the three move together.
4. Front, Left, Top and Front-right views, then Orthographic: no pose
   changes.
5. Reload: every figure, pose, body, size and the scene look are back.

WIN CONDITION: PASS
- Up to three figures coexist on a laptop; a phone creates one and opens
  multi-figure projects without losing a figure (automated, both).
- Each figure keeps independent pose data (automated: three different poses
  survive switching, views and a reload).
- Whole-figure transforms never touch joint data: placement and size are
  stored apart from the pose, and size is applied above the rig (automated).
- Scene state persists: figures, lighting, background, floor and projection
  (automated, v7).
- Performance:
  - measured on an Apple M2 laptop (Chromium, Metal GPU): three full
    figures (a sculpted body, long hair, malas, wind) orbit at 59 fps
    (vsync), about 650k triangles and 570 draw calls a frame. A full drape
    takes about 270 ms in the worker;
  - phone layout emulated (Pixel 7 viewport, CPU slowed 4×, same GPU), with
    the three-figure project and its lighter non-edited figures: 59 fps,
    330k triangles. The main thread is not the limit;
  - not measured on a real phone (no device available here). Phones create
    one figure, as before.

KNOWN LIMITATIONS:
- Only the figure being edited answers geometry queries. Contacts, "drop to
  floor" and the camera's keep-out apply to it: figures can pass through
  each other, and the camera can enter a figure that is not being edited.
- Contacts between figures (a blade on a shield) are not solved. That is
  Phase 6.5, which needs a runtime per figure.
- Switching figures clears the selection. A project opens on its first
  figure.
- A restored camera keeps its saved position. On a portrait phone that can
  crop the outer figures of a wide scene until Reset or a view is chosen.
- About 570 draw calls with three dressed figures: malas and skull garlands
  are a mesh per bead. Instancing them is a later optimisation.
- Lighting, background and floor are not undo steps (like the grid).
- The phone limit is a decision, not a measurement. Raising it needs a check
  on a real mid-range phone.

ARCHITECTURAL DECISIONS:
- ADR 0014:
  - one active figure in the figure store, the others parked as plain data;
  - undo snapshots the whole composition from both stores;
  - figure size is a uniform scale above the rig;
  - group moves apply the active figure's change of placement as a matrix.

FILES / MODULES CHANGED:
- New:
  - store/compositionStore.ts;
  - features/figures/compositionActions.ts and composition.test.ts;
  - engine/scene/Guides.tsx and guideMath.ts;
  - data/defaults/lighting.ts;
  - components/panels/SceneTab.tsx;
  - e2e/phase6.spec.ts;
  - docs/decisions/0014-multi-figure-composition.md.
- Changed:
  - types/figure.ts (FigureData, FigureEntry, transform.scale);
  - historyStore (the whole composition);
  - workspaceStore (figure group, lighting, background, floor, projection,
    guides);
  - selectionGuard (group pruning);
  - persistence/schemas.ts and migrations (v7);
  - projectDocument (all figures, scene look);
  - projectService (autosave of figures and scene look);
  - contactActions (cancel pending contacts);
  - Viewport (a slot per figure, lights, floor, measure);
  - FigureModel (per-figure data, active-only tools, taps that switch or
    measure);
  - CameraRig (framing all figures, orthographic);
  - engine/camera/framing.ts (compositionBounds, orthographic zoom);
  - Manipulators and FigureInspector (group-aware placement, size);
  - ViewsMenu (projection);
  - WorkspaceViewport (measure banner, data attributes);
  - LibraryPanel (Scene tab);
  - drapeClient (unique request ids);
  - TestHooks (projectWorld, cameraInfo, renderStats).
- Docs: DATA_MODEL (v7), ARCHITECTURE, MOBILE_UX, TESTING, PHASES.

NEXT PHASE:
- 6.5 — Action poses & starter scenes (fights with weapons, leaping
  attacks, iconographic groups; contacts between figures).

RESUME INSTRUCTIONS:
- npm install; npm run dev; open http://127.0.0.1:5173/.
- npm test (unit), npm run test:e2e (Playwright, builds with
  BASE_PATH=/akriti/).
- Start Phase 6.5 from docs/PHASES.md: it needs a geometry runtime per
  figure, extending figureRuntime to a map keyed by figure id, to solve
  contacts between figures.
```
