# Akriti — Testing

| Command | What |
|---|---|
| `npm test` | Vitest unit + component tests (jsdom; asset tests in node) |
| `npm run test:e2e` | Playwright: builds with `BASE_PATH=/akriti/`, serves via `vite preview`, runs desktop (Chrome) and mobile (Pixel 7) projects |
| `npm run typecheck` | `tsc -b` across app, tests and node configs |

First-time setup for e2e: `npx playwright install chromium`.

Headless Chromium uses SwiftShader (`--use-angle=swiftshader`) for WebGL.

## Post-roadmap review coverage (Roadmap 1)

- `src/app/Review.test.tsx`: the save status before the first change (#6);
  the bar's captions (#5); a new project and figure stand relaxed and the
  first-run hint opens the scene presets (#3); the scene notice's Undo, and
  that it goes stale after a later change (#7); the keys E, C, F, Delete,
  Esc and ?, never while typing (#12); the library search: results from
  several tabs, a held item into a free hand, a pose applied, nothing found,
  Esc (#10); adding a scene's figures beside the ones here, contacts
  remapped, twice, undone; refused on a phone (#8); the Light drawing
  setting saved on the device (#13).
- `src/engine/picking/nearPick.test.ts` (#2): a tap beside a thin upper arm
  picks the shoulder, beside the forearm the elbow; an end joint is a point
  and keeps its extra limb; nothing beyond the reach; nothing behind the
  camera.
- `src/features/library/librarySearch.test.ts` (#10): one query finds
  items, scenes, gestures, characters and hair; descriptions and Sanskrit
  names match, accents and case ignored; names starting with the query
  first; every word must match; a phone's scenes only.
- `src/engine/camera/framing.test.ts` (#1, #4): the field of view above a
  sheet; the width across the view; the fit kept clear of the buttons.
- `src/engine/posing/figureLinks.test.ts` (#11), on the real body: a contact
  that moves the arm holding the trishul brings the other hand back onto
  the shaft (within 3 cm of its axis, slid at most 27 cm); a hand that was
  not on it stays put.
- `src/features/scenes/sceneTemplates.test.ts` (#15): the overlap test
  mounts every visible extra arm and head, and checks each is included.
  The five-figure battles (#16) go through it and the contact tests.
- `src/features/figures/composition.test.ts` (#16): five figures added by
  hand, all apart; a sixth refused with a notice.
- `src/export/modelExport.test.ts` (#14): the rigged export of the real body
  in a preset pose, with a morph set and an item in the hand: every skinned
  mesh has its own copy of the bones inside the export, no morph targets,
  integer joint indices, only its used vertices; skinned again by three from
  the copied bones, every vertex is within 0.1 mm of where it was shown; the
  item hangs from the copy of the hand bone, in place.
- `e2e/phase7.spec.ts` (#14): *Durga and Mahishasura* saved rigged: a
  `-rigged.glb` with a skin for each body and each extra arm, integer
  joints, no morph targets, the trishul under a joint, and less than 1.6×
  the posed file.
- `e2e/review.spec.ts`: a tap just beside a thin arm picks it (mouse,
  zoomed out, and a fingertip on the phone), one well away deselects (#2);
  a scene's figures join the one here and the notice's Undo takes them
  away (#8); the search applies a gesture and an item, Esc brings the tabs
  back (#10); Light drawing draws at one pixel per screen pixel with no
  shadow-casting light, kept after a reload (#13); five figures added by
  hand, then *The melee* loading whole (#16).
- Browser tests that assumed the T-pose start now begin from rest
  (`startFromRest` in `e2e/helpers.ts`) or compare with the relaxed start;
  camera checks read a settled camera (`settledCamera`).

## Phase 15.9 coverage (Roadmap 2: the sortie at Lanka's gates)

- `src/engine/attachments/battleBuilders.test.ts`: the harpoon
  (*bhindipala*): its tip where the catalogue says, its iron mostly ahead
  of the fist, the head barbed and mirrored, found as *harpoon*,
  *bhindipala* and *javelin*.
- The pounce, the harpoon hurled and the axe raised go through the action
  pose suites on every body (targets met, weapons clear of the body); the
  sortie's scene through the scene suites (it loads, its sources named, the
  pounce's contacts made, nothing passing through anything else).
- `src/engine/crowd/crowd.test.ts`: the spots (the same from the same seed,
  as many as asked up to the limit, the gap kept, within the area, facing
  its way within the spread, clear of figures and water, mirrored or not,
  every source used); clustering (shares vertices, fewer triangles, none
  turned inside out; a thin sheet keeps both faces); a copy baked in its
  figure's own frame, matte and metal apart, its colours in its vertices;
  mirrored copies still facing out; the 3D download's instances with their
  places and shades, nothing of the crowd baked as a plain mesh.
- `src/features/crowd/crowdActions.test.ts`: a crowd added behind the
  composition, facing as the figure does, one undo step; several figures
  at once; at most 8; the limits kept and angles wrapped; figures copied in
  and out, never none; Vary, mirroring and removal each one step; the
  sortie's hosts copy its fighters by id (never Nila or Hanuman), each its
  own seed, valid as a saved file.
- `src/features/projects/projectService.test.ts`: a crowd saved and
  restored, pruned with its figures, undone; a file whose crowd names a
  missing figure refused.
- `src/engine/sets/rampart.test.ts`: the plan (the wall well behind the
  stage, the moat before it, the bridge across it to the gate, the runs
  meeting the tower, the bastions clear of it); where a crowd may stand
  (not in the wall or the moat, in the gateway and on the bridge at the
  deck's height, turned with the backdrop); a few meshes, details
  instanced, no taps or shadows, lighter when drawn light; in the model
  export with its weathering.
- `src/gallery/PieceViewer.test.ts`: how low the gallery's 3D view may
  orbit: the horizon for a piece seen from level or above; as low as the
  piece's own camera when it looks up; never below the ground when zoomed
  out.
- `src/data/gallery/pieces.test.ts` (as before): the sortie's files
  published, its model within 10 MB (7.96 MB).
- `e2e/phase159.spec.ts` (desktop and phone): Library → Scene → Crowd, a
  crowd of the figure drawn (a third on a phone), fewer, varied, removed,
  and undone. `e2e/phase15.spec.ts` now expects a phone's light drawing
  (two panels, no arrows), a failure from before this phase.
  `e2e/phase8.spec.ts` lists the new piece among the gallery's.
- The copies' look, the rampart, the light and the published piece were
  checked in renders (the copies beside their figures, the gate from the
  piece's camera, the gallery's viewer with the full and the lighter
  model side by side).

## Phase 15.7 coverage (Roadmap 2: built props and courts)

- `src/features/accessories/props.test.ts`: every prop stands on its own
  with a builder; each top where the catalogue says, level where a figure
  stands, headroom over it; a prop goes under the figure in hand and lifts
  it on, one undo step; a figure laid on its back along the bed of arrows,
  its shafts thick where the body lies; a pedestal stacked on a plinth; a
  figure stood on a prop placed, turned and sized; a prop without a top
  placed in front; four horses yoked to a chariot, turned and moved with it,
  harnessed, the yoke on the pole horses' withers; Pinaka held at its
  middle, its string behind the grip, its chest on eight wheels; a boat
  floated onto a river at its level with its figure; the lamps lit (a flame
  at each wick, a light per instance, no shadows from flames); the padukas
  on the palm or the head; props saved and restored exactly with the
  figures on them and the horses yoked; props in the 3D download as drawn,
  the glow and lights left out.
- `src/engine/sets/hall.test.ts`: the courts on paving; their pillars clear
  of the stage, two rows deep on three sides, the front open, mirrored; one
  instance a pillar, no taps, no shadows cast; exported in the stone's
  colour with gilding as metal. Ayodhya's durbar indoors: roofed and walled,
  no court; walls and ceiling facing in; the nave clear, the lamps in the
  aisles; drawn lighter without lamps or garlands.
- `src/features/accessories/itemStudio.test.ts`: the every-asset build is
  given 60 s (26 s alone, about 43 s when the suite runs in parallel).
- `e2e/phase157.spec.ts`: Items → Props, a plinth goes under the figure and
  lifts it on, undo sets it down; a chariot the figure stands in, its
  inspector's *Stand the figure on it* shown and *Yoke four horses* adding
  four horses.
- The painted armies and the city beyond the courts cannot be painted in
  tests (no canvas in jsdom); they were checked in renders.

## Phase 15.5 coverage (Roadmap 2: trees, water and the forest sets)

The sets' tests (Phases 15–15.5) are in `src/engine/sets/`; Phases 14, 15 and
15.3 list theirs in their reports.

- `trees.test.ts`: each species built the same from the same seed and
  another from another; grown to its species' size, standing on the ground,
  leaves above it; a forest's tree within its budget; each form's shape; the
  blossom among the leaves.
- `grove.test.ts`: the same forest for the same seed; the counts, the ring,
  no crown over the clearing, each tree on the ground; the front rank finer;
  turned with the backdrop; fewer, plainer trees when light; clear of where
  the figures stand; three draws a species, the boulder heaps and the shade,
  and the 3D model.
- `water.test.ts`: water beyond the shore and land before it for each kind,
  turned with the backdrop; the bed and its banks; every set's stage level
  unless the water covers it; the wet band; the surface only over water,
  shallow at its edge, deep away from it; an ocean's swells calm round the
  figures; the shader patch; lotuses and reeds; the forest and scatter on
  dry ground; the 3D model; no painted panel standing in the water; each
  river and lake in view behind the figures, the land before it low, the
  sea far below at night.
- `sets.test.ts` (with Phase 15's): every set has a note of its sources;
  Lanka straight behind Ravana and Kishkindha's highest hill behind the
  wrestlers as their pieces are seen; panels standing on the ground when
  turned.
- `src/engine/materials/foliageWind.test.ts`: the sway grows with height
  and nothing moves below the foot; every tree, the bushes and the uprooted
  tree's crown carry it; leaning downwind as far as the wind is strong,
  nothing in still air; the shader patch; a bush and a set's forest lean
  the same in the 3D model.
- `e2e/phase8.spec.ts`: a piece opens in the studio on its set.

## Phase 13.9 coverage (Roadmap 2: Rama shoots Vali)

- `src/features/scenes/sceneTemplates.test.ts`, *Rama shoots Vali*: Rama's
  drawn arrow, nock to tip, passes within 5 cm of Vali's heart (the joint
  point in his chest) and its line stays more than 5 cm clear of every
  capsule of Sugriva's, up to 6 cm before the heart. The scene's four
  grips each land within 22.5 mm, and no two figures overlap by more than
  6 cm (the scene-wide tests).
- `src/data/presets/actionPoses.generate.test.ts`: every drawing hand
  (*hold: 'draw'*) has its palm turned within 45° of the face, across the
  string, never palm out.
- `src/engine/drape/tail.test.ts`: a tail with no swing or lash keeps its
  arc; swung, its tip goes over to the figure's left or right, mirrored;
  swing and lash never change its length (bent joint by joint); lashing, it
  crosses from side to side, swaying wider towards the tip.
- `src/features/accessories/itemStudio.test.ts`, scenery: the bushes are
  scenery with no mounts; their leaves rest on the ground (dipping at most
  4 cm) at their size (±15%), keep their colours, and are the same on every
  build. `placeInScene` stands one 1.5 m in front of a turned figure, facing
  it, picked, not worn, as one undo step.
- `e2e/phase139.spec.ts`: Items → Scenery → *Bush* stands a bush in the
  scene in front of the figure, not worn; undo takes it away.

## Phase 13.8 coverage (Roadmap 2: the saree)

- `src/engine/garments/wrapped.test.ts`, on the feminine body:
  - the wrapped breast band stands more than 1 cm in front of a hugging
    band at the cleavage, and more than 1 cm off the skin there;
  - it is convex across the front at every height: in no narrow sector does
    the cloth lie more than 12 mm behind its furthest point;
  - it stays off the skin, and has no spikes (no vertex over 8 mm from its
    neighbours' average); the pallu built over it has none over 15 mm, as
    every fitted garment is held.
- `src/engine/garments/saree.test.ts`, on the feminine body at rest:
  - the blouse is cut below its neckline, as deep as it says at the front and
    the back (within 8 mm), the neckline its top edge, nothing of the neck;
  - its sleeves reach as far down each upper arm as they say, ending at hems
    (three hems: the waist and the two sleeves);
  - it spans the cleavage (more than 1 cm in front of an unwrapped blouse),
    and its sleeves stay on the arms (under 1 cm off the skin);
  - the pallu covers the front and goes just over the left shoulder, nothing
    of it further down the back;
  - it is pleated along its length and gathered in to the shoulder: narrower
    there than near the waist (by more than 3 cm); across the band near the
    waist the pleats lift the cloth over 0.6 of their depth, once a fold, as
    many folds as pleats (±1), measured against the same band unpleated;
    pressed shallower near the shoulder (under 0.8 of that); its middle as
    far from its sides, in the cloth's terms, near the shoulder as near the
    waist (within 2 cm), so the borders narrow with it;
  - its end behind the shoulder has no border across it (the cloth goes on
    into the fall there): away from the band's sides, every point of the end
    is further from an edge than the hem border is wide;
  - its fall is a fan of pleats facing the back, as wide as the band's
    gathered end at the pin, opening to more than 2.5 times that; its pleats are pressed flat at
    the pin (under a fifth of their depth below) and open deeper than the
    pleat depth below.
- `src/engine/garments/skirts.test.ts`: the nivi's pleats fan out to
  `spread` times their width at the hem (part of the way half-way down), and
  the column at the back hangs straight; without a spread the panel keeps its
  width. Where they are tucked in, the pleats lie flat (under a fifth of their
  depth, but over 2 mm), and they open to their full depth 25 cm down, which
  they keep to the hem. A skirt that hugs the hips is less than a fifth of
  its flare wider a quarter of the way down. Its gathers stand out under a
  fifth of their depth at the top and more than their depth 25 cm down; a
  skirt that does not hug the hips is gathered at full depth at the top.
- `src/data/garments/weaves.test.ts`: the seven weaves are whole looks
  (colours #rrggbb, motif kinds known, border scales and pallu depths in
  range; the silks have sheen, the cottons are matte, zari only in the
  silks). A garment without a weave, or with one not in the catalogue, keeps
  its own look; in a weave it takes the weave's figure, border and end, its
  borders scaled; a wearer's colours go over the weave's, and an end woven on
  the cloth's own colour follows it. A material changes weave in place (the
  same uniforms, the compiled shader keeps them). The saree's pallu carries
  the woven end on its fall; pleated across its width, both its long edges
  are bordered, where a dhoti's fan borders only its outer fold.
- `src/data/garments/garments.test.ts`: a garment's weave survives a save; a
  file without one opens with none; an unknown one is kept.
- `e2e/phase13.spec.ts`: the saree study is worn over the blouse, on the
  chest above the waist, its sleeves reaching past the shoulders. The weaves
  study opens; its first saree is a Kanjeevaram (flowers, the temple border),
  the woven end only on the pallu's fall, the blouse in its own cloth; the
  same after a reload.

## Phase 13.7 coverage (Roadmap 2: faces and builds)

- `src/engine/rigging/softBody.test.ts`:
  - Muscle definition starts each body at its own softness (the feminine
    soft, the masculine sculpted) and runs from fully soft (−1) to the stock
    sculpt (+1);
  - the defined builds (Superhero, Muscular, Mighty, most of Athletic) bring
    the feminine body's definition back; the others leave it soft;
  - on both real bodies, the soft morph moves the torso and leaves the face,
    hands and feet (a millimetre or so at most, and far less than the
    torso), keeping the chest's girth within 3%;
  - the body mesh carries the definition region (low on the head, high on
    the torso);
  - the skin shader's patch scales the normal map's detail by the figure's
    strength over that region;
  - a soft figure gets skin materials of its own, a sculpted one keeps the
    shared ones.
- `src/engine/rigging/bodyShape.test.ts` runs Muscle definition at both ends
  on both bodies. On the masculine body +1 is the sculpt he already has.
  Brow thickness and Lashes leave the skin (they reshape the brow mesh).
- `src/engine/rigging/softFace.test.ts`, on both bodies:
  - *Soft face* widens the face 2.5 cm below the mouth by more than 2 mm.
    The nose tip and lips move less than 0.8 mm. The eyes move less than
    1.2 mm (the fuller cheeks lift the lower lid);
  - *Eyes open* raises the upper lids and keeps the skin off the eyeballs;
  - *Brow thickness* −1 thins each brow below 60% and *Lashes* −1 each lash
    line below 70%, and the wing comes in by more than 1 mm. The mesh's
    pieces are found as the code finds them, and each slider leaves the
    other's piece.
- `src/engine/rigging/faceShape.test.ts`, on both bodies, the rest of the
  face:
  - every new slider at ±1, and Age at ±1, moves the face (over 1.2 mm
    somewhere), mirrored on the two sides within 15%;
  - Eye size grows the eyeballs by an eighth and keeps the lids outside
    them; Eye spacing slides the eyeballs; nothing else moves the eyeballs
    (old included), and young enlarges them;
  - Eye tilt raises the outer corners and lowers the inner; round eyes open
    the upper lid at its middle, almond narrows it;
  - each of the rest moves its own part its own way (lips, mouth corners,
    cheekbones, chin, face length with the eyes still, face width with the
    eyes still, forehead, nose length, bridge and tip);
  - old thins the lips, lengthens the nose, drops the jowls and the ears;
    young shortens the nose;
  - Age's mapping: young below zero, old above, neither at zero.
- `src/features/figures/bodyShape.test.ts`:
  - every face slider sits in one of Body → Face's sections, and none is
    empty;
  - a face type sets the face (the rest of it back to the middle) and
    leaves the body, the muzzle and the cuts; an edit after it leaves the
    body type matched and the face type not; *As modelled* resets the face;
    each is one undo step;
  - a body type keeps the face but for the face sliders it names (Soft);
    *Reset body* keeps the face;
  - Vary is repeatable by seed, stays within each range and within its
    reach, leaves the muzzle and body alone, moves most sliders, and is one
    step;
  - every face type is in range, touches only face sliders, the women's and
    men's lists are as listed, and no two are alike.
- `src/features/figures/characters.test.ts`: a look's face type sets the
  whole face over its body type, its own values win, and a vary seed is
  repeatable; an unknown face type is refused; Rama, Lakshmana, Sita,
  Vasishtha and the beautiful Shurpanakha have their faces, Rama and
  Lakshmana differ, Shurpanakha's eyes are round and slant down.
- `e2e/phase135.spec.ts`: Sita from the picker is the feminine body with
  her own face and no other shape.
- `e2e/phase137.spec.ts` (desktop and phone): a face type from the picker,
  its note and the changed count in a section's header; a slider after it
  (the note reads "Your own face"); Vary and its undo; a women's type on
  the man.
- `src/features/scenes/sceneTemplates.test.ts`: a laptop lists a preset
  however many figures it has; a phone only one-figure presets.
- `src/persistence/documents.test.ts`: files hold up to 24 figures.
- The vanaras' polish:
  - `src/engine/attachments/apeHead.test.ts`: the head form marks its skin
    furred where the fur grows: the crown fully, the bare face not at all,
    the bottom of the collar almost not (`furCover` fades down the collar
    and never rises);
  - `src/engine/materials/bodyColourShading.test.ts`: the furred-skin patch
    is added once, mixes the diffuse toward the fur and lifts it, and
    changes nothing until a fur colour is set; a figure's head skin takes
    its fur colour, or none;
  - `src/engine/drape/tail.test.ts`: the tail's fur is spread from root to
    tip, rooted on the tube (never off it), lying towards the tip; over the
    tuft longer (by more than 1.8×) and brushing round the tip; it follows
    a swung, lashing tail; laid out the same each time. The plain tail
    draws 1,400 strands (half at Low, none Solid) and grows them again when
    it moves; the jewelled tail has none;
  - `src/engine/attachments/itemBuild.test.ts`: only the ape head and the
    mask are built off the main thread. Their arrays, moved as a worker
    sends them (each buffer once), make the same meshes as a build on the
    main thread: every attribute, the triangles, the fur;
  - `src/engine/attachments/proceduralAssets.offThread.test.ts` (with a
    stand-in worker): an item built off the main thread is not ready until
    its build arrives, and is built once; then it is ready, its listeners
    hear, and it is made from the build. A failed build is built on the main
    thread instead, and without workers everything is ready;
  - `e2e/phase137.spec.ts` (desktop): Hanuman's head is built in the item
    worker, then worn, with no builds left in flight; his tail draws its
    fur, and his body its 18,000 strands (`sceneCost` counts a skinned item
    under its item, not as the body).
- The body fur (follow-up):
  - `src/engine/attachments/bodyFur.test.ts`:
    - on the masculine and the feminine body, the back and the tops of the
      arms are furred; the chest, the hands and the legs are not, and the
      arms' underside hardly;
    - the strands are rooted only there, lie down the back and out along
      the arms, their skin weights sum to one, and they are the same each
      time;
    - with an arm raised and bent, 95% of the roots stay within 4 mm of
      their skin;
    - grown again only for a new body or detail level; a new colour only
      recolours; never picked; nothing drawn at Solid; 18,000 at Medium;
    - the strand shader skins, and the GLB export moves a skinned strand
      with its bone;
  - `src/engine/materials/bodyColourShading.test.ts`: the collar variant
    keeps the head's collar fur-coloured to its edge (a separate program);
    body fur gives the figure its own skin, in clay and in textured.
  - `src/export/modelExport.test.ts`: a bush's leaves keep their greens in
    the export (vertex colours), and a mesh whose material ignores its
    vertex colours gains none.
  - `e2e/phase8.spec.ts`: the gallery lists all four pieces (*Rama shoots
    Vali* had been left out of the test's list since Phase 13.9).

## Phase 13.5 coverage (Roadmap 2: character classes)

- `src/features/figures/characters.test.ts`:
  - every character builds (its items, garments, body types and heads
    exist), ids are unique, and every class has at least three;
  - the vanaras with monkey faces share one body, so the ape head is built
    once. Vali and Sugriva are one look, in masks too, but for Sugriva's
    garland, and both are found as matching it. Hanuman is taller than both
    in every form. The monkey-faced vanaras wear the kacha, the masked ones
    the undyed dhoti;
  - Shurpanakha's three forms: the lovely one with no fangs and a natural
    skin, the cut one with both cuts and the wounds and otherwise her
    rakshasi look; their study;
  - the masked vanaras have a mask and a jewelled tail and no ape head; the
    mendicant has neither, but keeps the vanara's long arms;
  - the devas stand on the daśatāla canon and are larger than men; Ravana
    has ten heads and eighteen armed extra arms;
  - no Hanuman holds a mace, in any scene, preset or character;
  - a scene figure naming a character takes its look, and its own fields
    win;
  - applying a character keeps the pose, place and held items. Switching
    replaces the last character's items rather than piling them up.
    Ravana's arms come and go with him; the figure's own extra arms are
    kept and dressed. It is one undo step, and an unknown id changes
    nothing.
- `src/engine/attachments/apeHead.test.ts`:
  - the ape head's mesh is closed and carries its attributes;
  - the fur has over 5,000 finite strands, none rooted on the mid-face;
  - `measureNeck` is checked on a known cylinder;
  - the skinned head matches the rigid one at rest, and after a 40° head
    turn the crown follows the head while the collar stays on the neck.
- `src/engine/geometry/sdfMesh.test.ts`: a sphere meshes closed with every
  triangle facing out; a shell with a pocket meshes only its outside when
  asked; a smooth union stays closed, and a subtraction opens a hollow.
- `src/engine/rigging/bodyRegions.test.ts` (both bodies): the bare face
  takes the face colour round the nose, mouth and under the eyes, and none
  on the crown, the back of the head, beside the ears or the throat.
- `src/engine/drape/tail.test.ts`:
  - the tail hangs from the base of the spine;
  - its profile narrows and ends in a teardrop tuft that closes to a point
    (no ball);
  - it rises in an arc behind the back, scaled by its length and curled by
    its curl;
  - it is a chain pinned at its root; the jewelled tail adds gold.
- `src/engine/attachments/faceItems.test.ts` (both bodies):
  - the monkey mask is finite and clear of the skin everywhere. It covers
    the face from above the brows to under the chin, has its muzzle 2 cm or
    more in front of the lips, and leaves no triangle inside an eye hole.
    Its paint survives the merge, and it takes the item's colour;
  - the wounds: one on the nose and one at each ear, each with blood, all
    finite and facing outwards; the nose's wound lies on the cut, not on
    the nose that was there.
- `src/engine/rigging/faceCuts.test.ts` (both real bodies):
  - *Nose cut off* moves the nose tip back more than 1.5 cm and leaves the
    lips, cheeks and eyes;
  - *Ears cut off* brings both ears in by more than 8 mm and leaves the
    face.
- `src/features/scenes/sceneTemplates.test.ts`: the six character studies
  build valid projects, like every scene.
- `e2e/phase135.spec.ts` (desktop):
  - Hanuman, Ravana and Sita are picked in Body → Type. The ape head and
    tail appear on the Mighty build with Hanuman's face colour; Ravana's
    nine extra heads and eighteen arms replace Hanuman's head; Sita takes
    the feminine body with no extra limbs.
  - One undo brings Ravana back.
  - Picking Vali shows Vali as picked, not Sugriva, who shares his look.
  - The vanara, rakshasa, Shurpanakha and deva studies open with three figures each,
    with no errors.

## Phase 13 coverage (Roadmap 2: clothing engine II, full drape)

- `src/engine/garments/skirts.test.ts` (node, both real bodies):
  - the skirt's cloth: a tube is welded at its seam, pinned all along the
    top and falls to a level hem; columns are spaced at the hem, so a full
    skirt is gathered at the top (a whole number of folds, the hem's girth
    the flare times the top's); a wrap goes round once and on by its
    overlap, its outer end at the seam and its inner end the overlap's
    angle before it, the outer layer paired with the points under it and
    kept further from the skin; the saree's pleats are a panel of folds
    centred where they are set and as wide, four columns to a fold, each
    rising out to its depth and turning back under, as deep at the hem; a
    dhoti worn kaccha has its hem's front and back middles joined under
    the crotch, and its hem round each leg at the sides;
  - the veshti and the draped dhoti on the male body, and the lehenga and
    the nivi saree on the female body, standing, walking, in horse stance,
    seated, kneeling and cross-legged (the dhoti in a lunge too; each on the
    other body standing and seated, the dhoti in horse stance too): under 1% of the cloth inside the
    body and none below the floor, and under 1% of the cloth between
    neighbouring points inside either (the knee showing through taut
    cloth), 4% cross-legged, where cloth is caught between the legs and the
    floor (and 1.5% of the draped dhoti's points: its cloth passes between
    the crossed legs);
  - a hide's ragged hem is uneven within its bound; the tiger skin (standing,
    in horse stance, seated, cross-legged) and the bark cloth (the hard
    poses) settle as the others do, and keep their wrap's outer layer over
    the inner one (a little more open seated than the veshti);
  - the draped dhoti spans between the knees below the crotch in horse
    stance (no V); its pleat fan, solved after it, lies over it (under 3% of
    the fan behind it, against over 20% solved alone);
  - cross-legged, cloth lies over both thighs (the cloth grips the skin);
  - the veshti's outer layer stays over its inner one where they lie
    together (the pinned top row aside);
  - in a side wind the hem goes downwind, the cloth still clear of the body;
  - the same every time.
- `src/engine/garments/garments.test.ts`: the dhoti's pleat fan blows with
  the wind, its free end downwind and clear of the body.
- `src/engine/garments/textiles.test.ts` (node): hides and bark. Stripes,
  patches and spots each cover part of a band round the hips and leave
  ground over the rest; bark's streaks run down the cloth more than round
  it; the marks scale and are the same every time.
- `src/export/modelExport.test.ts`: a tiger skin's stripes go into the
  vertex colours, each vertex as the pattern has it there, over a white
  texture.
- `e2e/phase13.spec.ts` (desktop): the saree study dresses the figure in
  five pieces (the breast band, the saree's yoke and skirt, the pallu and its
  end): the skirt from the hips to the floor round the figure, the pallu up
  to the left shoulder with its end down the back, the band on the chest;
  all five back after a reload. With the wind set towards the back (Body →
  Hair), the pallu's end streams back. The draped dhoti study (horse
  stance): its cloth lies between the knees below the crotch, and its fan
  in front of it at the middle. The hides study's 3D model carries vertex
  colours on every part of the tiger skin, the deer skin and the bark
  cloth, and none on the woven veshti.
- `scripts/garment-bench.mjs` takes the studies `study.veshti`,
  `study.lehenga`, `study.saree`, `study.dhoti-drape` and `study.skins`
  (`study.skins@1` for its second figure); it now waits until no further drape arrives before it
  measures (a body change drapes again once the body's fits are measured).

## Phase 11 coverage (Roadmap 2: character kit)

- `src/engine/rigging/limbRig.test.ts` (node, both bodies): the head
  template is the head and the whole neck with the eyes and brows and the
  face morphs; at the default placement it coincides with the body's own
  head and follows the chest; a right head mirrors a left one, turning and
  tilting outward; it takes the expression, the head size and the neck
  length.
- `src/features/accessories/jewellery.test.ts`: the jewellery in the
  catalogue; rings hang from the bone they close round; a pair goes on both
  arms in one undo step (on a selected extra arm, only there); extra arms
  and heads take the jewellery when dressed; silver is saved, undoable and
  kept per instance; scenes wear pairs and dress extra limbs; Ravana's
  weapons and Rama's kit build on both bodies; the quiver hangs behind the
  right shoulder and the sacred thread crosses the left.
- `src/features/accessories/facialHair.test.ts`: the face fit's landmarks
  are in order on both bodies; six styles; roots on the skin and almost no
  strand inside it; only the long beard hangs (chains), and solid mode keeps
  strand meshes; one per head, None, undo; extra heads take it; saved in the
  project.
- `src/features/accessories/markings.test.ts`: every body has a measured
  torso, wide at the chest; forehead marks lie on the forehead skin, above
  the brow ridge; paste, ash and scars lie on the chest skin (scars within a
  seam's width); one forehead mark per head, the chest paints replace each
  other, the scars stay; extra heads take the mark and fangs.
- `src/data/assets/fits.generate.test.ts`: the stored ring, ear, face and
  torso fits match a fresh measurement (regenerate with
  `AKRITI_WRITE_FITS=1`).
- `src/data/presets/actionPoses.generate.test.ts`: Apasmara's pose is solved
  and checked on the dwarf's build (`type: 'dwarf'`), its forearms on the
  floor (`forearm-down`).
- `src/data/gallery/canon.test.ts`: in both Nataraja pieces, Apasmara is a
  dwarf face down under the standing right foot, his head on Nataraja's
  right, with the foot linked to his back and Nataraja raised by it; lying
  at full length, low on the floor, the head raised.
- `src/features/scenes/sceneTemplates.test.ts`: the foot reaches his back
  (1 mm) and no figure passes through another; presets hold as many
  figures as a file does (since Phase 13.7); a giant (1.35×) makes its
  contact, the blessing reaching a man's head.
- `src/persistence/documents.test.ts`: files hold up to five figures, not
  six (raised to 24 in Phase 13.7).

## Phase 12 coverage (Roadmap 2: Rama and Ravana)

- `src/features/scenes/sceneTemplates.test.ts`: in *Rama and Ravana*, Rama's
  drawn arrow points at Ravana's heart: its line from nock to tip passes
  within 5 cm of the chest skin over the heart, which lies ahead of the tip
  (`AKRITI_AIM=1` prints how far off in yaw and pitch, to re-aim after a
  move). The three figures also go through the overlap tests.
- `src/data/scenes/ravanaArms.generate.test.ts`: Ravana's eighteen weapon
  arms, solved on the muscular build, stay as stored: each wrist within
  4 cm of its target, each weapon within 15° of its direction (regenerate
  with `AKRITI_WRITE_ARMS=1 … -t "are solved"`). Every weapon stays 2 cm
  clear of the trunk, head and legs. No two weapons come within 1 cm of
  each other: their real meshes are built where the scene holds them, each
  arm moved back to where it hangs behind the shoulder, and the noose's
  rope hangs straight down from the fist. In the browser, the e2e hook
  `itemGap` measures the same thing between any two items.
- `src/data/presets/actionPoses.generate.test.ts`: Rama's archer stance,
  Lakshmana ready and Ravana defiant (on the muscular build) are solved and
  checked.
- `src/data/assets/fits.generate.test.ts`: the face fits, measured again
  after the fix that keeps the outer lip at the mouth line.
- `src/data/gallery/pieces.test.ts`: the piece is published with its model,
  images and view.
- `src/engine/rigging/bodyShape.test.ts`: the leg and arm length sliders at
  their new minimum (0.7×) keep the mesh clean and the feet on the floor.
- `e2e/phase11.spec.ts` (desktop): ten heads in a row, crowned, with the
  fierce face, one turned, kept over a reload; the ten-heads study opens
  with nine extra heads in kirita-mukutas; facial hair chosen, coloured,
  lengthened, replaced, kept and taken off (not offered among Items); marks
  from Body → Face and Body → Skin, kept over a reload; the Nataraja group
  opens with Apasmara as a fourth figure, of the Dwarf type, lying low, and
  no fifth can be added; armlets on both arms, one in silver, the drawn
  Kodanda in a hand and the quiver on the back.

## Manual happy path (Phase 11)

1. Body → Heads → add to 10 in a row; Heads → Dress like the first after
   putting a kirita-mukuta on the body's head: every head is crowned.
2. Body → Face → Facial hair → Twirled moustache: on every head after
   Dress like the first. Try the long beard in white.
3. Body → Face → Forehead mark → Tripundra; Fangs. Body → Skin → Red sandal
   paste, Battle scars.
4. Items → Jewellery → Keyura: both arms; Inspector → Silver.
5. Gallery → Nataraja: Apasmara lies under the right foot, looking up. Open
   in studio: the group piece opens with four figures.
6. Body → Type → Dwarf: short limbs, a large head, a round belly.

## Phase 10 coverage (Roadmap 2: clothing engine)

- `src/engine/garments/garments.test.ts` (node, both real bodies):
  - cutting: on the line (within the snap), winding kept, subdivision splits
    each triangle in four, a cut through both legs leaves the right rings;
  - the kaccha dhoti: a waistline and a hem round each leg, each on its cut
    line; the front of the waist between the hips and the navel, the hem
    below the knee joint; clear of the skin almost everywhere (the drape's
    own skin search, at rest), loosest at the hem; no spikes; built in well
    under a second; keeps only the morphs that move it;
  - layers, bands and regions, rolls and borders measured on the finished
    cloth;
  - the pleat fan: settled outside the body (measured from the skin) and
    above the floor when standing, seated, kneeling and cross-legged; the
    same every time; the fine settle for publishing likewise;
  - the give: posed as the GPU poses it (at rest, the build itself); after
    it, kneeling, cross-legged and in a lunge, less than a third of the cloth
    that was inside the body still is, and no point is pressed past its own
    skin;
  - colliders over a garment keep a point clear of the cloth, not only the
    skin.
- `src/data/garments/garments.test.ts`: the catalogue is data the engine
  can build (known joints, spots and regions, levels in range, ease from top
  to hem, colours); garments are per figure and one undo step; saved and
  restored; project format 8, a version 7 file opens with bare figures; a
  bad colour is refused; the study scene dresses Rama; an unknown garment in
  a scene is refused.
- `src/export/modelExport.test.ts`: a textile's border baked into a texture
  (gold, the line, plain cloth at the right distances from the hem); the
  give baked into a posed body, exactly as three.js skins it when there is
  none.
- `e2e/phase10.spec.ts` (desktop): the study scene dresses Rama (the dhoti
  from the hips to mid-shin, its fan in front, the uttariya over the
  shoulder), still dressed after a reload; seated, the fan falls between the
  knees to the floor, not through the legs or under the floor; the GLB
  export carries each garment with its border and shine textures.
- **Stress bench** (`node scripts/garment-bench.mjs`, needs the dev
  server): the three clothing studies × stock and heavy bodies × relaxed
  standing, sitting, cross-legged, kneeling, lunge, aramandi and a leaping
  strike. It writes `test-results/garment-bench/bench.jpg` (front and side
  views) and `bench.json`. For each garment it scores the share of points
  more than 4 mm inside the posed skin: fitted cloth with the give (and
  without it), and buried (under a part of the body touching another).
  Latest run: fitted cloth at most 0.33% inside after the give (up to 12.8%
  before it); hanging cloth at most a few points.

## Manual happy path (Phase 10)

1. Library → Scene → Presets → *Rama in dhoti and uttariya (clothing study)*.
2. The dhoti sits just under the navel, rolled at the waist; the pleats hang
   in front; the uttariya crosses from the left shoulder to the right hip,
   its end hanging there.
3. Poses → Everyday → Sitting: within a second the pleats fall between the
   knees to the floor. Try kneeling, the lunge and cross-legged: no knee,
   calf or hand comes through the cloth.
4. Body → Type → Heavy: the garments are rebuilt for the new shape.
5. *Ravana's dress* and *Dhoti and girdle*: the yellow silk with red
   flowers, the white sash with gold ones, the red girdle's loops on the
   thighs.
6. Settings → Export → 3D model: the exported GLB shows the gold borders.

## Phase 9.5 coverage (Roadmap 2: canon pass; face and body colours)

- `src/engine/rigging/bodyRegions.test.ts` (both real bodies): part
  weights added once and in range; lips on the mouth, not the nose or chin;
  eyelids on the upper lid, not the cheek or brow; palms on the thumb side,
  not the back; every fingertip; soles, not the top of the foot or the shin;
  nothing on the chest, back or thighs.
- `src/engine/materials/bodyColourShading.test.ts`: colours and strengths as
  uniforms; the shader takes the weights once; a figure gets its own skin
  only when it needs one; the iris material only with an eye colour; the
  model export writes the parts into vertex colours.
- `src/features/figures/bodyColours.test.ts`: swatches, normalising,
  Shyama's colours, undo, per-figure colours and duplicates, save and load,
  rejected values, scenes.
- `src/data/gallery/canon.test.ts` (both real bodies): the gallery pieces
  keep the canon pass. Nataraja: the damaru and the flame behind, the
  crescent moon, the jata, the smiling face; *abhaya* to the front with the
  middle fingertip at the throat line; *gaja hasta* across the body and
  hanging; the raised leg across, its foot no higher than the standing knee.
  Shivakami's pose: *Katakamukha* in the right hand, the right leg planted
  (the group piece she stood in was taken down). Durga: eight arms, every item one of the gods' gifts, the
  trident in the main right hand; Mahisha with sword and shield.
- `actionPoses.generate.test.ts` now also checks a solved hand's finger
  direction (`fingers`) and an empty hand's hasta.
- `e2e/phase95.spec.ts` (desktop): lips, eyes and soles from Body → Face on
  a figure with extra arms, saved, undoable, reset; Shyama brings its
  colours in one undo step.

## Phase 9 coverage (Roadmap 2: look development)

- `src/engine/rendering/reflections.test.ts`: each light preset's
  surroundings (sky, ground, a softbox per light); only metals and polished
  stones take the map.
- `src/engine/materials/figureMaterials.test.ts`: skin wraps light (once,
  chained, its own program key) on clay, tinted and textured skin; clay
  keeps the body's normal map and the painted eyes; a chosen colour keeps
  the detail.
- `src/engine/materials/finishes.test.ts`: bronze and stone replace every
  material under a figure or the items (open shapes stay double-sided),
  switch between each other, pick up meshes added later, and *As is* puts
  every original back.
- `src/engine/rigging/faceExpressions.test.ts` (both real bodies): the face
  is measured (eyes, nose, mouth, corners, brows in place); each expression
  in four steps on the body and brows, added once; only the face moves, by
  millimetres at 50% and about twice that at 100%; nothing enters an eye at
  any step or halfway through one; *Serene* lowers the lids; *Smile* lifts
  the corners; *Fierce* lowers the inner brows and the corners; the brow
  mesh moves with the skin; one expression shows at a time, its steps
  filling in turn.
- `src/features/figures/faceExpression.test.ts`: the offered expressions
  match the engine's; strengths are clamped and rounded; a new expression
  starts at 50%; picking, strength
  and *Neutral* are undoable; each figure keeps its own face and a
  duplicate copies it; saved and restored; bad strengths rejected; scenes
  set a face.
- `src/features/projects/projectService.test.ts`: a face change alone is
  autosaved.
- `src/features/figures/composition.test.ts`: the finish is saved, and older
  files open as *As is*.
- `e2e/phase9.spec.ts` (desktop): bronze and stone on the body and extra
  arms, saved, and back; the Pandal light; iconographic skin colours; a face
  expression and its strength on the body and brows, saved, undoable.

## Manual happy path (Phase 9)

1. Body → Face: *Serene* (starts at 50%), then *Fierce*, dragged to 100%.
   Look from the side.
2. Scene → Light: *Pandal*. Scene → Finish: *Bronze*, then *Stone*, then
   *As is*.
3. Items: a crown and a trishul; turn the camera to see the gold reflect.
4. Body → Skin → Custom: *Shyama*.

## Phase 8 coverage (Roadmap 2: gallery)

- `src/data/gallery/pieces.test.ts`: piece ids are address-safe and unique;
  each piece is staged from a template that names it, shares its credit and
  is left out of the presets; every piece is published (all files, a valid
  view, a meshopt-compressed GLB under 8 MB).
- `src/gallery/route.test.ts`: addresses under `/` and `/Akriti/`; index,
  piece, missing piece, not found; links to pieces, files and the studio.
- `vite/galleryPages.test.ts`: a piece's page carries its own title,
  description and preview image (absolute with an origin), escapes text, and
  replaces only the gallery's tags; the 404 page is not indexed.
- `src/gallery/GalleryApp.test.tsx`: the index lists every piece; a piece
  shows its story, note and sources, opens in the studio with its scene, and
  waits for *View in 3D*; a missing piece says so.
- `e2e/phase8.spec.ts` (desktop and phone, built under `/akriti/`):
  - the gallery lists every piece with its image, without loading three.js;
  - a piece's own page has its preview tags before any script runs, its
    story and sources, and its 3D view loads;
  - *Open in studio* gives a three-figure editable copy as a new project;
  - the studio's *Gallery* link and the gallery's *Studio* link;
  - unknown addresses get a 404 status and say what is missing;
  - *Share* copies the link where there is no share sheet.

## Manual happy path (Phase 8)

1. In the studio, press *Gallery* in the top bar.
2. Open *Durga, slayer of Mahisha*; read the story and sources.
3. *View in 3D*: walk around the piece, zoom in on the weapons.
4. *Share*, open the link in another browser: it opens straight on the piece.
5. *Open in studio*: an editable copy as a new project.

## Phase 7 coverage (export & finishing)

- `src/export/modelExport.test.ts`: the GLB bake matches three.js's own
  skinning (morphs and bones) on both bodies' real meshes, posed, to 0.1 mm.
- `src/features/export/exportSettings.test.ts`: image sizes (screen
  multiples, HD / 4K, shapes, device caps). A different shape keeps the
  screen's view (perspective and orthographic).
- `src/persistence/migrations/repair.test.ts`: import repairs for unknown
  joints, items on missing arms, repeated ids, contacts to missing figures
  and unknown bodies. Each repair is reported. A sound file is unchanged,
  the input is never modified, and a damaged file is still refused.
- `e2e/phase7.spec.ts` (desktop and phone):
  - PNG at ×2 screen size, opaque; settings remembered after a reload;
  - square HD with a transparent background, decoded in the browser: clear
    corners, solid figure;
  - a two-figure scene as GLB, parsed: both figures named, more than 15
    meshes, posed on the floor;
  - the first-run hint shows once and goes when the user switches to Edit;
  - every visible button in the workspace, library tabs and settings tabs
    has an accessible name.

## Manual happy path (Phase 7)

1. Library → Scene → Presets → Durga and Mahishasura.
2. Settings → Export: 4K, Landscape, Save image. The PNG matches the view,
   with no grid or handles.
3. Transparent, Portrait, Save image: the figures and their shadows on a
   clear background.
4. Save 3D model: open the GLB in a glTF viewer. Both figures are posed,
   with Durga's eight arms, weapons, hair and horns.
5. Settings → Project → Export project. In a private window, import the
   file: the same scene opens.

## Phase 6.5 coverage (action poses, contacts & starter scenes)

- `src/data/presets/actionPoses.generate.test.ts`: solves the Action,
  Together and Iconography specs on both bodies' real meshes and checks
  them every run:
  - wrist within 3 cm (5 cm with a palms contact), weapon or palm direction
    within 12°, elbow direction within 30°;
  - anchors such as the nock at the cheek, and two-handed grips within 2 cm
    and 15°. An anchor's gap is a distance from the skin in any direction,
    or with `along` a point that far straight out from it (Rama's nock, 11 cm
    out from the ear);
  - a spec's `aim` (Rama's draw): after solving, the chest is bent until the
    held arrow rises at the given angle, which the Rama and Ravana heart test
    needs;
  - ground contacts, grounding or the stored airborne height;
  - no arm deeper than 3 cm into the body (collision capsules).
  - Re-solve after editing a spec (writes `actionPoses.data.ts`):
    `AKRITI_POSES=<ids> AKRITI_WRITE_POSES=1 npx vitest run src/data/presets/actionPoses.generate.test.ts -t written`.
- `poses.collision.test.ts`: every pose preset on both bodies, no limb
  inside the body beyond the tolerance.
- `src/features/scenes/sceneTemplates.test.ts`:
  - every template builds a valid project with fresh ids and leaves the
    template unchanged;
  - held and extra-arm items are in place;
  - a phone lists only singles;
  - every scene's contacts solve on the real meshes, placed as in the
    scene, within 1.5 × tolerance.
  - `AKRITI_SCENE_REPORT=<file>` writes each contact's distance.
- `src/features/scenes/links.test.ts`: contacts saved and read back,
  rejected when they name a missing figure, removed with their figure and
  back on undo, removal as one undo step, *waiting* until both figures are
  on screen.
- `itemStudio.test.ts`: `holdInHand` replaces what the hand held, re-shapes
  it, and undoes in one step.
- `e2e/phase65.spec.ts`:
  - a duel from Scene → Presets: contact made, re-made after a heavier body
    and after swapping the sword for a gada, restored after a reload, and
    the template unchanged;
  - `?scene=` links;
  - removing a contact and undo;
  - iconographic sources;
  - the hand picker;
  - Settings → Project → *Load a scene…*;
  - a preset loads into the open project, one Undo brings the old one back;
  - phone: one-figure presets only, and the sheet steps aside.
- Scene thumbnails: `npm run thumbs:scenes` with the dev server running.

## Manual happy path (Phase 6.5)

1. On a laptop, Library → Scene → Presets → *Leaping duel*. One figure is in
   the air with its hair lifting; the blade meets the other's shield.
2. Body → Type → Heavy for the attacker; the blade still meets the shield.
3. Items → Gada → *Right hand*: the gada replaces the sword and lands on the
   shield. The contact list says *Touching*.
4. Reload: the project is back with its contact. Open the preset again: it
   still has the sword.

## Phase 6.2 coverage (simpler workspace & hand gestures)

- `src/data/mudras/hastas.test.ts`:
  - the 28 hastas are present, described and sourced, and derived hastas
    share their parent's fingers;
  - on both bodies, tip contacts meet after the solve (1.2 cm for one finger,
    1.5 cm for two side by side);
  - Mukula's five tips gather within 3 cm, with no finger bent backwards.
- `mudras.contacts.test.ts`: Dhyana seated and standing on both bodies, with
  height-field penetration checks (the other hand and forearm, the belly, the
  legs) under 5 mm.
- `e2e/phase62.spec.ts`:
  - the top bar keeps only the everyday controls;
  - Camera taps never open the inspector, Edit does, and panel picks switch
    to Edit;
  - Settings → View and Defaults (applied to a new project, kept after a
    reload);
  - Body and Items sub-tabs;
  - Hands: a hasta, per-joint fingers, Dhyana in front of the body;
  - phone: the settings sheet and a hasta by touch.
- Shared e2e helpers (`e2e/helpers.ts`) reach controls that moved: `setMode`,
  `openInspector`, `openSettings` / `closeSettings`, `libraryTab`,
  `bodySection`, `addAsset` (hair via Body → Hair, anything else through the
  Items search), `chooseBodyModel`, and `projectName` (the top bar's
  `data-project-name`).

## Phase 6 coverage (multi-figure composition)

- `src/features/figures/composition.test.ts`:
  - figures are added beside each other up to five (three until the
    post-roadmap review), each standing relaxed with its default hair; a
    sixth is refused with a notice;
  - switching figures swaps data unchanged and is not an undo step;
  - undo and redo cover edits on several figures and adding a figure;
  - duplicates get fresh ids, with held items re-pointed to the copy's arms,
    and share no state;
  - removing and renaming figures; the last figure cannot be removed;
  - figures selected together move and turn rigidly; size is clamped and
    applies to each; a half turn reads as Y = 180;
  - format v7 saves every figure, the scene look and the order, and round-trips
    exactly; v6 files are upgraded;
  - composition framing equals the single-figure framing for one figure;
    orthographic zoom is the inverse of distance; joint angle and distance
    labels; every lighting preset is complete.
- `src/persistence/documents.test.ts`: up to 24 figures in a file; more,
  duplicate figure ids and item ids shared between figures are rejected.
- `e2e/phase6.spec.ts`:
  - desktop happy path: three figures (two bodies, one larger, one a turned
    duplicate) posed independently; room for more; tapping a figure switches to
    it; views never change poses; everything survives a reload;
  - desktop: select all and move together; rename, remove and undo in the
    outline;
  - desktop: lighting, background, floor and orthographic view are saved;
    the height ruler reads 1.6–2.0 m; the elbow angle is about 180° at rest;
    the tape measures 0.50 m between two floor points;
  - phone: *Add figure* is disabled; an imported three-figure project keeps
    every figure, and they can be switched between.

## Manual happy path (Phase 6)

1. Library → Scene → *Add figure* twice. Make figure 2 Feminine and give it
   Yoga → Tree; make figure 3 larger (Size 1.3) and give it Martial arts →
   Guard.
2. Tap figure 1 in the viewport: it becomes the one being edited, and its
   pose is untouched.
3. *Select all*, then move: all three move together.
4. Lighting → Dramatic; Floor → Solid; Views → Orthographic, then Front, Left
   and Top.
5. Guides → Heights and Joint angles; select an elbow.
6. Reload: every figure, pose, size and the scene look are back.

## Phase 5.8 coverage (hair & flowing items)

- `src/engine/drape/drape.test.ts` (node, real meshes, both bodies):
  - six hair styles, rudraksha, mund mala and flower garland draped in
    standing, bending, kneeling, front kick and star jump. No chain point is
    more than 4 mm inside the posed skin. No drawn strand point is more than
    1 cm inside (creases, see ADR 0013);
  - the same input gives the same drape, byte for byte;
  - wind along +X moves the hair tips more than 3 cm that way;
  - gravity along the figure's +Z (lying face down) moves them forward more
    than 5 cm.
- `src/features/accessories/hairAndWind.test.ts`:
  - default hair for each body, and the swap on a body change only while
    untouched;
  - hair settings over style defaults, with undo and reset;
  - every soft catalogue item has a soft definition with a finite plan;
  - wind is clamped, undoable, and saved and loaded (v6);
  - v5 files open in still air;
  - invalid hair or wind is rejected.
- `e2e/phase58.spec.ts`:
  - desktop: a new figure has hair; long hair and a rudraksha drape, and
    drape again on Bending (the full drape arrives, none fail); hair
    settings, wind, undo/redo, autosave and reload; Solid detail;
  - desktop: default hair follows the feminine body; a held garland and a
    japa mala drape;
  - mobile: hair controls by touch; Low detail by default on a touch screen.

## Manual happy path (Phase 5.8)

1. A new project: the figure has short hair. Items → Long hair and Rudraksha
   mala.
2. Poses → Everyday → Bending: the hair falls past the face and the mala
   hangs away from the chest.
3. Select the hair: set Length 140 %, Curl 40 %, a colour. In Wind, set
   Strength 60 % and Direction 90°: hair and mala stream to the figure's
   left.
4. Items → Japa mala: it hangs from the hand.
5. Orbit: the hair is full from every side, and nothing re-drapes while
   orbiting.
6. Reload: everything is identical.

## Phase 5.5 coverage (body types & sculpting)

- `src/engine/rigging/bodyShape.test.ts` (node, real meshes, both bodies).
  At both ends of every slider:
  - the body visibly changes;
  - no triangle turns over (< 0.05 % of the mesh, measured against the stock
    triangles);
  - the feet stay on the floor (2 mm).

  Also:
  - every body type keeps every bone's orientation for a pose;
  - each type is visibly different;
  - ājānubāhu fingertips reach the kneecaps with the arms hanging;
  - shapes apply idempotently, and the stock shape restores the loaded body
    exactly.
- `src/engine/posing/contacts.test.ts` → "contacts on sculpted bodies":
  prayer, tree, sitting, kneeling and the chin mudra are re-made at slider
  extremes (short/long arms, big hands, short/long legs, big head, heavy,
  muscular and broad, thin and small) and on every body type of both bodies.
- `src/engine/fitting/fitBody.test.ts` → "fitting sculpted bodies":
  - garlands stay clear of the reshaped skin;
  - hair stays outside it;
  - the flower garland moves out with a heavier chest.
- `src/features/figures/bodyShape.test.ts`:
  - value normalisation and body keys;
  - every type and iconographic proportion is in range and sourced;
  - a slider drag is one undo step, separate from pose edits;
  - types replace and proportions add;
  - gendered types;
  - no empty steps;
  - project v5 round-trip;
  - v4 files open with the stock body;
  - invalid shapes rejected;
  - the `akriti.bodies` file round-trips and rejects bad input.
- `src/features/figures/modularFigure.test.ts`: pose files v3 carry
  validated contacts; v1/v2 pose files still load.
- `e2e/phase55.spec.ts`:
  - body type and height slider: the pose is unchanged, the head rises, fits
    are measured in the browser, the slider and the type are separate undo
    steps, and the shape survives a reload;
  - extra arms lengthen with the arm slider, and a held trishul keeps its
    world size with bigger hands;
  - prayer palms meet on a long-armed body and are re-made after a further
    sculpt;
  - ājānubāhu, reset, and My bodies (save, re-apply, delete);
  - touch: a type and a slider from the bottom sheet.
- `npm run audit:bodies` (dev server running) renders every preset on every
  body type of both bodies, wearing a crown, jata and mala and holding a
  trishul (front and ¾). `npm run thumbs:bodies` re-renders the body-type
  thumbnails.

## Manual happy path (Phase 5.5)

1. Library → Body. Pick Heavy, then switch to the feminine body and pick
   Elder.
2. Raise Muscle: arms, Head size and Hand size.
3. Poses → Yoga → Prayer: the palms meet. Items → crown, jata, trishul and a
   flower garland: the crown and hair sit on the bigger head, the trishul in
   the bigger fist, the garland over the chest.
4. Body → My bodies: save it as "Elder sage". Reset body, then apply "Elder
   sage" again.
5. Reload: the body, pose and items are as they were.

## Phase 5 coverage (accessory & object studio)

- `src/data/assets/itemFits.test.ts` (node, real meshes, both bodies):
  - each body's Grip wraps a 14 mm shaft at its grip point: the palm and
    every finger's middle and tip phalanges touch within 4 mm, and nothing
    enters the shaft by more than 1.5 mm;
  - the Grip arm placement holds a shaft upright with the forearm forward,
    and the Cupped placement turns the palm up;
  - hair built on the skull fit never cuts into the skin.
- `src/data/assets/garlandFits.test.ts`: every garland on every body keeps
  clear of the skin along 200 samples of its curve and reaches its depth.
  `fits.generate.test.ts` fails when the stored fits drift from a fresh fit.
- `src/engine/fitting/fitBody.test.ts` (Phase 5.3): the fitter the browser
  runs reproduces the stored fits on both bodies (skull 1 mm; garlands, hair
  and hand points 3 mm).
- `src/engine/posing/contacts.test.ts` (Phase 5.3): declared contacts hold on
  their own body, across bodies both ways and on a re-proportioned lab body;
  solving is a no-op when they hold, and deterministic; detection.
- `src/engine/posing/bodyCollision.test.ts` (Phase 5.3): capsule fit; no
  overlaps at rest; no preset passes a part through another; an elbow cannot
  fold the forearm into the chest; moving out of an overlap is allowed.
- `e2e/phase53.spec.ts` (Phase 5.3): skin colour (desktop and touch); body
  collision through the sliders, and with limits off; the camera never ends
  up inside the body; the corner joint handle on touch; the in-browser
  fitter (Web Worker) matches the stored fits.
- `src/features/accessories/itemStudio.test.ts`:
  - catalogue: every item builds on every body, with metadata and defaults;
  - open shells one sees into (the shield's dome, the quiver's and the
    kalasha's mouths, the conch's opening) are drawn on both sides, so they
    are not see-through from behind;
  - search by name, tag or deity, ignoring case and accents;
  - per-body grip, palm and fingertip placement, mirrored on the right hand;
  - resize, hide, duplicate and remove, all undoable;
  - detach to the scene and attach again (one undo step each); free items
    are reset upright where they stand, and their missing assets counted;
  - Grip and Cupped hand shaping;
  - body switch refits default-placed items and grips, but not edited ones,
    in one undo step;
  - project v3 round-trip with scene objects; duplicate ids across
    attachments and scene objects rejected; v2 files upgraded.
- `e2e/phase5.spec.ts`:
  - happy path: four extra arms → search and add a crown, jata and mund mala
    → kapala and trishul to two extra arms (the hand closes) → resize → the
    Resize gizmo → detach to the scene (stays in place) → move it → add a
    sword, remove it with ×, undo/redo → reload restores everything → attach
    the trishul to a hand again;
  - Mudras library tab: Grip with its arm placement;
  - touch: search, add and remove with taps.
- `npm run audit:items` (dev server running) renders every item on both
  bodies from front, side and two close-ups, the hand posed for how the
  item is held. It reports a lost WebGL context.

## Manual happy path (Phase 5)

1. **Arms** tab: **Add pair**. **Items** tab: search "crown", add the Mukut;
   add Jata hair and the Mund mala.
2. **Arms** tab: select the first extra arm. **Items**: add the Kapala. Select
   the second extra arm, add the Trishul: that hand closes round the shaft.
3. Tap the trishul row. Drag **Size**, or choose **Resize** and drag the
   handle on the figure.
4. Set **Attached to** to "Free in the scene": the trishul stays where it was
   and can be moved anywhere. Set it back to a hand: it returns to the grip.
5. Wait for "Saved", refresh: everything is restored.

## Phase 4 coverage (hands & mudras)

- `src/data/mudras/mudras.contacts.test.ts` (node, real meshes, both bodies,
  both hands): Chin / Jnana / Vitarka thumb and index tips within 6 mm; Abhaya
  palm out and fingers up at shoulder height; Varada palm out, fingers down;
  Vitarka at chest height; Chin palm up and Jnana palm down over the knee in
  Easy seat; Anjali palms together; Dhyana palms up, right resting on left.
- `src/features/posing/handActions.test.ts`: hand detection from a selected
  joint; mudra application (fingers replaced, arm placed, one undo step,
  placement optional, per-body values, two-handed, extra arms); copy hand
  across sides and to extra arms, with/without wrist; reset; finger curl /
  spread; limits; "My hands" save / list / apply / delete, survival across a
  fresh connection, export → import into a fresh database, invalid files.
- `e2e/phase4.spec.ts`: happy path (Abhaya on the right hand → curl a finger →
  set one joint → copy to the left hand → autosave → reload → identical pose);
  circle mudra closes thumb and index on the rendered skeleton; Anjali sets
  both hands and undoes in one step; saved hand survives reload and applies to
  an extra arm; touch flow from the bottom sheet.

## Manual happy path (Phase 4)

1. Open the inspector, choose Right arm → Wrist. The hand editor appears below the sliders.
2. Tap **Abhaya**: the arm rises, palm out; the card shows the description and sources.
3. Open **Fingers**, curl the little finger, tap ring joint 3 and set its curl.
4. Open **Copy, reset & save**, choose Left hand, **Copy hand**.
5. Wait for "Saved", refresh: both hands are exactly as left.

## Phase 3 coverage

**Unit (Vitest: 171 tests in 19 files)**

`limbRig.test.ts` runs on the **real GLB skeleton and body mesh**. The test
loader now rebuilds skinned meshes.

- Arm templates are cut for both sides, with normalised chain weights and a
  fitted shoulder cap.
- With the default mount, the extra arm coincides with the natural arm:
  bones, and skinned vertices to 1 mm, on a posed torso.
- Identical pose values give identical results on extra and natural arms.
- A mount angle equals the same shoulder pose, and the elbow still hinges.
- Offset translates the arm; scale lengthens it about the shoulder.
- A right arm with the same values is the mirror of the left one.
- Arms follow the chest.

`modularFigure.test.ts`:

- **Arms:**
  - add, pair, 4/6/8 arrangements and remove, with stable ids and symmetric
    placement;
  - the 16-arm cap;
  - extra-arm poses are independent of the natural arm and of each other;
  - reset pose keeps arm placement;
  - mirror an arm to the other side.
- **Attachments:**
  - target choice (head; the selected arm's hand; a free hand);
  - grip on held objects;
  - hair replaces hair;
  - removing an arm removes its items and the stale selection, and undo/redo
    restore them;
  - retarget re-places the item, with right-side defaults mirrored;
  - every catalogue asset has geometry, licence and defaults.
- **Mirroring:** whole-figure mirror flips arms and items and is an
  involution.
- **Format v2:**
  - round trip, plus load into the stores;
  - v1 → v2 upgrade;
  - dangling or inconsistent references rejected with messages: missing arm,
    wrong-arm joint, wrong-side pose keys, duplicate ids, bad scale, NaN;
  - unknown assets are kept;
  - pose files carry extra-arm poses, and v1 pose files still load.

**E2E (`e2e/phase3.spec.ts`)**

- **Happy path (desktop):**
  1. Add four arms (6 in total) and arrange one by offset and angle.
  2. Pose an extra arm's elbow: the natural arm and the other arms don't move
     (world positions).
  3. A gizmo drag on an extra-arm shoulder.
  4. Tap an extra arm on screen: it selects that arm.
  5. Attach a trishul to the extra arm and a crown to the head.
  6. Move the arm: the trishul keeps its offset from the hand (to 0.1 mm).
  7. Autosave → reload: arms, poses, placement, items and world positions are
     identical.
  8. Export → new browser context → import: identical. No console errors.
- Removing an arm removes what it held; undo restores both.
- 8-arm arrangement, arm visibility (the rig is hidden), hair replacement,
  first-free-hand targeting, whole-figure mirror of arms and items,
  arrangement back to 2 with an undo notice.
- **Mobile:** arrangement, the shoulder-placement slider and adding a chakra
  to the selected extra arm, all by touch.

Totals: Vitest 171/171; Playwright 37 passed, 23 skipped (each spec runs only
in its own viewport).

## Manual happy path (Phase 3)

1. Open **Library → Arms** → tap **4**. Then **Add pair**: six arms.
2. Tap **Left arm 3**. In the inspector, under **Shoulder placement**, lower
   it (Up/down, Raise/lower).
3. Tap an extra arm's forearm on the figure, or use the joint list ("Left arm
   2 → Elbow"). Bend it. Only that arm moves.
4. With that arm selected, open **Items** → **Trishul**. The hand closes
   around it. Add **Mukut**, **Jata** and **Crescent moon**.
5. Rotate the arm's shoulder: the trishul moves with the hand.
6. Refresh. Everything is restored. Export, then import in a private window:
   identical.

## Phase 2 coverage

**Unit / component (Vitest: 146 tests in 17 files)**
- `poseOps.test.ts`: mirror swaps sides and reflects centre joints and hips; it is an involution and never mutates its input. Copying a limb to the other side. **On the real rig:** a mirrored asymmetric pose (centre twists, hips offset) gives the exact reflection of every joint position, and the hips offset moves the whole body in figure space.
- `poses.test.ts`: preset ids, categories and descriptions; every preset passes the pose schema and respects the anatomical limits; grounded presets carry a fallback height; traditional forms are labelled as approximations.
- `historyStore.test.ts`: undo/redo order; slider bursts merge; a slow gizmo gesture stays one step; discrete actions get their own steps; presets, mirror, hips, placement and body model are all undoable; the redo branch is discarded after a new edit; loading isn't recorded; history is capped at 200 steps.
- `documents.test.ts`: JSON round trip. Rejects non-JSON, oversized files, wrong format, project/pose mix-ups, newer versions, unknown joints, out-of-range values (with the JSON path), unknown fields, missing body models, and multi-figure files.
- `projectService.test.ts` (fake-indexeddb): a new project isn't stored until edited; debounced autosave; **refresh recovers the exact pose, hips and camera**; name/list/reopen; duplicates share no state; deleting the open project; **export → import into an empty browser reproduces the composition**; importing an existing id makes a copy; invalid files leave the work untouched; pose import is one undo step.
- `Phase2.test.tsx`: applied presets stay editable and the preset data is unchanged; reset and mirror via buttons and undo/redo; disabled states; keyboard shortcuts (but not in text fields); copy to the other side; hips controls; rename; Esc closes the dialog without deselecting.

**E2E (`e2e/phase2.spec.ts`, real IndexedDB, real downloads and file choosers)**
- **Happy path (desktop):** Neutral standing preset → raise the arm and bend the elbow → rename → autosave → reload → identical pose, hips and camera; no console errors.
- Grounded kneeling preset measured on the mesh; switching body re-measures; drop to floor.
- Undo/redo with buttons and keyboard; a slow gizmo drag undoes in one step.
- Exported `.akriti.json` → **new browser context** → import → identical pose, hips and placement → survives a reload there too.
- Broken project and future-version pose files show error notices and leave the pose unchanged.
- Pose export → new project → pose import.
- Duplicate, edit the original, reopen the copy unchanged.
- **Mobile:** library sheet replaces the inspector sheet; the viewport stays above 40% of the screen; presets, undo and redo by tap; survives a reload.

Totals: Vitest 146/146; Playwright 33 passed, 19 skipped (device-specific).

### Regenerating preset fallback heights

Grounded presets re-measure the hips height at runtime; `FALLBACK_HIPS_Y` in
`src/data/presets/poses.ts` (per preset, per body) only matters without WebGL.
`poses.contacts.test.ts` measures every grounded preset on every body; if a
preset changes it fails and prints the measured table as JSON — paste it in.

## Phase 3.5 coverage (preset accuracy)

- **Pose lab** `src/test/rigLab.ts`: each bundled GLB's skeleton *and skinned
  mesh* in Node; measures palm surface/normal/finger direction, sole heights
  (heel, toe, inner, outer), knee height, distance to skin, lowest point.
- `poses.contacts.test.ts` (both bodies): fallback hips match the mesh;
  prayer palms flat together at the sternum; tree palms joined above the head
  and sole on the inner thigh; feet flat where the pose stands; knees on the
  floor (kneeling, kneel on one knee), lunge back knee low, easy seat sits on
  the floor; hands on thighs / knees / hips; running toe-off and knee drive.
- `poses.test.ts`: schema and anatomical limits checked on every body's merged
  values; overrides only name known bodies and merge over the base.
- e2e `phase3-5.spec.ts`: prayer applies each body's own values and the hands
  meet on both.
- **Visual audit:** `npm run audit:presets [outDir] [filter,filter] [baseUrl]`
  (dev server running) renders each preset on both bodies from front, side,
  ¾ and both-hand close-ups into `<outDir>/<preset>.png` plus `metrics.json`.
  Review every sheet after changing presets.

## Phase 1 coverage

**Unit / component (Vitest — 94 tests total)**
- `jointFrames.test.ts` — frame defs for all joints, selectability, display order, clamping, quaternion round-trip, L/R mirror relation; **anatomy on both real rigs**: raise/lower, swing forward, elbow flexion direction, hip flexion, knee flexion direction, abduction, spine bend, head turn, child bend preserved under parent motion, exact mirror symmetry.
- `rigBinding.test.ts` — world result independent of bone-local axis conventions; bone→joint lookup.
- `jointPicking.test.ts` — heaviest skin weight wins; walks up to a selectable joint; no skin data.
- `views.test.ts` — required views, unit directions, pole nudge, follows figure rotation.
- `stores.test.ts` — sparse poses, transform separate from pose, limits clamp / off / re-clamp, single-axis edits, non-finite input ignored, reset limb scope, selection opens inspector, view tokens, views/modes never alter pose.
- `App.test.tsx` — joint list → anatomical labels; slider and number field write the same state; limit-dependent ranges; reset joint/limb; posed markers; Esc deselect; whole-figure move/rotate leaves pose intact.

**E2E (`e2e/phase1.spec.ts`, real figure, `?e2e` projection hooks)**
- Desktop happy path: click the left upper arm on the mesh → "Left shoulder"; Edit mode gizmo drag changes the pose and the render; sliders lower the arm, bend elbow and torso; Left view moves the camera to +X with the pose unchanged; no console errors.
- All named views move the camera (top above, bottom below, back behind) and keep the pose.
- Reset joint / reset limb; limits clamp and can be disabled.
- Whole-figure move/rotate keeps joint rotations; "Front" follows the figure's rotation.
- Clicking empty space deselects.
- Touch: tap selects the knee; in Edit mode a one-finger drag on empty space leaves the camera untouched, in Camera mode it orbits; mobile sliders pose the figure.

## Phase 0 coverage

**Unit / component (Vitest, 47 tests)**
- `canonicalRig.test.ts`: unique IDs, expected joints, single rooted tree, side consistency, labels, mirroring.
- `bundledModels.test.ts`: reads the **real GLB files**: exist, < 2 MiB, CC0 metadata, every canonical joint mapped, **hierarchy matches the canonical rig**, material names present, no vertex colours.
- `rigBinding.test.ts`: mapping/report, rest-pose capture, offset application, idempotence, reset-to-rest, unmapped bones untouched.
- `framing.test.ts`: fits height and width at landscape/square/portrait, degenerate aspects.
- `stores.test.ts`: model switching, pose copy semantics, reset, errors, theme persistence, camera reset token.
- `bodyModels.test.ts`: URL resolution at `/` and `/akriti/`.
- `webgl.test.ts`: WebGL2/1/none/throwing detection.
- `App.test.tsx`: shell renders and stays usable with no WebGL; theme, inspector, model select, disabled test-pose button while loading.

**E2E (Playwright, 11 specs × 2 projects; mouse tests desktop-only, touch tests mobile-only)**
- Loads under `/akriti/` with no console/page errors; every request stays under the subpath.
- No requests to any other origin (no backend/runtime API).
- Rig inspector reports 65 bones / 53 mapped / none missing.
- (Phase 0's state-driven test-pose spec was replaced by the Phase 1 posing specs.)
- Model switching; theme toggle persists across reload.
- **Mouse:** orbit keeps distance/target; wheel zoom reduces distance; right-drag pans target; reset restores the framed view.
- **Touch (real CDP touch events):** one-finger orbit; two-finger pinch zoom.
- Portrait framing / bottom-sheet inspector on mobile.
- WebGL unavailable → fallback, shell still usable.
- Model 404 → readable error → switching model recovers.

## Manual happy path (Phase 2)

1. Open **Poses** → Basic → **Neutral standing**.
2. Tap the left upper arm, raise it, and bend the elbow.
3. Open the project menu, rename the project, and wait for **Saved**.
4. Refresh the browser. The same project reopens with the exact pose.
5. Try **Mirror**, **Reset pose**, undo and redo (buttons and Ctrl/⌘+Z).
6. Project menu → **Export**, then open a private window → **Import project…**. The composition matches.
7. Try Everyday → **Kneeling**: the knees rest on the floor.

## Manual happy path (Phase 1)

1. Tap/click the left upper arm → inspector shows "Left shoulder" with Raise / Swing / Twist.
2. Switch to **Edit** → drag the gizmo rings; the arm follows within limits.
3. Pick **Elbow** in the joint list → drag "Bend / straighten"; pick **Mid spine** → "Bend forward".
4. Views menu → **Left**, **Top**, **Front-right**: the pose stays identical.
5. Reset joint, Reset limb; toggle Anatomical limits and push a knee past 150°.
6. Whole figure → move and rotate; joint values unchanged.
7. On a phone: Edit mode one-finger drag only moves the gizmo; two fingers zoom/rotate.

## Manual happy path (Phase 0)

1. `npm run dev` → open http://localhost:5173/
2. Figure appears in clay material, framed, on a grid with a soft shadow.
3. Drag to orbit, right-drag to pan, scroll to zoom; reset camera button.
4. Toggle skeleton, grid, material, theme.
5. Open inspector → "Model & rig" → 65 bones / 53 mapped / none missing. (The Phase 0 rig-test pose was retired in Phase 1; posing is covered above.)
6. Switch to Feminine.
7. Repeat on a phone (or DevTools device mode): one-finger orbit, pinch zoom.
