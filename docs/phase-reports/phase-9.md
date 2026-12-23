PHASE: 9 (Roadmap 2) — Look development
STATUS: COMPLETE — gate approved on 23 Dec 2026 after one round of changes
(see WIN CONDITION). On the `gallery` branch.

IMPLEMENTED:
- **Reflections** (`engine/rendering/reflections.ts`): each light preset's
  surroundings are built in code (sky, ground, a softbox per light, strips
  overhead) and turned into an environment map. Only metals and polished
  stones take it. Used in the studio, in exports and in the gallery viewer.
- **The Pandal light:** softly warm floods from the front and above, a glow
  behind the head, dim surroundings. Made less warm after the first review.
- **Metals and stones:** gold, steel and copper fully metallic; crown and
  necklace stones are clear-coated rubies.
- **Skin that lets light through** (`withSkinShading`): direct light wraps
  past the shadow's edge, red furthest, so skin turns warm into shade. On
  clay, tinted and textured skin, and on extra arms.
- **Clay keeps the body's detail** (`clayFor`): the body's normal maps
  (creases, the lines of the lips and lids) and the painted eyes now show
  in clay too.
- **Finishes** (Scene → Finish): *As is*, *Bronze*, *Stone*, over
  everything in the composition: bodies, extra arms, hair, ornaments and
  held items. Saved with the project; scenes can ask for one.
- **Iconographic skin colours** beside Custom RGB: Shyama (`#3e3846`, for
  Rama and Krishna), Nila, Kala, Bhasma, Gaura.
- **Face expressions** (Body → Face): *Neutral*, *Serene*, *Smile*,
  *Fierce*, with a strength.
  - After the first review the scale was widened: about 50% is the usual
    look (where a new expression starts), 100% the extreme (Serene's eyes
    closed, a squinting grin, a wide-eyed glare). The first version's 100%
    now sits near 40%.
  - Each expression is stored in four steps that fill in turn, so the lids
    stay on the eyeball at every strength.
  - The browser measures each body's face at load (eyes, brows, nose tip,
    the line between the lips, the corners of the mouth) and builds the
    shapes from those landmarks. They fit both bodies and every body shape.
  - The eyelids turn over the eyeball and never enter it. The brow mesh,
    which also holds the lashes, moves with the skin.
  - Saved per figure, undoable, autosaved; duplicates copy it; scenes can
    set a face (and a skin colour) per figure.
- **Reference boards**, [Rama](../references/rama.md) and
  [Ravana](../references/ravana.md): Valmiki's descriptions verse by verse,
  checked against the Sanskrit, what each means in the studio, and
  open-access images to compare with (linked, not copied).
  - They settle the facts behind the navel-or-heart question: in Valmiki
    the Brahmastra falls on Ravana's chest and tears his heart (Yuddha
    Kanda 6.108.17–18). The nectar in the navel is Tulsidas.

TESTS:
- Unit: 641 pass (1 skipped). New this round:
  - `faceExpressions.test.ts` (12, on both real bodies): landmarks; one
    morph per expression, added once; only the face moves; lids stay out of
    the eyes; corners and brows move the right way; the brows follow the
    skin.
  - `faceExpression.test.ts` (8): data, undo, per-figure faces, duplicates,
    save and load, rejected values, scenes.
  - `figureMaterials.test.ts` (+3): clay detail, painted eyes, tinted clay.
  - `projectService.test.ts` (+1): a face change alone is autosaved. Writing
    the e2e test found that it was not; fixed.
  - Earlier in the phase: reflections, finishes, skin shading, finish
    saving.
- End to end: `e2e/phase9.spec.ts`, 3 tests (desktop), all passing:
  finishes on the body and extra arms, saved; the Pandal light and
  iconographic colours; a face expression and its strength on the body and
  brows, saved and undoable. Full suite: 104 passed, 0 failed (62 skipped
  by project: phone-only and desktop-only tests).
- Typecheck and production build pass.

HAPPY PATH:
- Body → Face → *Serene*, then *Fierce* at 40%; Scene → Light → *Pandal*;
  Scene → Finish → *Bronze*, *Stone*, *As is*; a crown and a trishul catch
  the light; Body → Skin → Custom → *Shyama*. Checked in renders on both
  bodies.

GATE RENDERS (for your review):
- Faces at the new scale, rows Serene / Smile / Fierce, columns 50% (front,
  three-quarter) and 100%: `cal-male.jpg`, `cal-female.jpg`.
- The Pandal light before and after cooling it (Nataraja above, the Rama
  study below): `gate9-pandal-before-after.jpg`.
- First round (before the review): faces at the old scale,
  `gate9-faces.jpg`.
- Nataraja under the Pandal light, *As is* / *Bronze* / *Stone*:
  `gate9-finishes.jpg`.
- A Rama study (Shyama, jata, broad shoulders, arms a little long, *Fierce*
  at 25%) under the Pandal light, textured above and clay below:
  `gate9-rama.jpg`.

  (The files are in the working session's scratch folder, not in the
  repository.)

WIN CONDITION: PASS
- Built and tested: yes.
- Your approval of the look, side by side with the boards: approved.
- First review (done): the Pandal light made less warm; expressions
  rescaled so 50% is the usual look and 100% the extreme.
- Shyama kept. Asked for next: pink eyelids, lips and fingertips with
  Shyama, and face colours in general (eyes, lips and so on): the first
  task of Phase 9.5.

KNOWN LIMITATIONS:
- Faces are shapes on the stock head mesh, which is low in detail: subtle
  expressions read best at three-quarter view, and a smile cannot open the
  mouth (there are no teeth or mouth interior).
- Not yet modelled from the boards: fangs, scars, sandal-paste designs
  (Phase 11, *Face and skin detail*). Face and body colours come in Phase
  9.5.
- Pores come only from the body's own normal maps; there is no extra
  micro-detail layer.
- The gallery viewer shows the published files: metals reflect, but the
  skin's light-through shading and expressions appear only after a piece is
  published again (with the Phase 9.5 canon pass).
- Silver and more set stones moved to Phase 11, with the jewellery sets
  that first use them.
- Extra heads (Phase 11) will need the figure's expression too (noted in
  that row).

ARCHITECTURAL DECISIONS:
- Expressions are generated, not authored: measured landmarks, smooth
  pushes weighted by the head's skin weights, stored as relative morph
  targets like the body shape morphs (ADR 0012's approach). Projects store
  only `{ expression, amount }`, so a file stays small and fits any body.
- Extra arms do not copy the face morphs.

FILES / MODULES CHANGED:
- New:
  - `src/engine/rigging/faceExpressions.ts` and test;
  - `src/data/defaults/faceExpressions.ts`;
  - `src/features/figures/faceActions.ts`, `faceExpression.test.ts`;
  - `docs/references/rama.md`, `docs/references/ravana.md`.
- Changed:
  - `FigureModel.tsx` (face morphs, `clayFor`), `figureMaterials.ts`
    (`clayFor`, clay detail), `limbRig.ts` (no face morphs on arms),
    `TestHooks.tsx` (`face`);
  - figure state: `types/figure.ts`, `figureStore`, `compositionStore`,
    `historyStore`, `compositionActions`, `schemas.ts`, `projectDocument`,
    `projectService` (autosave), `sceneTemplates`, `sceneDocument`;
  - `BodyTab.tsx` (Face sub-tab), `workspaceStore` (`face` section);
  - e2e: `phase9.spec.ts`, `helpers.ts`, `global.d.ts`.
- Docs: ARCHITECTURE, DATA_MODEL, MOBILE_UX, TESTING, PHASES2.

NEXT PHASE:
- After your approval at the gate: Phase 9.5 (canon pass on the three
  gallery pieces, then republish them with the new look), then Phase 10
  (clothing engine I).
- The navel-or-heart choice is still needed before Phase 12.

RESUME INSTRUCTIONS:
- `git switch gallery`; `npm ci`; `npx vite --port 5173`.
- Tests: `npx tsc -b --noEmit`, `npx vitest run`, `npx playwright test`.
- Render checks: Body → Face on both bodies, then Scene → Finish.
