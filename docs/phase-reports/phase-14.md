PHASE: 14 (Roadmap 2) — Creature kit I: the main vahanas
STATUS: COMPLETE. Approved 1 Jan 2027 ("the animals look great"), after the
fixes below. On the `gallery` branch. The horse, bull and elephant were
approved 31 Dec, and the lion 1 Jan with Phase 14.5. Built on 1 Jan: trappings
(task 5), riders (task 9), saving and export (task 10), and wind in the manes
and tails (task 4).

FIXES FROM YOUR LOOK:
- *Dressed for the procession*: the elephant, horse and bull walk, as a
  procession does.
- The horseman sat too far forward. The horse's seat is now in the middle of
  the saddle's leather seat, about 13 cm further back. There the barrel is
  broader, so *Astride* spreads the thighs a little wider (34°) and bends the
  knees a little less (68°), keeping both bodies' shins clear of it.
- *Mahishasuramardini* is listed as done in the gallery list
  (docs/GALLERY_PIECES.md); its title had already lost the [WIP].

IMPLEMENTED:
- **The animals** (tasks 1–4 and 6–8, approved): a horse, lion, bull,
  elephant and buffalo built in code.
  - One four-legged rig, given each species' proportions, with its own joint
    names (`horse.neck1`, `lion.paw.L`…), labels and limits.
  - Skins summed from muscle and bone shapes; coats drawn in code; manes,
    tails and tufts as strands that hang under their own weight in any pose.
  - Every animal is a Body choice and can be added as a figure. Each is posed
    with the same gizmo, sliders, presets and undo as a person. Poses aren't
    mirror images.
- **Trappings** (task 5): a new kind of item, cut to each animal's own body
  and skinned to its bones, so they move as it moves.
  - Each is built from the animal's skin (`creatures/creatureFit.ts`). Straps
    follow loops round the head and barrel. Cloths lie over the back, then
    hang where the body turns under, down to a hem height (just above the
    belly), and lie over a haunch rather than through it.
  - Ten pieces (`creatures/trappings.ts`):
    - the horse's bridle and reins, saddle, chariot harness and plume;
    - neck bells and a marigold garland for any of the animals;
    - the bull's (and buffalo's) back cloth and horn caps;
    - the elephant's caparison and head cloth.
  - Each can be dyed one of seven colours and worn in gold or silver. One of
    each kind at a time.
  - An animal's Items tab offers only its own trappings. A person never sees
    them, and an animal sees no person's items.
  - The inspector for a trapping has colour, metal, Hide and Delete. It has
    no placement controls, because a trapping is fitted, not placed.
  - The chariot itself is a set piece and comes with Phase 15.
- **Riders** (task 9): a person can ride any animal in the composition.
  - Body → whole figure → *Rides*: an animal, or *Nothing (stands)*.
  - *Seat*: *Astride* or *Side-saddle*. Side-saddle faces the animal's left,
    with both legs down that side.
  - Each animal publishes a seat on its back, carried by a spine bone (on the
    elephant, its neck, where a mahout sits). The rider follows the seat every
    frame. Its own placement is stored relative to the seat and turns about
    its pelvis, so zero means sitting square in the saddle. The gizmo moves
    the rider on the seat.
  - New pose category, *Riding*: *Astride*, *On an elephant's neck* and
    *Side-saddle*. Astride, the thighs spread 34°, wider on the broad backs
    (bull 38°, buffalo 46°); these angles were measured on the animals' skin
    with both bodies.
  - A rider is never grounded. When its animal is removed, it gets down first
    and stands beside it. A copy of a rider stands beside the animal. Moving
    the animal moves its rider.
- **Saved and exported** (task 10):
  - The project file keeps each trapping (its colour and metal) and each
    rider's animal.
  - A file is refused if a figure's item sits on another body's joints, or if
    a rider rides nothing or rides a person.
  - Pose-only files name the animal's rig (done earlier in Phase 14).
  - The 3D model exports trappings as skinned meshes on the animal's bones,
    named after their asset, and riders where they sit.
- **Wind** (task 4): the scene's wind leans the free part of each mane and
  tail, each strand by a slightly different amount. Manes take less wind than
  tails.
- **Scenes:**
  - *Dressed for the procession*: a caparisoned elephant, a saddled white
    horse with a plume, and a bull with bells, a back cloth and gold horn caps.
  - *Riders*: a horseman, a mahout and a woman riding side-saddle on a bull.
  - *Horses at pasture* now has a breeze.

TESTS:
- `creatures/trappings.test.ts`: every trapping on every animal it is for
  lies on the skin (under 3% of its points more than 5 mm inside) and moves
  with its bone.
- `accessories/trappingActions.test.ts`:
  - trappings go only on the animal they are made for;
  - adding one is an undo step and replaces one of its kind;
  - dyeing it and making it silver are undo steps.
- `figures/riders.test.ts`: every way of sitting on every animal it is for,
  with both bodies, seated as the renderer seats it. The shins and feet stay
  out of the animal's skin, and the thighs press in no more than a grip does.
- `figures/riderActions.test.ts`: mounting, side-saddle, no grounding,
  dismounting, removing the animal, copies, group moves, and save and reload.
  Bad references are refused.
- `persistence/documents.test.ts`: trappings round-trip; an item on another
  body's joints is refused.
- `export/modelExport.test.ts`: an animal, its bridle and its rider export,
  each within 0.1 mm of where it was shown.
- `scenes/sceneTemplates.test.ts`: each animal in a scene wears only its
  scene's trappings and stands on the floor.
- `e2e/phase14.spec.ts`: in the app, a horse gets a harness, dyed and made
  silver, with undo; a rider is got down and back up, and turned side-saddle.
- Totals: see the commit (all unit tests, tsc, and the Playwright subset
  pass).

HAPPY PATH:
- Library → Scene → Presets → *Dressed for the procession*.
- Choose the horse (Scene → figures), then Items → Trappings → *Chariot
  harness*.
- In the inspector, dye it green and make it silver.
- Add a figure (a man), then Body → whole figure → *Rides: Horse*. He sits
  astride, and moves when the horse is posed or moved.
- Change *Seat* to *Side-saddle*, then *Rides: Nothing*: he stands beside
  the horse.

WIN CONDITION: PASS (approved 1 Jan).

KNOWN LIMITATIONS:
- Trappings are fitted to an animal's rest shape. In strong poses (rearing,
  lying) a cloth moves with the bones nearest it but doesn't fall freely, and
  a hanging hem can cross a leg.
- A rider's legs are set by the riding pose, not solved on each animal at
  run time. Odd sizes (a giant rider on a small horse) need the pose adjusted
  by hand.
- Wind leans the hair but doesn't keep it out of the body (a mane blown
  against the neck can pass into it). Its strength is kept modest.
- No howdah yet, and no chariot (Phase 15 sets). Gajalakshmi is a later
  scene.
- The earlier polish list (the hindquarters of all four animals, the bull's
  neck crease, the elephant's ears) is still for later, as you said.

ARCHITECTURAL DECISIONS:
- A trapping is an ordinary attachment (catalogue asset, `target` on the
  animal's bone, colour and metal on the attachment), so saving, undo,
  selection and export need no new paths. Its geometry is built on the
  animal's skin and skinned to its skeleton, not placed by a transform.
- A rider's placement stays in `FigureTransform`, with an optional `rides`.
  The renderer reads the animal's seat from a small registry
  (`scene/seats.ts`); the scene is never the source of truth.
- Riding fits (the thigh spread for a broad back) are data, checked by tests
  against the animals' real skins.

FILES / MODULES CHANGED:
- New:
  - `src/engine/creatures/creatureFit.ts`, `trappings.ts`, `creatureSeat.ts`;
  - `src/engine/scene/seats.ts`, `RiderSeat.tsx`;
  - `src/features/figures/riderActions.ts`;
  - tests: `trappings.test.ts`, `trappingActions.test.ts`, `riders.test.ts`,
    `riderActions.test.ts`, `e2e/phase14.spec.ts`.
- Changed:
  - `CreatureFigure.tsx`: trappings, seat, wind.
  - `FigureModel.tsx`: riders.
  - `creatureModel.ts`: skeleton, wind.
  - `catalogue.ts`: trappings.
  - `ItemsTab.tsx`, `AttachmentInspector.tsx`, `FigureInspector.tsx`,
    `LibraryPanel.tsx`.
  - `attachmentActions.ts`, `compositionActions.ts`, `poseActions.ts`.
  - `schemas.ts`, `types/figure.ts`, `poses.ts` (Riding).
  - `sceneTemplates.ts`, `sceneDocument.ts`, `modelExport.ts`,
    `CameraRig.tsx`.
  - The horse's and lion's looks: wind shares.

NEXT PHASE:
- Phase 15: Sets (backdrops, ground, props: the battlefield, uprooted trees
  and stones as weapons, the chariot).

RESUME INSTRUCTIONS:
- Branch `gallery`. Run `npx vitest run --exclude "src/zz-*"` and
  `npx playwright test e2e/phase14.spec.ts --project=desktop`.
- Open *Riders* and *Dressed for the procession* in Library → Scene →
  Presets.
- Next: Phase 15 from `docs/PHASES2.md`.
