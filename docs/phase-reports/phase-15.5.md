PHASE: 15.5 (Roadmap 2) — Trees, water and the forest sets
STATUS: PARTIAL, built and waiting for your review. On the `gallery` branch.
Every task is done. The phase stays open until you approve it.

FOR YOUR LOOK:
- In the studio: Library → Scene → **Set**, and choose one. The new sets are
  *The Kishkindha forest*, *A river at sunrise*, *The Kaliya pool in the
  Yamuna*, *The shore of the southern sea*, *The ocean of milk*,
  *Chitrakuta, by the Mandakini*, *Panchavati, by the Godavari*, *Pampa's
  lake, below Rishyamuka*, *Over the sea at night* and *Kailasa, above
  Manasarovara*.
- In the gallery: *Rama and Ravana* on the field before Lanka, and *Rama
  shoots Vali* in the Kishkindha forest (republished).
- Renders:
  - the five trees: /private/tmp/claude-501/s/294777824933/scratchpad/p155/sheet-tr11.jpg
  - the Kishkindha forest: /private/tmp/claude-501/s/294777824933/scratchpad/p155/sheet-kf7.jpg
  - wind in the leaves: /private/tmp/claude-501/s/294777824933/scratchpad/p155/sheet-wind.jpg
  - the water sets: /private/tmp/claude-501/s/294777824933/scratchpad/p155/sheet-water4.jpg
  - the new sets: /private/tmp/claude-501/s/294777824933/scratchpad/p155/sheet-sets3.jpg,
    /private/tmp/claude-501/s/294777824933/scratchpad/p155/sheet-sets4.jpg and
    /private/tmp/claude-501/s/294777824933/scratchpad/p155/sheet-sets6.jpg

IMPLEMENTED:
- **Rama and Ravana on the field before Lanka** (task 0).
  - A set's backdrop can now be turned round the scene (Scene → Set →
    *Backdrop turned*, saved with the set). The panels, forest and water turn
    with it; the sun stays where it is.
  - The piece's backdrop is turned 42°, so Lanka's palace on Trikuta stands
    straight behind Ravana (your note). A test holds the city within 3° of
    the line from the camera through Ravana.
  - Tree lines thin out at their ends instead of stopping in a wall (your
    note).
  - The piece is republished: model, cover, card, share image and view.
- **The tree builder** (task 1). Five species as data, each with Valmiki's
  mention and a botanical source, grown from a seed:
  - a **sal**, 24 m, a furrowed pillar with buttress roots;
  - a **palmyra**, 18 m, a black column under a ball of stiff, deep-split
    fans;
  - a **kadamba**, 20 m, limbs out level in tiers, its golden flowers of
    the rains;
  - a **banyan**, 15 m high and 28 m across, its hanging roots grown into
    pillars;
  - an **ashoka**, 8 m, low crooked stems, orange and scarlet flowers.
  - Each was compared with photographs and reworked. Full detail for the
    library (Items → Scenery), light for a set's forest.
- **Forests in sets** (task 1b).
  - Real 3D trees and heaps of granite boulders round the clearing, placed
    from the set's seed: each crown kept off the clearing, the trunks apart,
    on the rolling ground, clear of where figures stand.
  - Each species is built twice and drawn many times over. The front rank
    is drawn finer, and phones keep a third of the forest.
  - A soft shade under each crown, and a forest floor.
- **The Kishkindha forest** and *Rama shoots Vali* on it (task 1c).
  - 38 trees and ten heaps of granite round the clearing.
  - **Hampi's boulder hills**, a new painted panel: weathered granite blocks
    piled up the hill's outline.
  - The backdrop is turned 20° so the highest hill stands behind the
    wrestlers, and a test holds it there.
  - The bushes keep the lighting you approved.
  - Scene thumbnails with a set now show the whole picture.
  - The piece is republished.
- **Wind in the leaves** (task 1a, moved here from 15.3).
  - The scene's wind leans every tree and bush downwind, most at its top,
    ruffles its leaves, and turns the windward leaves over to show their
    paler undersides.
  - It reaches the library's trees and bushes, a set's forest (each tree
    leaning the world's way, however it is turned) and the uprooted tree's
    crown. The trunk in the hands stays put.
  - The 3D download leans the same. A gallery piece keeps its wind; *Rama
    shoots Vali*'s forest leans in its breeze.
- **Water** (task 2): a river, a lake, the sea or an ocean, as data.
  - The ground is carved to a bed under the water, with sloping banks and a
    wet band at the edge.
  - The surface is coloured by the depth below it, with foam, a sea's surf,
    frozen ripples, the sky and the sun's glint.
  - An ocean rises in frozen swells, calm round the figures.
  - Looks: a river, a lake, the sea, the dark Yamuna, the ocean of milk and
    a glacial lake.
  - Lotuses float in a lake's shallows and reeds stand along the banks.
  - Four sets: *A river at sunrise* (for Karna), *The Kaliya pool*, *The
    shore of the southern sea*, *The ocean of milk*.
- **A set for every piece** (task 3). Five more sets, each with a note of
  its sources:
  - **Chitrakuta**: the Mandakini, the wooded hill across it.
  - **Panchavati**: the Godavari, with sal, palmyra and ashoka.
  - **Pampa's lake**: lotuses thick in it, the Kishkindha forest and Hampi's
    hills beyond.
  - **Over the sea at night**: for Hanuman with the mountain.
  - **Kailasa**: a snow ground, a glacial lake, and the mountain's dark,
    snow-banded pyramid. Mountains can now carry a snowline.
  - Every planned piece now has its set, except the courts and Kurukshetra,
    which come in 15.7.
- **Fixed on the way:**
  - Leaves seen from under a crown were lit as if they faced the sky.
  - The shade under crowns showed as wedges on the stage.
  - Thumbnails were cut to a square, losing Rama at the edge.
  - Over the sea at night, the ground's centre stood as a grey cone.
  - A river was hidden behind a rise in its bank; land beside water now
    lies low.
  - Tree lines stood in the river where it left the stage. The backdrop now
    opens where a river flows away, and the ground and water reach 220 m to
    meet the haze.

TESTS:
- Unit (Vitest): the full suite passes, 101 files, 1419 tests (35 skipped).
  New in this phase, 36 cases:
  - `trees.test.ts` (5): the same tree from the same seed, each species'
    size and shape, on the ground, the budgets, the blossom.
  - `grove.test.ts` (8): the same forest from the same seed, the counts,
    the ring, the clearing, the front rank, the turn, the lighter set, the
    figures' spots, the draws and the model.
  - `water.test.ts` (13): where the water lies and its turn; the bed, the
    banks and the wet band; every stage level; the surface only over water,
    shallow and deep; an ocean's swells calm round the figures; the shader;
    lotuses and reeds; the forest and scatter on dry land; the model; no
    painted panel in the water; each river and lake in view behind the
    figures.
  - `foliageWind.test.ts` (6): how far each part may move, the push, the
    shader patch, the bush and the forest leaning in the model.
  - `sets.test.ts` (+4 over Phase 15): Lanka behind Ravana, Kishkindha's
    hill behind the wrestlers, panels on the ground when turned, every set
    with its sources.
- End to end (Playwright), on the desktop: the sets (phase 15), the gallery
  (phase 8, a piece opening in the studio on its set), scenery (13.9), the
  animals (14) and export (7): 19 passed.

HAPPY PATH:
- Library → Scene → Set → *Pampa's lake, below Rishyamuka*: a lotus lake
  behind the figure, the forest round it, Hampi's boulder hills beyond.
- Scene → Wind, raise the strength: the trees and bushes lean downwind,
  their windward leaves turned over.
- Set → *Backdrop turned*: the hills, forest and lake swing round the
  figure; the light stays.
- Library → Scene → Presets → *Rama shoots Vali*: the wrestlers in the
  Kishkindha forest, the highest boulder hill behind them.

WIN CONDITION:
- PASS for everything built. Your review decides.

KNOWN LIMITATIONS:
- The water is still. Its ripples, swells and foam are a frozen moment,
  like the wind.
- Shesha (Vishnu's serpent) and Kaliya are not built yet: the ocean of milk
  and the Kaliya pool wait for them (Phase 16 on).
- The sets for the pieces not yet built (Chitrakuta, Panchavati, Pampa,
  the night sea, Kailasa) are in Scene → Set, but no scene uses them yet.
  They come with their pieces.
- A river flows away through gaps in the backdrop rather than round a
  painted bend.
- The forest is for desktops at full size; phones keep a third of it,
  plainer.
- Reeds and lotuses are not blown by the wind.

ARCHITECTURAL DECISIONS:
- A tree is data (`data/sets/trees.ts`) grown by one builder
  (`engine/sets/trees.ts`) from a seed, at two details. A forest builds two
  of each species and instances them.
- Water is a signed distance to its shore (`waterEdge`). The ground carves
  its bed from it; the surface, the wet band, the lotuses and reeds, the
  forest and the scatter all read the same function. Tests can therefore
  check that nothing dry stands in the water.
- Wind in foliage is a per-vertex sway and one shared uniform, done on the
  graphics card. The CPU mirror (`windShift`) bakes the same lean into the
  3D download.
- A set's backdrop turn (`scene.set.turn`) rotates the panels, forest and
  water together, never the sun.

COST:
- The Kishkindha forest: about 700k triangles on a laptop, 220k on a phone,
  built once in 0.7 s.
- Water: a river's, a lake's or the shore's surface is 1k to 8k triangles,
  an ocean's 23k (half that on phones), each built in about 10 ms. The
  ground grows from 12k to 16k triangles where it reaches out round water.

FILES / MODULES CHANGED:
- `src/data/sets/sets.ts`, `trees.ts` (new), `waters.ts` (new),
  `grounds.ts`; `src/types/set.ts`; `src/persistence/schemas.ts`
- `src/engine/sets/trees.ts`, `grove.ts`, `water.ts` (new, with tests);
  `ground.ts`, `panels.ts`, `scatter.ts`, `setExport.ts`, `SetScene.tsx`,
  `sets.test.ts`
- `src/engine/materials/foliageWind.ts` (new, with tests);
  `src/engine/attachments/sceneryBuilders.ts`, `treeBuilders.ts`,
  `battleBuilders.ts`, `proceduralAssets.ts`; `src/data/assets/catalogue.ts`,
  `rocks.ts`
- `src/engine/scene/Viewport.tsx`; `src/gallery/PieceViewer.tsx`;
  `src/export/modelExport.ts`; `src/features/sets/setActions.ts`;
  `src/components/panels/SetPanel.tsx`
- `src/data/scenes/sceneTemplates.ts`; `src/data/gallery/pieces.ts`;
  `public/gallery/rama-ravana/*`, `public/gallery/rama-vali/*`;
  `public/thumbs/scenes/*`
- `scripts/render-scene-thumbs.mjs`, `scripts/publish-gallery.mjs`;
  `e2e/phase8.spec.ts`
- `docs/ARCHITECTURE.md` (a section on sets), `DATA_MODEL.md`
  (`scene.set`), `TESTING.md`, `ASSET_PIPELINE.md`, `PHASES2.md`

NEXT PHASE:
- 15.7: built props and courts: a stage and chalchitra; a chariot, throne,
  lotus pedestal, bed of arrows, Pinaka, padukas, a boat and lamps; a court
  and Kurukshetra.

RESUME INSTRUCTIONS:
- `git checkout gallery`; `npm run dev`; open
  `http://127.0.0.1:5173/Akriti/`.
- After your review: fix what you point out, then mark 15.5 ✅ in
  `docs/PHASES2.md`.
