PHASE: 10 (Roadmap 2) — Clothing engine I: fitted garments and hanging cloth
STATUS: COMPLETE — gate approved on 26 Dec 2026, as built. On the `gallery` branch.

IMPLEMENTED:
- **The engine** (approach in [ADR 0018](../decisions/0018-garments-fitted-and-hanging.md),
  amended):
  - *Fitted cloth*, cut from the body's own skin and shaped into cloth that
    bridges over the muscles. Three kinds of cut: a top and a bottom level;
    a band from one place to another (the uttariya); a region of joints.
  - *Built in a background worker, in layers*, and cached. An upper garment
    bridges the creases of the one beneath. About 0.3 s a garment; changing
    a garment or body type never freezes the screen.
  - *Rolled edges:* a waistband with its border on top, and turned hems.
    The kaccha's tuck shows as gathered folds up the back.
  - *Hanging cloth:* pleat fans, hanging ends, and loops pinned at both
    ends. Each is settled by the cloth simulation after every pose change,
    rides the garment it hangs from, and lies on the floor when seated or
    kneeling.
  - *The cloth gives way.* Where a hand, a calf or a thigh presses into a
    fitted garment, the cloth moves back towards its own skin, just clear of
    the part pressing on it. Where the body touches itself (thighs
    together), the cloth goes under, as cloth does.
  - *Thickness:* hanging cloth is drawn with two faces joined round the
    edge, so it is not paper-thin up close.
  - *Publishing:* opened by the publish script, hanging cloth is settled
    finely (about five times the work).
- **Textiles drawn in code:**
  - gold zari borders with an inner line and a fine weave;
  - buti, small five-petalled flowers fixed to the cloth as it moves;
  - silk that shines and cotton that stays matte.
- **The 3D model export** keeps the borders (baked into textures) and the
  give.
- **Garments in the project file:** per figure, with optional colours.
  Project format version 8; version 7 files open with bare figures.
- **First garments**, each in a clothing study scene:
  - Rama: the orange kaccha dhoti with its pleat fan, and the yellow
    uttariya from the left shoulder to the right hip, its end hanging there
    (Valmiki 5.35.16, 1.1.9–11);
  - Ravana: the yellow silk dhoti with red buti and a white hip sash with
    gold buti, knotted at the hip (Valmiki 5.10.7, 5.10.26–27, 5.49.4);
  - the red girdle (kati-bandha) with loops on the thighs, over the silk
    dhoti.
- **Stress bench** (`node scripts/garment-bench.mjs`): every study on its
  own body and a heavy one, in seven hard poses. Each garment is scored by
  how much of it lies inside the body, as drawn, and front and side views go
  into a contact sheet.

TESTS:
- Unit: 715 pass (1 skipped), 59 files. New or extended this phase:
  - `src/engine/garments/garments.test.ts`: layers, cuts, rolls; the pleat
    fan outside the body and above the floor, normally and finely settled;
    the give posed as the GPU poses it, leaving under a third of the
    clipping kneeling, cross-legged and in a lunge, never pressing past the
    skin.
  - `src/data/garments/garments.test.ts`: the catalogue, per-figure garments
    and undo, saving, the version 7 → 8 step, the study scenes.
  - `src/export/modelExport.test.ts`: the border baked into a texture at the
    right distances; the give baked into a posed body; exactly three.js's
    own skinning when there is none.
- End to end: full suite 109 passed (67 skipped: desktop-only and
  mobile-only tests on the other device). `e2e/phase10.spec.ts`, 3 tests:
  Rama dressed and still dressed after a reload; the fan seated; the GLB
  carries each garment with its border textures.
- Stress bench, 42 cases (three studies × stock and heavy × seven poses):
  - fitted cloth after the give: at most 0.33% inside the body (up to 12.8%
    without the give);
  - hanging cloth: at most a few points (the girdle's loops cross-legged on
    the heavy body).
- Typecheck passes.

HAPPY PATH:
- Library → Scene → Presets → *Rama in dhoti and uttariya (clothing study)*.
  Then Poses → Sitting, Kneeling, Lunge, Easy seat: the pleats fall between
  the knees or onto the floor, and no knee, calf or hand comes through the
  cloth. Body → Type → Heavy: the garments are rebuilt for the shape.
- *Ravana's dress* and *Dhoti and girdle*: the silk with its flowers, the
  sash, the girdle's loops.
- Settings → Export → 3D model: the GLB shows the borders in any viewer.

WIN CONDITION: PASS on the stress bench, both bodies and a heavy body type;
the garments read correctly beside the references (approved at the gate,
26 Dec 2026).

KNOWN LIMITATIONS:
- **The crotch** stays wrapped round each leg, so a wide stance shows a V
  between the legs, as on many bronzes. Moved to Phase 13, where the dhoti is
  draped as one cloth. Two ways were tried here and dropped: blending the
  skin weights across the crotch let the body through the cloth, and a
  pinned cloth web sat as a taut shelf in wide stances.
- The fitted cloth cannot slide over the body or bunch: behind a bent knee
  it stretches like skin.
- The model export carries the borders but not the buti.
- Hanging cloth can leave a point or two against the body in the hardest
  poses on a heavy body (the girdle's loops cross-legged).
- Studio controls for clothes (putting garments on, picking colours) come
  later, with clothes as a studio feature. For now the studies are scenes.

ARCHITECTURAL DECISIONS:
- ADR 0018 amended: worker builds in layers, more kinds of cut, rolled
  edges, the give, export textures, the bench, and the crotch deferred to
  Phase 13.
- The give runs in the drape worker with each drape. It is an offset per
  vertex in bind space, added by the shader before skinning, so the cloth
  is posed exactly as the body is. It is measured from the bare skin (the
  garments' cover would put every garment inside itself).
- The model export bakes cloth borders into textures read by the same two
  distances the shader uses, so a new border style needs no export code.

FILES / MODULES CHANGED:
- New: `src/engine/garments/clothYield.ts`, `garmentBuild.ts`,
  `garment.worker.ts`, `scripts/garment-bench.mjs`, this report.
- Changed: `fitted.ts`, `garmentSurface.ts`, `figureGarments.ts`,
  `textiles.ts`, `clothSolve.ts`; the drape worker, client, scheduler and
  solve; `FigureModel.tsx`, `TestHooks.tsx`; `modelExport.ts`; schemas and
  migrations (version 8); `garments.ts`, `sceneTemplates.ts`;
  `scripts/publish-gallery.mjs`; the study thumbnails.
- Tests: `garments.test.ts` (engine and data), `modelExport.test.ts`,
  `composition.test.ts`, `e2e/phase10.spec.ts`, `e2e/global.d.ts`.
- Docs: PHASES2, ARCHITECTURE, DATA_MODEL, TESTING, ADR 0018.

NEXT PHASE:
- Phase 11, Character kit: what Ravana needs (ten heads, twenty arms, his
  jewellery and weapons), and Apasmara.

RESUME INSTRUCTIONS:
- `git checkout gallery`, `npm ci`, `npx vitest run`, `npx playwright test`.
- `npx vite --port 5173`, then `node scripts/garment-bench.mjs` for the
  stress bench (writes `test-results/garment-bench/`).
