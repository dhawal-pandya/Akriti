PHASE: 13.9 (Roadmap 2) — Second piece: Rama shoots Vali
STATUS: COMPLETE, waiting for your approval. On the `gallery` branch.

IMPLEMENTED:
- **A reference board** ([references/vali.md](../references/vali.md)), from
  Valmiki's Kishkindha Kanda 12, 14 and 16. The moment: Vali gaining,
  Sugriva giving way and looking about for Rama (16.26–27, 16.31), Rama at
  full draw at Vali's chest (16.33, 16.35). Valmiki names no wrestling hold
  and no stance for Rama; both are our staging.
- **The wrestling,** reworked twice from your notes:
  - first an upright grapple, which read as an aggressive hug;
  - then, from your kushti photo, the head-to-head lock;
  - then spread further apart, leaning in fully: back legs straight on the
    balls of the feet, front knees deep, brow to brow.

  Their arms over each other's necks cross behind the heads, away from
  Rama. Their hands are low on his side (Vali's at Sugriva's ribs,
  Sugriva's gripping Vali's forearm), so both faces show in profile and the
  garland hangs free. Vali is higher, pressing down; Sugriva is lower, his
  face turned towards Rama. Four scene links place the hands in an order
  where no goal moves once its hand has reached it.
- **Rama on one knee,** drawing to the ear, turned and aimed so the arrow's
  line meets Vali's heart; **Lakshmana** crouched beside him, the bow in
  his left hand and an arrow ready at his side in his right.
- **The drawing hand, fixed in every bow pose** (your note on the bent
  hand). The solver held the string's line through the hooked fingers but
  let the hand roll about it, and it had settled palm out, the wrist bent
  back. It now also turns the palm to the face. The four drawing poses are
  solved again (Rama standing and kneeling, the archer standing and
  kneeling), and the *Rama and Ravana* piece is published again with the
  hand.
- **Lakshmana's arrow hand** (your note): it hangs at his side, the wrist
  straight, the fist's grip carrying the arrow ahead, instead of bending the
  wrist 45° to point it.
- **Tails caught mid-lash** (your note: "an actual dynamism"). A tail has two
  new settings:
  - *Lash* (`wave`): the tail is bent joint by joint, so it never
    stretches. A wave runs down it from side to side and up and down, its
    bends growing and tightening towards the tip, as a whip's, so the end
    flicks back.
  - *Swing* (`swing`): the whole arc is tipped over to the figure's left or
    right.

  Both are sliders in the tail's panel. In the piece the two tails thrash
  in different ways.
- **A breeze** across the scene swings Sugriva's garland out from his chest
  and stirs the tails and the locks.
- **Scenery:** a new item category for things that stand in the scene on
  their own, with a *Bush* (1.15 m) and a *Bush, low* (0.7 m):
  - leafy clumps over dark cores;
  - leaves coloured light at the tips and dark within;
  - the same bush on every load;
  - three draws each.

  Items → Scenery stands one on the ground in front of the figure, facing
  it. Five of them hide the brothers in the piece.
- **A scene figure's worn-item settings merge with its character's,** item
  by item, so a scene can swing a tail and keep its fur colour.
- **The piece is published** (`public/gallery/rama-vali/`): its model, cover,
  card, share image and view.

TESTS:
- Unit (Vitest): 1001 passed, 33 skipped, before publishing; the one
  failure then was the unpublished piece, which publishing fixes. New and
  changed:
  - the piece's aim (the arrow within 5 cm of Vali's heart, clear of
    Sugriva);
  - the scene's links and overlaps;
  - the four new poses' targets and contacts;
  - every drawing hand's palm within 45° of the face;
  - the tail's swing and lash (the old shape unchanged, mirrored, never
    stretched, a whip's sway);
  - the bushes' size, ground, colours and seeding;
  - `placeInScene`.
- Browser (Playwright, desktop): `e2e/phase139.spec.ts` (a bush from Items →
  Scenery, then undo) and `e2e/phase135.spec.ts` pass.

HAPPY PATH:
- Open the gallery and choose *Rama shoots Vali*. The brothers are locked
  head to head, their tails lashing and Sugriva's garland swinging. Rama,
  down on one knee behind the bushes, draws at Vali's chest; Lakshmana
  crouches beside him.
- Open it in the studio and move the camera: the arrow points at Vali's
  heart and clears Sugriva.
- In the studio: Items → Scenery → *Bush* stands a bush in front of the
  figure. Body → a vanara's tail → *Swing* and *Lash* whip it about.

WIN CONDITION:
- PASS: the piece is built, staged as Valmiki tells it where he says, its
  staging documented where he does not, tested and published.

KNOWN LIMITATIONS:
- The tails' lash is drawn, not simulated: a frozen moment, as the wind is.
- From the side, Sugriva's tail tip comes down close to his shoulder.
- No ground, trees or forest backdrop yet: they wait for Phase 15.
- Rama's drawing arm hides part of his face from the piece's camera, as a
  draw to the ear does from his right.
- The string grips of the two plain archers loosened to 12–17 mm (20
  allowed) when the palm was turned to the face.

ARCHITECTURAL DECISIONS:
- Scenery is a catalogue category with no mounts, placed only as scene
  objects. It needs no new kind of object.
- The drawing hand's roll is part of the second-hand solve. It is not fixed
  in the grip shapes, so any hand that draws a string gets it.
- A tail's lash is built into its rest shape (bent joint by joint), which
  the soft chain then holds as it does any carriage. There is no motion.

FILES / MODULES CHANGED:
- `src/engine/attachments/sceneryBuilders.ts` (new),
  `proceduralAssets.ts`, `src/data/assets/catalogue.ts`,
  `src/features/accessories/attachmentActions.ts` (`placeInScene`),
  `src/components/panels/ItemsTab.tsx`.
- `src/engine/drape/softParts.ts` (`tailRest`), `src/types/figure.ts`,
  `src/persistence/schemas.ts`, `src/data/assets/hairStyles.ts`,
  `src/components/panels/SoftItemControls.tsx` (*Swing*, *Lash*).
- `src/test/poseAuthoring.ts` (the drawing palm),
  `src/data/presets/actionPoses.ts`, `actionPoses.data.ts`,
  `actionPoses.generate.test.ts`.
- `src/data/characters/characters.ts` (`withCharacter` merges worn-item
  settings), `src/data/scenes/sceneTemplates.ts`, `src/data/gallery/pieces.ts`.
- Tests: `sceneTemplates.test.ts`, `itemStudio.test.ts`, `tail.test.ts`,
  `e2e/phase139.spec.ts`.
- `public/gallery/rama-vali/` (new), `public/gallery/rama-ravana/`, two scene
  thumbnails (*Archer*, *Archer and spearman*).
- Docs: PHASES2, DATA_MODEL, ARCHITECTURE, TESTING, this report.

NEXT PHASE:
- Back to Phase 13.7 (faces and builds): references, more face sliders,
  face types for women and men, more builds. Then Phase 14, the vahanas.

RESUME INSTRUCTIONS:
- `git checkout gallery`, `npm install`, `npm run dev`; the piece is at
  `/gallery/rama-vali/`.
- The scene is `deity.rama-vali` in `src/data/scenes/sceneTemplates.ts`; its
  poses are re-solved with `AKRITI_WRITE_POSES=1 AKRITI_POSES=<ids> npx vitest
  run src/data/presets/actionPoses.generate.test.ts`.
- If a pose changes, rerun the scene's tests with `AKRITI_AIM=1` for the
  aim, then publish with `node scripts/publish-gallery.mjs
  http://127.0.0.1:5173/ rama-vali`.
