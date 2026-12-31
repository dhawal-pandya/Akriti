PHASE: 14.5 (Roadmap 2) — Third piece: Mahishasuramardini as a Durga Puja pandal
STATUS: COMPLETE, for your look (1 Jan 2027). Not approved yet. On the `gallery` branch.

IMPLEMENTED:
- **The reference** ([references/durga.md](../references/durga.md)): about
  seventy images compared. Chosen: Ekdalia Evergreen Club's image of 2017
  (Kolkata), with College Square Sarbojanin's crouching lion. The ten
  weapons follow the *Shilparatna* (Gopinatha Rao, vol. 1, pp. 345–347).
- **The gallery piece** *Mahishasuramardini* (scene `deity.durga-pandal`)
  replaces the WIP piece. Its story, note and sources are rewritten. The
  leaping composition stays as a studio scene (`deity.durga-mahishasura`).
- **Durga** (stance `deity.durga-pandal`): the soft woman on the *daśatāla*
  canon at 1.15 scale, ten-armed. Her right foot is on the lion's back and
  her left on the buffalo's croup, both measured on the animals' skin
  (within a centimetre).
  - Her main hands hold the Bengal trishul, gripped high on the shaft and
    linked so its blade enters the wound, and the serpent noose, its coil
    round Mahisha's neck.
  - Her eight other arms (`durgaArms.ts`, solved by
    `durgaArms.generate.test.ts`) hold the discus, sword, spear, arrow, bow,
    goad, shield and bell, tested apart from each other and from her body.
  - She wears the Bengal mukut, the third eye, kalka jhumkas, the nath, the
    choker, the layered haar, the new kalka panel, armlets, bangles and
    anklets, and a red Banarasi saree.
- **Mahisha** (stance `deity.mahisha-pandal`): on one knee, his sword raised
  at her and his shield flung out, his head thrown back toward her. He wears
  the new asura collar, rudraksha, horns, a twirled moustache, a green
  dhoti and the new trishul wound.
- **The lion:** a new pose, *Crouched to spring* (`lion-pounce`), solved on
  its skin; side-on in the piece, springing at Mahisha.
- **The buffalo:** a new creature body (`buffalo`) on the bull's skeleton
  and legs.
  - The bull's shapes are split into shared groups (`BOVINE_*`), and its
    builder takes a kit (`bovineData`), so the bull is unchanged.
  - The buffalo has no hump and no dewlap, a long barrel, a low neck, a
    broad muzzle, and great crescent horns.
  - Coats: black and slate. Poses: standing, lying and slain (the slain one
    solved on its skin).
  - It is in Body and in *Add a figure*.
- **New items:**
  - weapons and hand items: `trishul-bengal`, `ghanta`, `naga-pasha`;
  - jewellery: `asura-collar`, `kalka-panel`;
  - markings: `trinetra`, `trishul-wound`;
  - scenery: `chalchitra`, `pandal-stage` (`pandalBuilders.ts`).
- **The paisley** takes a detail setting. The chalchitra's eighty scrolls
  use less detail, which brought the model from 13.5 to 11.9 MB.
- **Scene thumbnails** for the five deity scenes that had none (their 404s
  broke two end-to-end tests).

TESTS:
- Unit: 1250 passed, 34 skipped (`--exclude "src/zz-*"`). New and changed:
  - the buffalo in the species tests;
  - the joint limits of the new poses;
  - the two new stances' targets (both arms within 1 cm, elbows within 3°);
  - Durga's arm fan (targets, body clearance, weapons apart);
  - the markings list.
- The scene test now measures creatures as they are placed:
  - their scale is included;
  - a trunk takes a barrel's room and a leg, neck or tail a limb's (it had
    asked 0.7 m between every two bone points);
  - feet stand on the stage a figure is set on;
  - each species' default coat is expected, not the horse's.
- Playwright (desktop): phase 1, phase 6 and review: 14 passed, 4 skipped.

HAPPY PATH:
- Gallery → *Mahishasuramardini*: the stage and arch, Durga high with ten
  arms, the lion springing, Mahisha on one knee with the trishul in his
  chest and the snake round his neck, the buffalo's head on the ground at
  the right. *Open in studio* opens it as an editable scene.

WIN CONDITION:
- PASS for the build. Approval is yours.

KNOWN LIMITATIONS:
- The model is 11.9 MB, the heaviest piece. Most of it is Durga's
  floor-length hair and the lion's mane.
- The buffalo is shaped from general knowledge of the water buffalo, not
  measured off photographs.
- The buffalo lies whole beside Mahisha. Many images show only its severed
  head, with Mahisha rising from the neck.
- The chalchitra is a simpler arch than the pandals' worked pith and gold.
- Her four children and their mounts are not here yet.
- Mahisha's face reads best from his right, and is foreshortened from the
  front.

ARCHITECTURAL DECISIONS:
- A creature species can share another's skeleton and leg shapes (the
  buffalo on the bull's), via a kit; joint frames are shared too
  (`buffalo: BULL_FRAMES`).
- Items can be held off-centre (the Bengal trishul's grip), so a long weapon
  reaches where the composition needs it without a scene-specific hack.

FILES / MODULES CHANGED:
- Creatures: `src/engine/creatures/buffalo.ts`, `buffaloLook.ts` (new);
  `bull.ts`, `bullBuild.ts`, `creatureJoints.ts`, `creatureSpecies.ts`,
  `creatureLooks.ts`.
- Items: `src/engine/attachments/pandalBuilders.ts` (new);
  `weaponBuilders.ts`, `jewelleryBuilders.ts`, `markingBuilders.ts`,
  `proceduralAssets.ts`; `src/data/assets/catalogue.ts`.
- Poses: `src/data/presets/actionPoses.ts`, `actionPoses.data.ts`,
  `creaturePoses.ts`.
- Scenes: `src/data/scenes/durgaArms.ts`, `durgaArms.data.ts`,
  `durgaArms.generate.test.ts` (new); `sceneTemplates.ts`.
- Gallery and studio: `src/data/gallery/pieces.ts`;
  `src/features/figures/baseBodyActions.ts`.
- Tests: `src/features/scenes/sceneTemplates.test.ts`,
  `src/features/accessories/markings.test.ts`.
- Published files: `public/gallery/durga-mahishasuramardini/*`,
  `public/thumbs/scenes/{deity.*,single.nataraja}.webp`.

NEXT PHASE:
- Your look at Phase 14.5. Then Phase 14's remaining tasks (5, 9–11), and
  Phase 15 (sets).

RESUME INSTRUCTIONS:
- `git checkout gallery`, `npm install`, `npx vite --port 5173`, open
  `/Akriti/gallery/durga-mahishasuramardini/`. To republish after changes:
  `node scripts/publish-gallery.mjs http://127.0.0.1:5173/Akriti/ durga-mahishasuramardini`.
