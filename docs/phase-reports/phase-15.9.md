PHASE: 15.9 (Roadmap 2) — The piece: the vanaras against the rakshasas before Lanka
STATUS: PARTIAL, built and waiting for your review. On the `gallery` branch.
Every task is done. The phase stays open until you approve it.

FOR YOUR LOOK:
- In the gallery: **The sortie at Lanka's gates** (`/gallery/lanka-sortie/` on the dev server),
  its page and *View in 3D*.
- In the studio:
  - Library → Scene → Presets → Iconography → *The sortie at Lanka's gates*.
  - Library → Scene → **Crowd**: *Add a crowd of this figure*, then its
    sliders, *Vary* and *Remove*.
  - Library → Scene → Set → **Before Lanka's gates**.
  - Items → Weapons → **Bhindipala (harpoon)**; Poses → Action → **Pounce**,
    **Harpoon hurled**, **Axe raised**.
- Renders:
  - the piece from its camera: /private/tmp/claude-501/s/294777824933/scratchpad/p159/ar3-0.png
  - its cover, as published: /private/tmp/claude-501/s/294777824933/scratchpad/p159/cover-final.png
  - in the gallery's 3D view: /private/tmp/claude-501/s/294777824933/scratchpad/p159/gal-final2.png
  - the full model and the lighter one, side by side: /private/tmp/claude-501/s/294777824933/scratchpad/p159/sheet-gal.jpg
  - the sun from either side: /private/tmp/claude-501/s/294777824933/scratchpad/p159/sheet-sun.jpg
  - the gates set alone: /private/tmp/claude-501/s/294777824933/scratchpad/p159/sheet-lg3.jpg
  - light copies beside their figures: /private/tmp/claude-501/s/294777824933/scratchpad/p159/sheet-cr5.jpg
  - the Crowd panel, desktop and phone: /private/tmp/claude-501/s/294777824933/scratchpad/p159/panel-d.png
    and /private/tmp/claude-501/s/294777824933/scratchpad/p159/panel-m.png

IMPLEMENTED:
- **The moment** (task 1), on the reference board
  (`docs/references/lanka-field.md`): Yuddha Kanda 42, the first sortie at
  the gates. The rakshasas strike "with flaming maces, spears, harpoons and
  axes" (42.41); the vanaras strike back "with trees, mountain-tops, nails
  and teeth" (42.43). Hanuman's report of Lanka's gates, rampart, moat and
  bridges (Yuddha Kanda 3.11–18) is on the board too.
- **The harpoon** (2a): the *bhindipala*, a short heavy javelin with a
  broad barbed iron head, held near its balance to hurl or thrust.
- **Three action poses** (2b): a vanara's **pounce**, flung through the air
  nails and teeth first, hands clawed; the **harpoon hurled**; an **axe
  raised** for a downward cut.
- **The near fighters** (2c, 3d): twelve. Nila with the great sal, Hanuman
  with a mountain's peak, a vanara hurling a boulder, one flung onto a
  rakshasa's neck, one throwing a stone, one charging with a boulder; the
  tall rakshasa with a mace, the pot-bellied one with a spear, the misshapen
  one with an axe, one struck, one hurling the harpoon, one with a
  shataghni. A new character, the **rakshasa warrior**.
- **Light copies** (3a): a crowd is data in the project (`scene.crowd`). Each
  figure it copies is baked once into a light, static copy (its pose, cloth,
  items and colours as drawn; 11,000–23,000 triangles against 100,000–
  400,000; 0.1–0.5 s) and drawn many times over, instanced, at seeded spots,
  each turned, sized and shaded a little, half mirrored. A copy follows its
  figure once the figure holds still. Saved, restored, undone; pruned with
  its figures; in the 3D download as instances. Phones draw a third.
- **The Crowd panel** (3b), Library → Scene → Crowd: add a crowd of the
  figure in hand or of several, then how many, where, how wide and deep,
  which way they face and how far they turn, mirrored or not; Vary; Remove.
  Each change one undo step.
- **Before Lanka's gates** (3c), a new set: a rampart of gold set with gems,
  round bastions with pavilions and pennants, a white gate tower tiered to a
  gold vault (28 m) with its golden arch and doors thrown open, iron
  shataghnis racked on it, a moat, and a bridge on gold pillars to the gate
  with a torana at its end; Trikuta and the city above, smoke rising. Crowds
  keep out of the wall and the moat, and cross the bridge.
- **The armies** (3d): the vanara host (72) pressing in from the left; the
  rakshasas pouring out of the gate over the bridge (16) and spreading over
  the plain (70). Nila and Hanuman are never copied.
- **In the gallery** (task 4): its story, eight sources and a note of what
  is ours. An afternoon sun, low, from the vanaras' side (−55°), lighting
  their faces; dust over the field. A crowded piece is now **published
  lighter** (its `lod`): hair, fur and leaves keep every second whole strand,
  tuft or leaf, fewer far from the camera, and the copies are a little
  coarser. 15.2 MB became **7.96 MB**, and it reads the same from the
  piece's camera.
- **Found on the way:** the gallery's 3D view stopped its orbit at the
  horizon, so a piece staged looking up (this one, and Rama shooting Vali,
  slightly) opened lifted to the height of what it looked at, the gate
  tower's top and Trikuta cut off. It now opens as staged, and may orbit as
  low as the piece's own camera but never below the ground. The set test on
  the phone expected full drawing; phones draw light, so it now expects
  that.

TESTS:
- New: `src/engine/crowd/crowd.test.ts` (10), `src/features/crowd/crowdActions.test.ts` (6),
  `src/engine/sets/rampart.test.ts` (4), `src/gallery/PieceViewer.test.ts` (3),
  the harpoon in `battleBuilders.test.ts`, a crowd's save, prune and undo in
  `projectService.test.ts`; `e2e/phase159.spec.ts` (desktop and phone).
- Full unit suite (`--exclude 'src/zz-*'`): 107 files, 1476 passed, 35 skipped.
- Browser, the full desktop suite: 101 passed, 16 skipped (the touch tests,
  which run on the mobile project), 1 failed: the gallery test listed the
  pieces by hand and did not know the new one. With it added, the gallery
  specs pass on desktop and phone (11 passed, 1 skipped).

HAPPY PATH:
- Library → Scene → Presets → *The sortie at Lanka's gates*: twelve fighters
  before the golden gate, the two hosts behind them.
- Pick the vanara with a boulder, Library → Scene → Crowd → *Add a crowd of
  this figure*: 24 copies of him stand 6 m behind. Drag *How many* to 60,
  *Vary*, then undo: each is one step.
- Change his pose: his copies follow once he is still.
- Save and reload: the crowds come back as they were.
- Gallery → *The sortie at Lanka's gates* → *View in 3D*: the piece as
  staged, the gate tower and Trikuta above.

WIN CONDITION:
- PASS for everything built. Your review decides.

KNOWN LIMITATIONS:
- Copies are static: they are the figure as it stands, not posed each on
  its own. A host of many poses needs as many source figures (the sortie
  uses four vanaras and five rakshasas).
- Copies cast no shadows, and take no taps (they are chosen through the
  Crowd panel).
- Copies follow their figure only when it holds still; during a drag they
  show the pose from before it.
- The rampart's shadows, like the halls', reach only round the figures.
- Valmiki gives no hour, no one's place, and no height or form for the
  gate; these are ours, and noted on the piece and the set.
- The published model leaves out some of the hair, fur and leaves (whole
  strands). Opened in the studio, the piece has them all.

ARCHITECTURAL DECISIONS:
- A crowd is data (`scene.crowd`) and the copies are made from it, never
  stored, so a file stays small and a copy follows its figure.
- Copies reuse the 3D download's baker, so a copy looks as its figure is
  drawn, cloth, items and colours included.
- A rampart is a set element built in code (`SetDef.rampart`), its plan
  plain numbers (`rampartPlan`) so it is tested without drawing, and it
  says where a crowd may stand (`rampartGround`).
- Lighter publishing is per piece (`lod` in its data). Pieces without one
  publish exactly as before.

COST:
- A copy: 11k–23k triangles (Nila with the sal, 40k), baked in 0.1–0.5 s;
  one draw per copy and material however many stand.
- The gates set: 14 meshes, about 129k triangles (light: 7, 76k), built in
  80 ms.
- The piece's model: 7.96 MB (129.5 MB baked).

FILES / MODULES CHANGED:
- `src/types/crowd.ts` (new); `src/engine/crowd/` (new: `lightCopy.ts`,
  `crowdSpots.ts`, `CrowdScene.tsx`, `crowdExport.ts`, tests)
- `src/features/crowd/crowdActions.ts` (new, with tests);
  `src/components/panels/CrowdPanel.tsx` (new), `SceneTab.tsx`;
  `src/store/workspaceStore.ts`, `compositionStore.ts`, `historyStore.ts`
- `src/persistence/schemas.ts`; `src/features/projects/projectDocument.ts`,
  `projectService.ts`; `src/features/figures/compositionActions.ts`
- `src/export/modelExport.ts`; `src/engine/scene/Viewport.tsx`
- `src/data/sets/sets.ts`, `waters.ts`; `src/engine/sets/rampart.ts` (new,
  with tests), `water.ts`, `SetScene.tsx`, `setExport.ts`
- `src/data/assets/catalogue.ts`, `src/engine/attachments/weaponBuilders.ts`
  (the harpoon, with tests); `src/data/presets/actionPoses.ts`,
  `actionPoses.data.ts`, `handShapes.ts` (the poses and the clawed hand);
  `src/data/characters/characters.ts` (the rakshasa warrior)
- `src/data/scenes/sceneTemplates.ts`, `src/features/scenes/sceneDocument.ts`;
  `src/data/gallery/pieces.ts`; `public/gallery/lanka-sortie/`,
  `public/thumbs/scenes/deity.lanka-sortie.webp`
- `scripts/publish-gallery.mjs`; `src/gallery/PieceViewer.tsx` (with tests)
- `e2e/phase159.spec.ts` (new), `e2e/phase15.spec.ts`, `e2e/phase8.spec.ts`, `e2e/global.d.ts`;
  `src/engine/scene/TestHooks.tsx`
- `docs/references/lanka-field.md`, `ARCHITECTURE.md`, `DATA_MODEL.md`,
  `TESTING.md`, `ASSET_PIPELINE.md`, `GALLERY_PIECES.md`, `PHASES2.md`

NEXT PHASE:
- 16: Creature kit II (wings, birds, serpents). It waits for your review of
  15.5, 15.7 and 15.9.

RESUME INSTRUCTIONS:
- `git checkout gallery`, `npm install`, `npm run dev`; open / and
  /gallery/lanka-sortie/ (under `/<base>/` when built with `BASE_PATH`).
- Run `npx vitest run --exclude 'src/zz-*'` and
  `npx playwright test e2e/phase159.spec.ts --project=desktop --project=mobile`.
- After your review: mark 15.9 ✅ in `docs/PHASES2.md`, then Phase 16, task 1.
