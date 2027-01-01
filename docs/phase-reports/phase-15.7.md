PHASE: 15.7 (Roadmap 2) — Built props and courts
STATUS: PARTIAL, built and waiting for your review. On the `gallery` branch.
Every task is done. The phase stays open until you approve it.

FOR YOUR LOOK:
- In the studio:
  - Library → Items → **Props**: the plinth, the lotus pedestal, the throne,
    the chariot, Shiva's broken bow and its chest, the bed of arrows, the
    spring, the boat and the standing lamp.
  - Items → Weapons → **Pinaka**; Items → Held → **Padukas** and the **diya**.
  - Library → Scene → **Set**: *Janaka's court, Mithila*, *Ayodhya, the royal
    court* (indoors), *Kurukshetra, the armies drawn up* and *Kurukshetra,
    after the tenth day*.
- Renders:
  - the plinth and pedestal: /private/tmp/claude-501/s/294777824933/scratchpad/p157/sheet-st3.jpg
  - the throne: /private/tmp/claude-501/s/294777824933/scratchpad/p157/sheet-th2.jpg
  - the chariot and its horses: /private/tmp/claude-501/s/294777824933/scratchpad/p157/sheet-ch5.jpg
  - the bed of arrows: /private/tmp/claude-501/s/294777824933/scratchpad/p157/sheet-bed2.jpg
  - Pinaka, broken, and its chest: /private/tmp/claude-501/s/294777824933/scratchpad/p157/sheet-pin3.jpg
  - the padukas: /private/tmp/claude-501/s/294777824933/scratchpad/p157/sheet-pad2.jpg
  - the boat afloat: /private/tmp/claude-501/s/294777824933/scratchpad/p157/sheet-boat3.jpg
  - the lamps, lit: /private/tmp/claude-501/s/294777824933/scratchpad/p157/sheet-lamp4.jpg
  - Mithila's court: /private/tmp/claude-501/s/294777824933/scratchpad/p157/sheet-court6.jpg
  - Ayodhya's durbar indoors: /private/tmp/claude-501/s/294777824933/scratchpad/p157/sheet-dur2.jpg
    and /private/tmp/claude-501/s/294777824933/scratchpad/p157/sheet-dur1.jpg
  - Kurukshetra: /private/tmp/claude-501/s/294777824933/scratchpad/p157/sheet-kuru3.jpg

IMPLEMENTED:
- **The plan and the reference board** (task 0), `docs/references/props.md`:
  Shiva's bow and its eight-wheeled chest (Bala Kanda 66–67), the
  gold-decked padukas (Ayodhya Kanda 112–115), the coronation (Yuddha Kanda
  128), the Gita's chariot (1.14, 1.20–21), Bhishma's bed of arrows, Guha's
  boat (Ayodhya Kanda 52).
- **Props** (task 1). A new Props tab. A prop with a top, chosen with a
  figure in hand, goes **under the figure** and lifts it on, one undo step.
  One without a top stands in front. *Stand the figure on it* moves the
  figure in hand onto a prop already placed, turned or resized. Props stack:
  a pedestal placed on a plinth lifts the figure twice. First props: a
  granite **plinth** with the temple base's mouldings, and a **lotus
  pedestal**.
- **The throne** (2a): gold, wide enough for two, on a two-step marble dais;
  lions' heads at its arms, a velvet cushion, a high arched back with the
  sun of Rama's line on its crest.
- **The chariot** (2b): two great spoked wheels, a red and gold box with
  bells and quivers, the driver's seat, a canopy, a banner at the back.
  *Yoke four horses* stands four white horses in harness at the yoke, moved
  and turned with the chariot, one undo step.
- **The bed of arrows** (2c): shafts standing thick where a body lies, a
  pillow of three arrows; a figure chosen with it is laid on its back along
  it. Also a **spring** welling from the ground (Arjuna's arrow).
- **Shiva's bow** (2d): **Pinaka**, held, near twice the ordinary bow, gold
  bands; **broken** in two on the ground; its **chest** on eight wheels, the
  lid open, garlanded and marked with ash.
- **The padukas** (2e): wooden sandals decked with gold, held on the palm or
  **carried on the head**, as Bharata carried them.
- **The boat** (2f): Guha's river boat, oars and a steering oar. *Float it on
  the water* carries it out onto the set's river or lake at its level, with
  whoever stands in it, one undo step.
- **Lamps** (2g): a clay **diya** (held or set down) and a brass **standing
  lamp** with five wicks, their flames glowing and lighting what is near
  them.
- **The courts** (3a): *Janaka's court, Mithila*, red sandstone colonnades
  round a paved court, garlanded, a rose-stone city beyond. Two new grounds,
  **sandstone** and **marble** paving.
- **Kurukshetra** (3b): a new painted panel, the **army**: ranks, chariots,
  elephants and banners in profile, or a fallen field. *The armies drawn up*
  (the Gita) and *after the tenth day* (Bhishma's fall: wreckage, spent
  arrows, vultures, dusk).
- **Ayodhya's durbar indoors** (3c, your note): *Ayodhya, the royal court*
  became a hall indoors, roofed and walled. It has:
  - pillared aisles either side of the nave;
  - a coffered ceiling with gold lotuses;
  - brass lamps in the aisles;
  - a red hanging with the sun of Rama's line behind the throne's place;
  - the city seen through the windows and the great doorway.
  A camera drawn back through a wall still sees inside.
- **Props in the library** (task 4): saved and restored exactly, with the
  figures on them and the horses yoked. They go into the 3D download as
  drawn, the lamps' glow and lights left out.

TESTS:
- Unit: see the full run below.
- New: `src/features/accessories/props.test.ts` (16) and
  `src/engine/sets/hall.test.ts` (7); `e2e/phase157.spec.ts` (2).
- Full unit suite (`--exclude 'src/zz-*'`): 103 files, 1441 passed, 35
  skipped.
- Browser, the full desktop suite: 101 passed, 16 skipped (the touch tests,
  which run on the mobile project). One Phase 6.5 test expected the leaping Durga to be gone from
  the presets; it has been a studio scene since 14.5 (the pandal image
  became her piece), so the test now checks that published pieces' scenes
  are left out and the leaping Durga is listed.

HAPPY PATH:
- Items → Props → *Throne*: the throne goes under the figure, who is lifted
  onto its seat; apply a seated pose.
- Items → Props → *Chariot*, then in its panel *Yoke four horses*: four
  white horses stand harnessed at the yoke.
- Scene → Set → *A river at sunrise*, Items → Props → *Boat*, then *Float it
  on the water*: the boat goes out onto the river with the figure in it.
- Scene → Set → *Ayodhya, the royal court*: the figure stands in the nave of
  the pillared hall, lamps lit in the aisles.
- Save, reload: the props and the figures on them come back where they were.

WIN CONDITION:
- PASS for everything built. Your review decides.

KNOWN LIMITATIONS:
- The sun's shadows reach only round the figures. The halls' pillars and
  walls cast none; their insides are shaded by colour instead.
- The painted armies are in profile on the backdrop, as a painted scroll
  shows them. Near fighters in 3D come with the piece (15.9).
- *Stand the figure on it* stands the figure on the prop's top; a seated or
  lying pose must still be chosen from Poses (the bed of arrows lays the
  figure on its back itself).
- The throne is the heaviest prop (about 114k triangles, built once in about
  half a second).
- No piece uses the courts, Kurukshetra or the props yet. They come with
  their pieces.

ARCHITECTURAL DECISIONS:
- A prop's top is catalogue data (`surface`), so a new prop to stand on
  needs no code in the posing engine.
- Actions that reach beyond a prop (yoking horses, floating a boat) are in
  `propActions.ts`. Each is one undo step and moves the figures through the
  composition.
- An item's light is data on its build (`userData.akritiLights`), added to
  each instance, because the item merge keeps only meshes.
- A hall is a set element built in code (`SetDef.hall`, `SetDef.interior`).
  It is drawn with instanced pillars and faces its walls inward, so the
  camera is never shut out.

COST:
- The courts: Mithila about 107k triangles in 9 meshes (50k light);
  Ayodhya's interior about 96k in 12 (28k light), each built in under
  60 ms.
- Props: the chariot 47k triangles, the boat 36k, the lotus pedestal 37k,
  the bow's chest 24k, the bed of arrows 13k, the standing lamp 9k, the
  plinth 1.5k; the throne 114k.

FILES / MODULES CHANGED:
- `src/data/assets/props.ts` (new), `catalogue.ts`;
  `src/engine/attachments/propBuilders.ts` (new), `proceduralAssets.ts`
- `src/features/accessories/attachmentActions.ts`, `propActions.ts` (new),
  `props.test.ts` (new), `itemStudio.test.ts`;
  `src/features/figures/compositionActions.ts`;
  `src/features/library/libraryActions.ts`, `librarySearch.ts`
- `src/components/panels/ItemsTab.tsx`, `AttachmentInspector.tsx`
- `src/data/sets/sets.ts`, `grounds.ts`; `src/types/set.ts`
- `src/engine/sets/hall.ts` (new, with tests), `panels.ts`, `ground.ts`,
  `SetScene.tsx`, `setExport.ts`
- `e2e/phase157.spec.ts` (new)
- `docs/references/props.md` (new), `ARCHITECTURE.md`, `DATA_MODEL.md`,
  `TESTING.md`, `ASSET_PIPELINE.md`, `PHASES2.md`

NEXT PHASE:
- 15.9: the piece, the vanaras against the rakshasas before Lanka.

RESUME INSTRUCTIONS:
- `git checkout gallery`, `npm install`, `npm run dev`; open /Akriti/.
- Run `npx vitest run --exclude 'src/zz-*'` and
  `npx playwright test e2e/phase157.spec.ts --project=desktop`.
- Continue with Phase 15.9, task 0, in `docs/PHASES2.md`.
