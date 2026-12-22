# Phase 5.5 report — Body types & sculpting

```text
PHASE: 5.5 — Body types & sculpting
STATUS: COMPLETE

IMPLEMENTED:
- Shape engine (ADR 0012), built in-house on the two CC0 bodies. A shape
  is plain data (figure.shape: slider values) projected onto the rig. It
  never changes a joint angle:
  - sizes scale a bone uniformly (height via the pelvis, head, hands, feet);
  - lengths move a joint along its bone (neck, shoulders, arms, legs; hips
    sideways);
  - 13 morph targets are generated in code from the skin weights when the
    body loads: 8 mass morphs (muscle ×3, weight, belly, chest, waist, hips;
    smoothed, faded round the crotch) and 5 stretch morphs that keep a
    resized limb's skin even;
  - the figure is re-grounded after every change.
- 16 sliders, all symmetric: Proportions (height, head, neck, shoulders,
  chest, waist, hips, arms, hands, legs, feet) and Muscle & weight (arms,
  chest & back, legs, body weight, belly).
- 8 body types per base body, with per-gender values where builds differ:
  Superhero (stock), Lean, Average, Athletic, Muscular, Heavy, Elder,
  Youthful. Thumbnails rendered from the app.
- Iconographic proportions, with sources, offered as starting points:
  - daśatāla (Tālamāna canon; Gopinatha Rao, Appendix B);
  - ājānubāhu (Rāmāyaṇa 1.1.11), calibrated so the fingertips reach the
    kneecaps;
  - broad chest and lion waist (Rāmāyaṇa 1.1.10–11).
- New Body library tab: types, proportions, sliders with − / + steps, Reset
  body, and My bodies (save, apply, delete, export, import; akriti.bodies;
  IndexedDB v3).
- Everything adapts to the sculpted body:
  - the pose's contacts are detected before the change and re-solved on the
    reshaped body, in the same undo step;
  - fits (garlands, skull, hair, hand points) are measured in the Web Worker
    for each new shape and the items rebuild;
  - held items keep their real size in a bigger or smaller hand; head items
    scale with the head;
  - extra arms follow arm length, hand size and mass;
  - collision capsules are re-fitted.
- Undo: a slider drag is one step, and a type or proportion is one step.
  Sculpting never merges with a pose edit.
- Project format v5 (figure.shape; v4 → stock body). Pose format v3: pose
  files carry the contacts they made (validated) and whether they stood on
  the floor. Import re-makes the contacts on any body.
- Library tab row scrolls when it does not fit; library panel 320 px wide on
  desktop.

TESTS:
- Unit: 32 files, 383 tests pass. New or extended:
  - engine/rigging/bodyShape.test.ts (72). Both ends of every slider on both
    bodies: the body changes, no triangle turns over, the feet stay grounded.
    Also: joint orientations unchanged on every type; types distinct;
    ājānubāhu reaches the knees; idempotent; the stock shape restores
    exactly.
  - engine/posing/contacts.test.ts: prayer, tree, sitting, kneeling and chin
    mudra re-made at slider extremes and on every body type of both bodies.
  - engine/fitting/fitBody.test.ts: garlands and hair stay outside the
    reshaped skin, and the garland follows a heavier chest.
  - features/figures/bodyShape.test.ts (13): normalisation, keys, ranges and
    sources, undo steps, types vs proportions, gendered types, v5
    round-trip, v4 migration, invalid shapes, akriti.bodies.
  - modularFigure.test.ts: pose files v3 with validated contacts.
- e2e: 56 pass (desktop + Pixel 7). New in phase55.spec.ts (4):
  - type and slider: pose unchanged, fits measured in the browser,
    separate undo steps, survives a reload;
  - extra arms lengthen; a held trishul keeps its size; prayer palms meet
    and are re-made after a further sculpt;
  - ājānubāhu, reset, My bodies;
  - touch: a type and a slider in the bottom sheet.
- Visual audit (npm run audit:bodies): 27 presets on all 16 body types
  (8 types × 2 bodies) with crown, jata, mala and trishul, front and ¾
  views. Checked heavy (both), muscular, youthful and elder closely: palms
  meet, the tree's hands join overhead, knees down, items seated, no folded
  skin.

HAPPY PATH:
1. Library → Body: Heavy (masculine). Switch to the feminine body and pick
   Elder.
2. Raise Muscle: arms, Head size and Hand size.
3. Apply Prayer: the palms meet. Add a crown, jata, trishul and a flower
   garland: the crown and hair sit on the bigger head, the trishul in the
   bigger fist, the garland over the chest.
4. Save to My bodies. Reset, then re-apply it.
5. Reload: body, pose and items are restored.

WIN CONDITION: PASS
- 8 body types per base body (≥ 6); every slider visibly changes the body
  (automated, both ends).
- Sculpting never changes joint angles (automated on every type).
- Contacts hold at slider extremes (automated).
- Items, hair and garlands stay out of the skin at those extremes
  (automated).
- v5 files round-trip; v4 files open unchanged (automated).

KNOWN LIMITATIONS:
- Elder has no stoop. Posture is a pose, not a shape, so the type changes
  mass and proportions only.
- Hip width cannot go below 0.92: narrower folds the feminine crotch. Full
  weight presses the inner thighs together (skin touching skin is not
  prevented, only folding).
- On extreme shapes a garland's smooth curve can pass up to about 40 % of
  its bead radius closer to the skin than the drape's nodes. The test allows
  0.6 × the rendered radius; stock bodies keep 0.8 ×.
- A new shape is fitted in about 1.5 s in the background. Until then the
  items use the base body's fits and may visibly settle.
- Body-type thumbnails are static images. Re-render them (npm run
  thumbs:bodies) after changing a type.
- Iconographic proportions are approximations of textual descriptions, not
  measured canons. Their sources are cited in the panel.
- Sculpting is symmetric: no per-side sizes.

ARCHITECTURAL DECISIONS:
- ADR 0012:
  - shapes as data;
  - sizes, lengths and generated morphs, instead of non-uniform scaling or
    authored meshes;
  - stretch morphs for lengths;
  - smoothed mass;
  - ranges tested for mesh folding at both ends.
- The body key (<body>~<shape>) names a body everywhere: fits, contacts and
  item placement.
- Fit data is kept in the units of the bone it hangs from (shape size
  divided out).
- Pose files carry measured contacts instead of a body shape.

FILES / MODULES CHANGED:
- New:
  - types/bodyShape.ts;
  - data/bodies/ (shapeParams, bodyTypes, iconographic);
  - engine/rigging/bodyShape.ts (+ test);
  - features/figures/shapeActions.ts, bodyLibrary.ts (+ bodyShape.test);
  - persistence/bodySchemas.ts, repositories/bodyRepository.ts;
  - data/assets/storedFits.ts;
  - components/panels/BodyTab.tsx;
  - scripts/render-body-thumbs.mjs, scripts/audit-bodies.mjs;
  - public/thumbs/bodies/*.webp;
  - e2e/phase55.spec.ts;
  - docs/decisions/0012-body-shape-engine.md.
- Changed:
  - engine/scene/FigureModel.tsx (shape, body key, refit, item size),
    figureParts.ts, figureRuntime.ts, TestHooks.tsx;
  - engine/rigging/limbRig.ts (morphs, setShape);
  - engine/fitting/fitInput.ts, fitBody.ts, hairDrape.ts (bone units);
  - features/posing/contactActions.ts (carry over shapes; measure for pose
    files);
  - features/accessories/attachmentActions.ts;
  - features/projects/projectDocument.ts, projectService.ts;
  - persistence/schemas.ts (v5, pose v3, contact schema), migrations,
    database.ts (v3);
  - store/figureStore.ts, historyStore.ts, workspaceStore.ts;
  - components/panels/LibraryPanel.tsx;
  - components/layout/WorkspaceViewport.tsx;
  - src/test/rigLab.ts (buildShapedLab);
  - contacts.test.ts, fitBody.test.ts, modularFigure.test.ts;
  - docs: PHASES, ARCHITECTURE, DATA_MODEL, TESTING, ASSET_PIPELINE,
    MOBILE_UX.

NEXT PHASE:
- 5.8 — Hair & flowing items: pose-aware drape for hair, malas, garlands,
  the pasha rope, the damaru cord and the serpent; strand rendering; a japa
  mala in the hand; a garland held in two hands.

RESUME INSTRUCTIONS:
- npm install; npx vite --port 5173 (http://127.0.0.1:5173/).
- npm test (383), npm run typecheck, npm run test:e2e (56).
- Read docs/PHASES.md → Phase 5.8, and ADRs 0011 (in-browser fitting) and
  0012 (shapes).
```
