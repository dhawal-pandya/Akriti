# Phase 5.8 report — Hair & flowing items

```text
PHASE: 5.8 — Hair & flowing items
STATUS: COMPLETE

IMPLEMENTED:
- One drape engine for every soft item (ADR 0013), in-house, in a Web
  Worker:
  - position-based dynamics on point chains (pins, holds, bend stiffness,
    lift and spread for flying locks), with world gravity and wind;
  - deterministic: each drape is a function of body, shape, pose, items and
    wind, and is never saved;
  - collides with the skinned body itself: a ~1 cm subsample, skinned to
    each pose, crease-aware, with capsules as the deep-inside backstop.
    The first version (rigid per-bone patches) let hair into bent shoulders
    and was replaced;
  - coarse drapes while things change (at most every 100 ms), a full drape
    250 ms after the last change; never on orbit.
- Strand hair:
  - guide chains rooted on the measured skull fit;
  - thousands of drawn strands between them, as smooth curves at about
    1.5 cm a segment (finer for curls), with volume, wave, curl helix and
    flyaways, all kept out of the skin;
  - camera-facing ribbons with Kajiya–Kay shading in one draw call per
    head, so the highlight slides as the camera turns;
  - hair frames the face: strands keep to their side of the parting, and a
    keep-out zone sends hair round the face, not over it;
  - braids (lobed) and locks (tapered tubes) along their guides.
- Hair styles (data in hairStyles.ts): short, long, curly, ponytail (tied,
  tie height), braid, two braids, jata (topknot plus hanging locks), flowing
  locks (Nataraja), wild loose hair (Kali). Bun stays solid. Hair grows
  below a crown or band.
- Hair settings per hair item: length (20–250 %), volume, curl, wave,
  parting (left / centre / right / back), flyaways, tie height, and colour
  (10 swatches plus any colour). Undoable and saved.
- Flowing items:
  - rudraksha mala, necklace, flower garland and mund mala hang and swing
    with the pose from where they rest on the shoulders;
  - the serpent rests on the shoulders with its hanging part free;
  - the pasha's rope tail and the damaru's two cords and beads.
- New items: japa mala (hangs from the hand) and a garland held in two
  hands (its far end pinned in the other hand's grip).
- Wind: direction and strength for the whole composition, in the hair
  panel. Undoable and saved.
- Detail: Solid / Low / Medium / High (strand count; Solid turns the drape
  off). LocalStorage; Low by default on touch screens.
- Every new figure starts with hair: short on the masculine body, long on
  the feminine. Switching body swaps it while it is still untouched.
- Project format v6: attachment.hair, scene.wind (v5 → still air).

TESTS:
- Unit: 34 files, 400 tests pass. New:
  - engine/drape/drape.test.ts (12, real meshes, both bodies):
    - nine soft items in five poses (standing, bending, kneeling, front
      kick, star jump) stay outside the posed skin: chains within 4 mm,
      drawn strands within 1 cm (creases);
    - deterministic to the byte;
    - wind and gravity pull the way they say.
  - features/accessories/hairAndWind.test.ts (5): default hair and the swap
    on a body change; hair settings, undo, reset; every soft catalogue item
    has a usable plan; wind clamping, undo, v6 round-trip, v5 migration,
    invalid input rejected.
- e2e: phase58.spec.ts (3: desktop × 2, mobile × 1):
  - drapes arrive after each change and none fail;
  - hair settings, wind, undo/redo and reload;
  - default hair follows the body; held garland and japa mala;
  - touch controls, and Low detail by default on a touch screen.
  Earlier specs updated for the default hair.
- Visual audit (headless renders, both bodies): every style front, ¾ and
  back; bending; held garland in the prayer pose; rudraksha with jata.

HAPPY PATH:
1. New project: the figure has short hair. Add long hair and a rudraksha
   mala.
2. Bending: the hair falls past the face and the mala hangs away from the
   chest.
3. Wind from the left: hair and mala stream right.
4. A japa mala in a hand hangs from the fingers.
5. Orbit: the hair is full from every side.
6. Save and reload: everything is identical.

WIN CONDITION: PASS
- Hair and flowing items drape with the pose (automated in 5 poses × 2
  bodies, and in the app).
- Wind and gravity act as set (automated).
- Settings and wind survive save, reload and export (automated, v6).
- Works with every body type and sculpt: the skin subsample is read per body
  key, so sculpts collide.
- Orbiting never re-drapes; drapes run off the main thread.

KNOWN LIMITATIONS:
- Drawn strands can sit a few millimetres into a pinched crease (a folded
  elbow, the neck under a tilted head).
- The floor is not a collider: very long hair in a low pose can pass through
  it.
- Extra arms collide only through their capsules.
- While a joint is dragged, the coarse drape grows strands without collision;
  the full drape follows 250 ms after the drag ends.
- Flowing locks are a stylised fan of tapered tubes. Curly hair at Low
  detail looks sparse.
- Hair under a crown is a simple rule (roots below the band), not a
  per-crown fit.
- Measured on a laptop: a full drape of long hair and a mala takes about
  130–210 ms in the worker. Phones get Low detail by default. Not measured on
  a real phone.

ARCHITECTURAL DECISIONS:
- ADR 0013:
  - drapes are recomputed, never saved;
  - one soft-item table;
  - colliders are the skinned body, not per-bone patches;
  - hair is guides plus drawn strands;
  - the worker schedules coarse drapes, then a full one.
- Soft items are built per instance and freed on removal; everything else
  is still cloned from the asset cache.

FILES / MODULES CHANGED:
- New:
  - engine/drape/: bodyColliders, softChain, hairGuides, strands,
    softParts, drapeSolve, drape.worker, drapeClient, drapeScheduler,
    drapeFrames, drape.test;
  - engine/attachments/strandHair.ts;
  - data/assets/hairStyles.ts;
  - components/panels/SoftItemControls.tsx;
  - features/accessories/hairAndWind.test.ts;
  - e2e/phase58.spec.ts;
  - docs/decisions/0013-hair-and-flowing-items.md.
- Changed:
  - types/figure.ts (HairParams, Wind);
  - figureStore (wind) and historyStore (wind in undo);
  - workspaceStore (hair detail);
  - persistence/schemas.ts and migrations (v6);
  - projectDocument (default hair, wind);
  - attachmentActions (hair settings; default hair follows the body);
  - catalogue (7 items);
  - figureParts (soft builds);
  - FigureModel (drape scheduler);
  - ornamentBuilders (garlands build from any loop);
  - hairBuilders (shared pieces, solid fallbacks);
  - assetKit (hair materials, tapered tube);
  - AttachmentInspector, TestHooks, WorkspaceViewport;
  - e2e phase3 and phase5 specs.

NEXT PHASE:
- Phase 6 — Advanced figure & scene composition: up to 3 figures on desktop
  (1 on mobile), whole-figure transforms and duplication, lighting presets,
  background, floor and grid, orthographic view, measurement guides.

RESUME INSTRUCTIONS:
- npm install; npm run dev. npx vitest run; npx playwright test.
- Phase 6 starts by moving the single-figure store to a list of figures.
```
