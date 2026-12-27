PHASE: 13 (Roadmap 2) — Clothing engine II: full drape
STATUS: COMPLETE. Approved with Phase 13.5 on 27 Dec. The saree's look is redone in Phase 13.8. On the `gallery` branch.

IMPLEMENTED:
- **Skirts that hang free.** A skirt hangs from the bottom edge of a short
  fitted yoke round the hips. It is a grid of cloth settled in the drape
  worker as the bones move from rest into the pose, against the legs and
  the floor. It takes three forms:
  - a tube welded at its seam: **the lehenga**, its hem 2.6 times the waist,
    gathered at the top into 20 folds;
  - a wrap, round once and on over itself, its ends free, so it opens at the
    front when the legs part: **the veshti** to the ankles, **the tiger
    skin** and **bark cloth**. The outer layer is kept over the inner one;
  - worn kaccha: **the dhoti draped as one cloth**. Its hem's middle at the
    front and at the back is joined under the crotch, so each half goes
    round a leg and in a wide stance the cloth spans between the legs (the
    V that Phase 10 left).
- **The nivi saree,** three pieces worn together:
  - the skirt to the feet, with seven pressed knife pleats at the front that
    keep their depth to the hem;
  - the pallu, from the right of the waist across the breast and over the
    left shoulder, down the back;
  - a breast band (kuchabandha).
- **Cloth over cloth.** Skirts settle first, and every other hanging part
  (a pleat fan, the pallu, the uttariya's end) is kept outside the skirt,
  stage by stage as both settle.
- **The solver,** for all hanging cloth: cloth grips the skin (it stays on a
  cross-legged lap); cloth taut over a knee is lifted clear between its
  points; points near the skin are pushed out every few passes.
- **Wind.** The uttariya's end, the pleat fan, the pallu and the skirts all
  blow downwind, clear of the body (Body → Hair → wind).
- **Hides and bark,** drawn in code instead of a weave:
  - a tiger's stripes, a deer's spots, a blackbuck's pale patches and
    bark's fibres, from noise on where the cloth lay at rest;
  - an uneven hem for a hide's or bark's edge;
  - the 3D model keeps the marks in its vertex colours.
- **New garments:** Veshti to the ankles, Lehenga, Dhoti (kaccha, draped),
  Saree (nivi) with its pallu and breast band, Tiger skin, Deer skin
  (ajina), Bark cloth (valkala) and a bark upper cloth.
- **Studies** in the library's preset scenes, each a starting point:
  - Veshti to the ankles; Lehenga;
  - Saree (one woman), and Sita, Lakshmi and Parvati in sarees. Sita in
    yellow silk with a red border, as Valmiki has her carried off (Aranya
    Kanda 52) and found by Hanuman (Sundara Kanda 15). Lakshmi in red,
    Parvati in green, as they are commonly painted;
  - the draped dhoti in horse stance;
  - Hides and bark: Shiva in a tiger skin, a sage with a deer skin, Rama in
    bark cloth (Kaikeyi brings the bark garments, Ayodhya Kanda 37).

MEASURED (stress bench: both bodies, standing, walking, a wide stance,
seated, kneeling, cross-legged):

| Garment | Inside the body, at most | Worst case | Drape time (desktop) |
|---|---|---|---|
| Veshti | 0.6% | | 0.9 s |
| Lehenga | 0.6% | 1.2%, heavy body cross-legged | 1.1 s |
| Saree | 0.6% | 1.1%, heavy body cross-legged | 1.1 s |
| Draped dhoti | 1.1% | 2.2%, heavy body cross-legged | 1.0 s |
| Tiger skin | 0.4% | paws 3% cross-legged | |
| Bark cloth | 0.6% | | |

Cross-legged, most of what lies inside is cloth caught between the crossed
legs. The Phase 10 studies and the published pieces are unchanged.

TESTS:
- Unit: 852 pass (33 skipped), 66 files. Typecheck passes. New or extended
  this phase:
  - `skirts.test.ts`: each form's sheet (tube, gathers, pleats, wrap,
    kaccha, the ragged hem); every skirt settled in the hard poses on both
    bodies, inside the body's limit; the wrap's outer layer stays over the
    inner one; the draped dhoti spans between the knees in horse stance, its
    fan in front of it; every skirt leans with the wind.
  - `garments.test.ts`: the pleat fan blows with the wind.
  - `textiles.test.ts` (new): each hide pattern covers part of the cloth,
    bark's streaks run down it, the marks scale and repeat exactly.
  - `modelExport.test.ts`: a tiger skin's stripes are in the vertex colours.
- End to end: `e2e/phase13.spec.ts` (new). The saree study hangs from the
  hips to the feet with the pallu over the left shoulder, and is the same
  after a reload. The pallu streams downwind. The draped dhoti's cloth spans
  the legs with its fan in front. The hides study's 3D model has vertex
  colours on the hides and bark and none on the veshti. Full suite: 119 passed, 0 failed (77 skipped:
  desktop-only and mobile-only tests on the other device).

HAPPY PATH:
- Library → Scene → Presets: *Sita, Lakshmi and Parvati in sarees*. The
  skirts hang to the feet with the pleats in front, and the pallu goes over
  the left shoulder.
- Body → Hair: set the wind. The pallu and the skirts blow with it.
- *Kaccha dhoti draped as one cloth*: in horse stance the cloth spans
  between the legs, with the fan of pleats in front.
- *Hides and bark*: the tiger's stripes and the bark's fibres. Export a 3D
  model and open it in a viewer: the marks are there.

WIN CONDITION: PASS. Skirts, the saree, the ankle-length dhoti, the hides
and bark cloth drape on both bodies in the hard poses. They follow the
wind, and they survive export.

KNOWN LIMITATIONS:
- **The saree's look** (your review, 27 Dec). The breast band hugs each
  breast like paint. The pallu is a stiff board. The pleats are a thin strip
  that does not fan out, there is no tuck at the waist, and there is one
  motif with no woven border or pallu of their own. It is redone in its own
  phase, 13.8, after 13.7 makes the default woman softer.
- Cloth over cloth is one way: hanging parts lie over skirts, but two
  skirts on one figure do not see each other.
- The published pieces keep the fitted dhoti. Moving Rama and Lakshmana to
  the draped one is your call.
- Drape times are measured on a desktop. On a phone a full drape is
  slower; the low-quality setting for older phones is still planned.
- The buti (small woven flowers) are not in the exported 3D model.
- The elephant hide of Gajasurasamhara is moved to Phase 16. Shiva holds it
  stretched behind him, which needs cloth pinned to the hands.

ARCHITECTURAL DECISIONS:
- ADR 0020: skirts hung from a yoke (tube, wrap, kaccha); cloth over a
  skirt, settled stage by stage; hides and bark drawn in code and exported
  as vertex colours.

FILES / MODULES CHANGED:
- Engine: `clothSolve.ts` (joins, cloth over skirts, grip, lift, recorded
  stages), `drapeSolve.ts` (skirts settled first), `figureGarments.ts`
  (skirt sheets, the kaccha sheet, the hemless yoke, ragged hems),
  `textiles.ts` (hide and bark patterns).
- Data: `garments.ts` (the new garments), `sceneTemplates.ts` (the studies).
- Export: `modelExport.ts` (hide marks as vertex colours).
- UI: `SoftItemControls.tsx` (the wind's help text).
- Tests: `skirts.test.ts`, `textiles.test.ts` (new), `garments.test.ts`,
  `modelExport.test.ts`, `e2e/phase13.spec.ts` (new).
- Tools: `scripts/garment-bench.mjs` (the new studies; `scene@figure`).
- Thumbnails for the six studies.
- Docs: PHASES2, ARCHITECTURE, DATA_MODEL, TESTING, ADR 0020, this report.

NEXT PHASE:
- Phase 13.5, Character classes: rakshasas, vanaras (monkey-faced or
  masked), devas, Hanuman. You approve 13 and 13.5 together.

RESUME INSTRUCTIONS:
- `git checkout gallery`, `npm ci`, `npx vitest run`, `npx playwright test`
  (`--workers=2` on a busy machine).
- `npx vite --port 5173`, then Library → Scene → Presets → the clothing
  studies.
- Stress bench: `node scripts/garment-bench.mjs http://127.0.0.1:5173/ <out>
  study.saree,study.skins@1 <poses> stock,heavy`.
