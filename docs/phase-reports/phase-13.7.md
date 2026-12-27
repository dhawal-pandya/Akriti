PHASE: 13.7 (Roadmap 2) — Faces and builds: more kinds of women and men
STATUS: COMPLETE. Approved on 28 Dec; its follow-up (fur down the back and arms) done the same day. On the `gallery` branch.

IMPLEMENTED:
- **A softer default woman** (your note: she was too muscular), and a new
  slider, Body → Shape → **Muscle definition** (softer ↔ sharper):
  - most of the drawn muscle was in the skin's normal map, so softening
    fades its detail over the torso, arms and legs, and smooths the
    sculpt's relief there, keeping the volume;
  - the face, hands and feet keep their detail;
  - the feminine body starts three-quarters soft, the masculine as sculpted;
    *Athletic*, *Superhero*, *Muscular* and *Mighty* bring the definition
    back;
  - the stored fits were measured again on the soft default.
- **A soft face** (your note: "most of the softness comes from the facial
  features"): *Soft face*, *Eyes open*, *Brow thickness* and *Lashes*.
- **A references board** ([references/faces.md](../references/faces.md)):
  the face as a measure, the Chitrasutra's five eyes, the sculptors' lotus
  and fish, the poets' moon face, the baby schema, how a face ages, and the
  artist's shorthand for each type.
- **Every face slider** (16 new, folded into sections in Body → Face):
  - eyes: size, shape (almond ↔ round), tilt, spacing; the eyeballs move
    with their eyes, so the lids never open onto an edge;
  - mouth and cheeks: lips, mouth width, cheekbones;
  - jaw and chin: chin length, chin forward, chin width;
  - face shape: face length, face width, forehead;
  - nose: length, bridge, tip (the old *Nose* is now *Nose width*);
  - **Age**, one slider from younger to older: young as the baby schema
    has it; old with jowls, the fold from nose to mouth, eye bags, hollow
    temples, longer ears.
  They were made stronger to your scale (100% the extreme, about 50% the
  usual).
- **Face types**, Body → Face → *Face type*, a grid with thumbnails:
  - women: Cute, Girlish, Motherly, Sultry, Regal, Elder;
  - men: Boyish, Rugged, Noble, Broad-faced, Soft and round, Lean ascetic,
    Elder sage;
  - a type sets only the face and every slider stays editable after it;
    the note under the grid then reads "Your own face";
  - **Vary** nudges the face a little, one undo step, repeatable by seed.
- **Builds:** *Soft* (the goddesses' form); for women *Petite*, *Curvy*,
  *Full-figured*; for men *Portly* and *Slight*; each listed on its own
  body. The hips kept modest (your note). **Body types keep the face**, and
  so does *Reset body*.
- **The characters' faces:**
  - Rama, the devas and Indra are Noble, and so are Lakshmana and Indrajit,
    varied so the brothers are alike but not twins;
  - Sita and the Devi are Regal; Vasishtha is the Elder sage;
  - Ravana is Rugged; Kumbhakarna is Broad-faced;
  - Shurpanakha has her own misshapen-eyed face, and her lovely form is
    Sultry;
  - in the saree study, Lakshmi is Motherly and Parvati is Cute.
  Scene figures can name a face type and a Vary seed too.
- **Preset scenes take any number of figures** (your decision, 27 Dec);
  adding figures by hand stays at three; files hold up to 24.
- **The vanaras' polish**, carried from Phase 13.5:
  - a softer muzzle, and a crease below each cheekbone;
  - the fur stands up off the crown and thins out down the collar, so it
    crosses into the body's neck gradually;
  - the skin under the fur takes the fur's colour, and the strands' roots
    are lighter, so from above and behind the head reads as fur, not as
    dark streaks of skin;
  - **fur along the tail**: 1,400 strands lying towards the tip, a brush
    over the tuft, following the tail as it lashes; the jewelled tail, an
    ornament, has none;
  - **the ape head and the mask are built in a worker**. The longest stall
    while a vanara loads fell from 931 ms to about 200 ms. The body's head
    shows for about a second until the ape head arrives.
- **Both gallery pieces published again** with the new faces and the ape
  head polish. *Rama and Ravana*'s figures now have their characters'
  faces (they were set up apart from the characters).
- **Follow-up after approval: fur down the back and arms** (`bodyFur.ts`).
  A new item, *Body fur*, with its colour in the item's settings, worn by
  Hanuman, Vali, Sugriva and the vanara army. It carries the collar on over
  the shoulders, down the back to the waist and down the arms to the wrists;
  the chest, belly, inner arms and hands stay bare.
  - **The shading trick:** the skin under the fur takes the fur's colour,
    as on the ape head, so 18,000 short strands read as a dense coat.
    Where the head's collar meets the body, both are fur-coloured, with no
    bare lip.
  - **The strands move with the body on the graphics card.** Each takes the
    skin weights where it is rooted and is drawn skinned to the body's own
    skeleton, so posing costs nothing extra. Low 7,000 strands, Medium
    18,000, High 28,000; Solid shows the coloured skin alone.
  - *Rama shoots Vali* was published again: both brothers furred, in 3D
    too.
  - Found on the way and fixed:
    - the GLB export dropped vertex colours, so the gallery's 3D bushes
      were grey (now green), and masks lost their painted strokes;
    - on the dev server the gallery's 3D view drew nothing (StrictMode
      cleared the model's cache);
    - the gallery's browser test still listed three pieces.

TESTS:
- Unit (Vitest): 1,171 passed, 33 skipped (1,163 at approval). New in this phase:
  - `softBody.test.ts`, `softFace.test.ts`, `faceShape.test.ts`: each
    slider on both bodies moves its own part, mirrored, the lids on the
    eyeballs; Age both ways;
  - `bodyShape.test.ts` (features): face types, body types keeping the
    face, Vary, the sections;
  - `characters.test.ts`: the characters' faces;
  - `apeHead.test.ts`, `bodyColourShading.test.ts`: the furred skin;
  - `tail.test.ts`: the tail's fur;
  - `itemBuild.test.ts`, `proceduralAssets.offThread.test.ts`: the worker
    builds give the same meshes, and an item is kept until its build
    arrives, with a fallback when the worker fails;
  - the follow-up: `bodyFur.test.ts` (where it grows, the flow, roots
    staying on the skin in a pose, regrowth, the skinning shader and its
    export), two more in `bodyColourShading.test.ts`, one in
    `modelExport.test.ts` (vertex colours kept).
- Browser (Playwright, desktop):
  - `e2e/phase137.spec.ts`: a face type, a slider, Vary and undo; Hanuman's
    head built in the worker, then worn, his tail and body furred;
  - `phase7`, `phase8`, `phase11`, `phase13`, `phase135` and `phase139`
    pass; `phase137` passes on the phone too.

HAPPY PATH:
- Body → Face → Face type → *Women* → *Cute*: the face changes in one step
  and the body stays. Move *Eye size*: the note reads "Your own face".
  *Vary* nudges the face; undo takes it back.
- Body → Type → *Curvy*: the build changes and the face stays.
- Library → Characters → Vanara → *Hanuman*: the figure appears with its
  own head, and about a second later the ape head arrives, with no freeze.
  Orbit to the top and the back: the fur reads as fur, down the back and
  the arms to the wrists. Its tail is furred and ends in a brush. Raise an
  arm: the fur goes with it.
- Open the gallery: Rama and Lakshmana have their Noble faces, Ravana his
  Rugged one.

WIN CONDITION:
- PASS: an artist can make cute, motherly, sultry, regal and elder women,
  and boyish, rugged, noble, broad, soft, lean and elder men, each a tap
  and then every slider; softer builds for both; crowds varied; the
  characters given their faces; the vanaras' polish done; tested and
  documented.

KNOWN LIMITATIONS:
- Face types are tuned on the stock bodies. On a heavily sculpted body (a
  giant, a dwarf) the same values can read a little differently.
- The face sliders' morphs are built on the main thread (about 0.2 s a
  body, once).
- A vanara's head appears about a second after its figure (the body's head
  shows meanwhile).
- The tail's fur is grown on the tube and does not collide with the body:
  the tube does.
- The crease below the cheekbone is faint on the black-faced vanaras.
- The body fur is grown in the body's rest pose and carried by its bones,
  so in a deep bend (an armpit, a shoulder raised high) it squeezes as the
  skin does; it never collides with garments, which are drawn over it.
- In a GLB the skin under the body fur keeps its own colour (the tint is
  done in the shader); the strands are baked.
- A furred vanara draws about 108,000 more triangles at Medium. No slowdown
  was measured on a laptop. On a phone with several figures, those not
  selected draw it at Low (42,000); it has not been timed on a real phone.
- The masked vanaras' own faces are covered, so face types change only
  what shows round the mask.

ARCHITECTURAL DECISIONS:
- [ADR 0023](../decisions/0023-face-types-and-long-builds.md): a face is a
  set of slider values, and a face type a preset of them; there are no face
  meshes. Long item builds are split into data and assembly steps, the data
  step in a worker, with the item kept until its build arrives.

FILES / MODULES CHANGED:
- Faces: `src/engine/rigging/faceFeatures.ts`, `faceExpressions.ts`,
  `bodyShape.ts`, `src/engine/geometry/smoothing.ts`,
  `src/data/bodies/shapeParams.ts`, `faceTypes.ts` (new), `bodyTypes.ts`,
  `src/types/bodyShape.ts`, `src/features/figures/shapeActions.ts`,
  `src/components/panels/BodyTab.tsx`.
- Skin: `src/engine/materials/bodyColourShading.ts`, `figureMaterials.ts`.
- Characters and scenes: `src/data/characters/characters.ts`,
  `src/data/scenes/sceneTemplates.ts`, `src/features/scenes/sceneDocument.ts`,
  `src/components/panels/ScenePresets.tsx`, `src/store/compositionStore.ts`,
  `src/persistence/schemas.ts`.
- Body fur (follow-up): `src/engine/attachments/bodyFur.ts` (new),
  `strandHair.ts` (skinning), `followSkin.ts`, `src/data/assets/catalogue.ts`,
  `src/components/panels/AttachmentInspector.tsx`, `src/export/modelExport.ts`
  (skinned strands, vertex colours), `src/gallery/PieceViewer.tsx`.
- Vanaras: `src/engine/attachments/apeHead.ts`, `apeHeadSkin.ts`,
  `maskBuilders.ts`, `strandHair.ts`, `itemBuild.ts` and `item.worker.ts`
  (new), `proceduralAssets.ts`, `src/engine/drape/softParts.ts`,
  `tailFur.ts` (new), `src/engine/scene/figureParts.ts`, `FigureModel.tsx`,
  `TestHooks.tsx`.
- Fits measured again: `src/data/assets/*.data.ts`.
- Scripts: `scripts/render-face-thumbs.mjs` (new), `render-body-thumbs.mjs`,
  `publish-gallery.mjs` (waits for the worker builds).
- Thumbnails: `public/thumbs/faces/` (new), `public/thumbs/bodies/`; the
  gallery pieces in `public/gallery/rama-ravana/` and `rama-vali/`.
- Tests: as listed above, and `e2e/phase137.spec.ts` (new), `phase135`,
  `phase10`, `phase8`, `e2e/global.d.ts`.
- Docs: PHASES2, DATA_MODEL, ARCHITECTURE, TESTING, the faces board, ADR
  0023, this report.

NEXT PHASE:
- Roadmap 1's post-roadmap review: the 16 usability items in
  `docs/PHASES.md`, before Phase 14 (the vahanas).

RESUME INSTRUCTIONS:
- `git checkout gallery`, `npm install`, `npm run dev`.
- Face types are data in `src/data/bodies/faceTypes.ts`; after changing
  one, render its thumbnail with `node scripts/render-face-thumbs.mjs
  http://127.0.0.1:5173/ <id>`.
- A long item builder joins the worker by being split into data and
  assembly steps and listed in `src/engine/attachments/itemBuild.ts`.
- After a change a gallery piece shows, publish it again with
  `node scripts/publish-gallery.mjs http://127.0.0.1:5173/ <id>`.
