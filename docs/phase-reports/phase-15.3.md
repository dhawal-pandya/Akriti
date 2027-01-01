PHASE: 15.3 (Roadmap 2) — The vanaras' weapons and the battlefield's props
STATUS: PARTIAL, built and waiting for your review. On the `gallery` branch.
Nine of ten tasks are done; the wind in the tree's crown moves to Phase 15.5,
where all foliage gets its wind together. The phase stays open until you
approve it.

FOR YOUR LOOK:
- The scene: Library → Scene → Presets → *Trees and rocks before Lanka*.
  Render: /private/tmp/claude-501/s/294777824933/scratchpad/p153/lf4-0.png
- The poses: Library → Poses → Action (the last nine).
  - On the male body (stone, boulder raised and hurled, slab):
    /private/tmp/claude-501/s/294777824933/scratchpad/p153/sheet-act1.jpg
  - On the female body (stone, boulder hurled, peak raised):
    /private/tmp/claude-501/s/294777824933/scratchpad/p153/sheet-fem.jpg
  - The great tree, raised and hurled:
    /private/tmp/claude-501/s/294777824933/scratchpad/p153/sheet-tree5.jpg
- The field's ground with rocks and broken boughs:
  /private/tmp/claude-501/s/294777824933/scratchpad/p153/sheet-field.jpg

IMPLEMENTED:
- **Reference board** (task 1): the Yuddha Kanda's battles on
  `docs/references/lanka-field.md`: Hanuman's peak on Dhumraksha (52), his
  *aśvakarṇa* trees against Akampana (56), Nila's sal and rock against
  Prahasta (58), the *śataghnī* on Lanka's walls (3.13). How a rock or a tree
  is held is not in the text; that is our staging.
- **Stones** (task 2): a rock builder. Rocks are lumpy, rounded or squared
  off, with chipped faces (paler, fresh stone), grain and mottling, darker
  hollows and lichen on the faces turned up.
  - *Stone* (11 cm, in the fist), *Boulder* (60 cm), *Slab* (92 cm).
  - The faces a palm rests on are exactly flat where the catalogue says
    (tested).
- **The great tree** (task 3), after your note: a sal 8 m from its roots to
  its crown, the trunk a 40 cm pillar with deep bark fissures.
  - At one end, great limbs and a crown of sal-sized leaves.
  - At the other, a clod of earth round its foot, the taproot snapped below
    it, lateral roots broken off short, fine roots hanging.
  - In the Weapons list.
- **Mountain peak** (task 4): a crag 1.4 m high on a broken base, bushes on
  its ledges.
- **Holds** (task 5): three new hand shapes, solved on both bodies' real hands
  as the Grip was. The fingers close on the surface, each bone stopping where
  it meets it.
  - **Log**: the palm under a 40 cm trunk.
  - **Clasp**: round a stone.
  - **Brace**: the open hand flat on a rock's face.
  - A second hand lies on a rock's other face, or under the trunk with the
    thumbs towards each other.
- **Nine poses**, solved for both bodies:
  - *Stone thrown*: a thrower's wind-up, the elbow out and back at shoulder
    height, the free arm pointing at the mark.
  - *Boulder*, *Slab*, *Mountain peak* and *Tree raised*, overhead.
  - *Boulder*, *Mountain peak* and *Tree hurled*, from above the head,
    pitching onto the front foot.
  - *Shataghni raised*.
  - Only the small stone is thrown from the hand; everything big is raised
    overhead or hurled from above the head, as you asked. Palms under a load
    overhead turn in (a wrist can't bend back far enough to face straight
    up), so the slab and the peak rest on bevelled edges.
- **The field after a battle** (task 6):
  - Five new scenery items: *Broken tree*, *Broken chariot wheel*, *Fallen
    shield*, *Fallen banner* and *Stone in flight* (at head height, a trail
    of dust behind it).
  - The field before Lanka's ground now has rocks (25 to 60 cm, some a little
    sunk) and broken boughs among its stones and arrows, clear of the
    figures' feet, and exported with the set in the 3D model.
- **Shataghni** (task 7): a heavy log on a haft, bound with black iron and
  studded with iron spikes.
- **Overlap test** (task 8): every pose holding one of these is checked with
  the whole item against the body. Nothing but the holding hands may come
  within 1 cm. The forearms come nearest (1.3 to 7 cm); the head is at least
  12 cm away.
- **The study scene** (task 9): *Trees and rocks before Lanka*, the first scene
  staged on a set. Scenes can now name their set.
  - The vanaras: Nila with the great sal across the back, Hanuman with the
    peak, a vanara hurling a boulder, Angada throwing a stone.
  - Against them, rakshasas with the *shataghni*, a mace and a shield.
  - Lanka on Trikuta behind.
  - It has a thumbnail.
- **Fixed on the way:**
  - The studio's shadows stopped short of a held tree's crown in a hard line;
    the shadow box now reaches as far as a held item does.
  - The tree's bark was wound inside out, so the trunk showed its inside, too
    dark, with the fingertips at its back seen through it. A test now keeps
    bark and limbs facing out.

TESTS:
- Unit (Vitest): the full suite passes, 97 files, 1364 tests, before the
  last additions. New tests:
  - the rocks: built the same every time, hand faces flat, the stone within
    the fist's ball;
  - the tree: bark and limbs face outwards, and the trunk under both hands
    matches the Log hold's circle;
  - the hold shapes on both bodies;
  - each of the nine poses: wrists, items, elbows, second hands, feet and body
    overlap, on both bodies;
  - the held rocks and tree clear of the body;
  - the scatter's rocks and boughs: clear of the feet, the same for the same
    seed;
  - the set's 3D model, with *Rocks* and *Broken branches*.
- End to end (Playwright): *Tree raised* from the pose library puts the tree
  in the right hand with both hands above the head; the scene opens with
  seven figures on its set, rocks and boughs on the ground.
  - The wider end-to-end set (phases 0, 1, 6, 7, 13.9, 14, 15 and the
    review): 35 passed, 6 skipped (phone-only or desktop-only checks).

HAPPY PATH:
- Library → Poses → Action → *Tree raised*: the tree comes into the right hand,
  both palms under the trunk overhead. *Tree hurled* drives it forward.
- Library → Scene → Presets → *Trees and rocks before Lanka*: the fight on the
  field before Lanka.

WIN CONDITION:
- PASS for everything built; the wind in the crown moves to 15.5. Your
  review decides.

KNOWN LIMITATIONS:
- The tree's crown is round clumps of leaves; up close it reads as a bush.
  Phase 15.5 (trees and forests) is where crowns get better.
- The thrown stone is scenery, placed by hand in the air; it is not yet
  thrown from a hand.
- The seven-figure scene is for desktops; phones show one figure per scene.

ARCHITECTURAL DECISIONS:
- Surface holds (`log`, `clasp`, `brace`) are solved against a surface on the
  real hands, as the Grip was. Where each surface sits in the hand is data
  (`HOLD_POINT_DATA`), so an item only names its hold.
- A rock's hand faces are data shared by the builder and the catalogue
  (`data/assets/rocks.ts`). The builder makes them flat, and the test checks
  they are where the catalogue says.
- The shadow box grows with the longest held item, as the catalogue gives it
  (`assetReach`).
- A scene template may name a set and override its settings.

FILES / MODULES CHANGED:
- `src/data/assets/rocks.ts`, `catalogue.ts`;
  `src/engine/attachments/battleBuilders.ts` (+ test)
- `src/data/presets/handShapes.ts`, `holdShapes.data.ts`,
  `holdShapes.generate.test.ts`
- `src/data/presets/actionPoses.ts`, `actionPoses.data.ts`,
  `actionPoses.generate.test.ts`; `src/test/poseAuthoring.ts`
- `src/engine/sets/scatter.ts`, `setExport.ts` (+ test);
  `src/data/sets/sets.ts`
- `src/data/scenes/sceneTemplates.ts`; `src/features/scenes/sceneDocument.ts`;
  `public/thumbs/scenes/battle.lanka-field.webp`
- `src/engine/scene/Viewport.tsx` (the shadow box)
- `e2e/phase15.spec.ts`; `docs/references/lanka-field.md`; `docs/PHASES2.md`;
  `docs/GALLERY_PIECES.md`

NEXT PHASE:
- 15.5: trees, water and the forest sets. The wind in foliage (this tree's
  crown included) goes there.

RESUME INSTRUCTIONS:
- `git checkout gallery`; `npm run dev`; open
  `http://127.0.0.1:5173/Akriti/`.
- After your review: fix what you point out, mark 15.3 ✅ in
  `docs/PHASES2.md`, then start 15.5.
