# Phase 5 report — Accessory & object studio

```text
PHASE: 5 — Accessory & object studio
STATUS: COMPLETE

IMPLEMENTED:
- Catalogue: 33 procedural items in 5 categories, searchable by name,
  Sanskrit name or deity (src/data/assets/catalogue.ts):
  - Hair: short, long, jata, bun, braid.
  - Headwear: mukut, karanda mukuta, headband, crescent moon, peacock feather.
  - Garlands & ornaments (chest mount): necklace, rudraksha mala, flower
    garland, mund mala, serpent.
  - Weapons: trishul, chakra, bow, arrow, sword, shield, gada, parashu,
    vajra, ankusha, pasha, spear.
  - Held objects: damaru, lotus, kapala, shankha, pustaka, kalasha.
- Items fitted to each body, from data measured on its mesh (ADR 0010):
  - Garlands are draped as bead chains under gravity. They rest near the
    neck and never cut into the skin.
  - Hair is built on a measured skull grid: a natural hairline, a bun and a
    braid placed on the head, and long hair draped over the back.
  - Crowns and bands follow a band line round the head; crown walls are
    kept clear of it.
  - Grip: finger curls and grip point solved together per body, so shafts
    sit inside the fist on both hands. Palm and fingertip points place
    open-hand items and the chakra.
- Item placement, per item:
  - attach to any compatible joint (head, chest, any hand including extra
    arms);
  - detach into the scene, keeping its place; attach again;
  - move, rotate, resize, with a Move / Rotate / Resize gizmo and a Size
    slider first;
  - duplicate, delete (× in the list), hide;
  - all undoable, saved and exported.
- Project format v3: `scene.objects` for free items, with ids unique across
  attachments and scene objects; v2 files upgrade automatically.
- Hold-aware hands: adding an item shapes an unposed hand (Grip, or Cupped
  for a kapala or kalasha). Switching body refits held items and grips still
  at their defaults.
- Mudras library tab: any mudra or basic shape on any hand. New basic shapes
  with arm placements: Grip (forearm forward, shaft upright) and Cupped
  (palm up).
- Eyebrows near-black in both material modes.
- `npm run audit:items`: renders every item on both bodies from four views.
  Every item was reviewed and fixed where wrong:
  - grip position and fit;
  - bow string to face the archer;
  - shield to face out, with a handle added;
  - chakra on the fingertip;
  - hair and crowns rebuilt on the skull fit;
  - serpent and mund mala re-draped.

TESTS:
- Vitest: 28 files, 262 tests pass. New:
  - itemStudio.test.ts (12): catalogue, search, placement, actions, body
    switch, project v3;
  - itemFits.test.ts (6, real meshes): grip wraps the shaft, hold
    placements, hair clear of the skin;
  - skullFits.generate.test.ts.
- Playwright: 45 pass. phase5.spec.ts covers the desktop happy path with
  reload, the Mudras tab, and a touch flow.
- Typecheck and production build OK.

HAPPY PATH:
- Add an arm pair.
- Search and add a crown, jata and mund mala.
- Put a kapala in one extra hand and a trishul in another; the hand closes.
- Resize the trishul; detach it into the scene (it stays put) and move it.
- Remove an item with ×, undo, redo.
- Reload: everything restored. Attach the trishul to a hand again.
- (Automated in e2e/phase5.spec.ts; the 3D result reviewed in the audit
  sheets.)

WIN CONDITION: PASS
- Assets can be independently manipulated: per-item transform, gizmo,
  visibility, duplicate, delete, detach.
- Attachment transforms remain stable: items follow their joint (Phase 3
  e2e); detach keeps the world placement.
- Objects are correctly restored after import: v3 round-trip, unit and e2e.
- The asset library is data-driven: catalogue entries plus builders; fits
  are generated data.
- New compatible assets can be added without changing the posing engine:
  add a builder and an entry (ASSET_PIPELINE.md).

KNOWN LIMITATIONS:
- Fits are made in the rest pose and follow their joint rigidly. A strongly
  bent head or torso can make long hair or a long garland cut into the body.
- Items on a resized extra arm keep their real size, but their offset from
  the hand is not scaled.
- Free items have no parent other than the world; grouping them, or
  attaching them to another item, is not supported.
- Every item is procedural. No GLB items yet, so nothing to lazy-load.
- Detaching an item leaves its hand in the grip shape.

ARCHITECTURAL DECISIONS:
- ADR 0010:
  - fit items to each body offline, store the fits as data, guard them with
    generate and mesh tests;
  - solve the grip shape and grip point together, per body;
  - free scene objects share an id space with attachments.

FILES / MODULES CHANGED:
- data: catalogue.ts (categories, mounts, hold, HAND_POINTS, search),
  garlandFits*, skullFits*, hairFalls*, itemFits.test.ts;
  presets/handShapes.ts (per-body Grip, Cupped); mudras.ts (Grip and
  Cupped placements).
- engine/attachments: assetKit, weaponBuilders, ornamentBuilders,
  hairBuilders, headwearBuilders, proceduralAssets (registry).
- engine/scene: SceneObjects.tsx, Manipulators (resize, free items),
  FigureModel (attachmentWorld), TestHooks.
- features/accessories/attachmentActions.ts: detach, attach, free items,
  hold-aware hands, switchBodyModel.
- UI: ItemsTab (search, free items), AttachmentInspector (placement,
  Resize), MudrasTab, LibraryPanel, BodyModelSelect.
- store / persistence: sceneObjects, history, selection guard; schema v3
  and migration.
- test: garlandDrape, skullMeasure, hairDrape; scripts/audit-items.mjs;
  e2e/phase5.spec.ts.
- docs: PHASES, DATA_MODEL, ASSET_PIPELINE, TESTING, ADR 0010, this report.

NEXT PHASE:
- Phase 6: advanced figure and scene composition. Multiple body types, up
  to three figures, whole-figure transforms, scene hierarchy, lighting and
  background, orthographic view, guides.

RESUME INSTRUCTIONS:
- npm install && npm test && npm run test:e2e. With `npx vite` running,
  `npm run audit:items` re-renders the item sheets.
- Start Phase 6 from docs/PHASES.md.
```
