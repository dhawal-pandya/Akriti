PHASE: 13.5 (Roadmap 2) — Character classes: rakshasas, vanaras (monkey-faced or masked), devas
STATUS: COMPLETE. Approved with Phase 13 on 27 Dec, after the follow-ups below. On the `gallery` branch.

IMPLEMENTED:
- **Characters as data,** picked in **Body → Type → Characters**. There are
  27 of them in five classes, each with a line of description and, where
  Valmiki describes the character, the source:
  - **Rakshasas:**
    - Ravana: ten heads, twenty arms with weapons, red silk;
    - Ravana in yellow silk: two arms;
    - Kumbhakarna: twice a man's height;
    - Indrajit;
    - Shurpanakha: pot-bellied and copper-haired, Aranya Kanda 17;
    - a rakshasi guard;
    - rakshasas very tall, short and pot-bellied, and misshapen (Sundara
      Kanda 4).
  - **Vanaras with monkeys' faces:**
    - Hanuman: a twilight-red face and tawny eyes, Sundara Kanda 1;
    - Sugriva, with or without the flowering garland;
    - Vali: Indra's gold necklace. He and Sugriva share one golden fur,
      as Valmiki makes them alike;
    - Angada; a brown and a grey vanara.
  - **Vanaras as men** (the experiment):
    - Hanuman in a twilight-red mask; Sugriva and Vali in gold masks; a
      vanara;
    - all with jewelled tails and a short undyed dhoti.
    - **Hanuman as a mendicant:** a man's face, the vanara's build, a tuft
      of hair, the sacred thread, a veshti and an ochre uttariya
      (Kishkindha Kanda 3).
  - **Devas** on the daśatāla canon, 1.12–1.15 times a man's size: Indra,
    a deva, a devi.
  - **People of the Ramayana:** Rama, Rama in bark cloth, Lakshmana, Sita,
    Vasishtha.
- **Picking a character** dresses the selected figure in one undo step:
  - the pose, place, turn and held items stay;
  - extra arms stay too, and wear the character's armlets;
  - Ravana brings his eighteen weapon arms, and takes them away when
    another character is picked;
  - contacts (palms together, feet on the floor) are carried to the new
    body.
- **Scenes name characters** (`character: 'hanuman'`) and override what
  they like. The look is built by the same code for scenes and for the
  picker.
- **An ape's head, generated in code** (your call), worn in place of the
  body's:
  - a heavy brow, deep-set eyes round the body's eyeballs, a flat nose with
    open nostrils, a long upper lip, a wide mouth, no chin, round ears;
  - built on the body's skull, so crowns, earrings and garlands still fit;
  - a collar closes it on the neck, measured as level rings and the line
    where the body's head is hidden;
  - it is skinned to the neck and head bones: the collar bends with the
    neck when the head turns, and the crown turns with the head;
  - no model is downloaded.
- **Fur on the ape head** (your request: "so they don't look alien"):
  - about 12,000 strands over the skull, round the face as a ruff and down
    the jaw and neck, kept off the bare face and the ears;
  - its colour is in the item's settings.
- Built earlier in the phase:
  - **face feature sliders** (muzzle, brow ridge, jaw, nose, cheeks);
  - **a face colour** for the bare face;
  - **the Mighty build**;
  - **the vanara ruff** for human faces;
  - **the tail**, from the base of the spine, ending in a teardrop tuft,
    plain or jewelled;
  - **the monkey mask**, built over each face;
  - **long arms** (*ājānubāhu*) for the vanaras.
- **No Hanuman holds a mace,** checked by a test across every scene, preset
  and character. The mace's catalogue entry no longer calls it Hanuman's.
- **Six studies** in Library → Scene → Presets, with sources and
  thumbnails:
  - *Vanaras*: Vali, Hanuman, Sugriva;
  - *Vanaras as men*: two masked, and the mendicant;
  - *Rakshasas of many forms*;
  - *Ravana's family*: Shurpanakha, Ravana, Kumbhakarna;
  - *Shurpanakha's three forms* (after your review);
  - *Devas*: Indra and a devi beside a man.
- **After your review (27 Dec)**, before the approval:
  - **The monkey mask, rebuilt** ("it does not look ape-like, and does not
    cover the chin"):
    - its shape is now the ape head's face, traced over the man's face, from
      above the brows to under the chin;
    - it is painted in strokes like fur, darker at the nostrils, the mouth
      and round the eyes;
    - the man's brows are hidden under it.
  - **Shurpanakha in three forms**, in a study of her own:
    - *the lovely form* she takes to come to Rama in the later tellings
      (Tulsidas: *rucira rūpa*; Kamban);
    - the rakshasi as Valmiki describes her;
    - *with her nose and ears cut off* (Valmiki, Aranya Kanda 18–19).
    - The cut is two new face sliders, *Nose cut off* and *Ears cut off*.
      They press the nose back to a stump and the ears flat against the
      head.
    - A new mark, *Nose and ears cut (wounds)*, lays raw wounds on them and
      runs blood down the lips, chin and neck.
  - **The vanaras' clothes:**
    - the masked vanaras' dhoti is now really undyed: off-white cotton, a
      plain woven border;
    - the monkey-faced vanaras wear a new garment, the Kalari **kacha**: a
      loincloth wound tight round the waist and between the legs, the thighs
      bare, the end tucked in at the front.
  - **Vali and Sugriva are one look** in everything (fur, face, mask, build,
    size, clothes). Only Sugriva's garland tells them apart (Kishkindha Kanda
    12). The picker shows the one you picked, though their looks match.
  - **Hanuman stands taller** than both (1.08×), in every form.
- **Planned from your review:**
  - **Phase 13.7** now begins with a softer default woman (today's is too
    muscular);
  - a new **Phase 13.8** does the saree properly: a blouse or breast band,
    the drape as one cloth, regional drapes and woven patterns, from
    references.

MEASURED:
- The ape head takes about 1.7 s per body on a laptop (meshing 1.15 s, fur
  0.5 s), on the main thread. The mask, traced on it, takes about 0.9 s per
  body. Both are built once per body and kept. All the monkey-faced vanaras share one build,
  so a scene of vanaras builds it once.
- Picking a character, including the body switch and re-fit, settles in
  about 7–8 s in the headless browser (software WebGL). It is faster on a
  real GPU.

TESTS:
- Unit: 933 pass (33 skipped), 72 files. Typecheck and the production build pass. New this phase:
  - `characters.test.ts`: 14 tests. They check that every character
    builds, then cover:
    - the classes;
    - the shared vanara build;
    - Vali and Sugriva alike;
    - the masks and the mendicant;
    - the devas' canon;
    - Ravana's heads and arms;
    - no mace for Hanuman;
    - scenes naming characters;
    - applying a character keeps the pose, replaces rather than piles up,
      handles Ravana's arms, and is one undo step.
  - `apeHead.test.ts`: the mesh is closed and carries its attributes; the
    fur keeps off the face; the neck measure is checked on a known shape;
    the skinning keeps the collar on the neck as the head turns.
  - `sdfMesh.test.ts`: meshing shapes given as distances.
  - `tail.test.ts`: its mount at the base of the spine, the teardrop
    profile, the arc, the chain pinned at its root, the jewelled tail's
    gold.
  - `bodyRegions.test.ts`: the face colour on the bare face only, on both
    bodies.
  - After your review:
    - `faceItems.test.ts` (new). On both bodies, the mask is clear of the
      skin, reaches under the chin, is open at the eyes, and has its muzzle
      2 cm or more in front of the lips. The wounds lie on the cut nose and
      the ears, face outwards, and come with their blood;
    - `faceCuts.test.ts` (new): on both bodies, the nose goes back more than
      1.5 cm and the ears come in, and the rest of the face does not move;
    - `characters.test.ts`, now 18 tests: Vali and Sugriva are one look (in
      masks too) but for the garland; Hanuman is taller in every form; the
      vanaras' clothes; Shurpanakha's three forms and their study; both
      characters that share a look are found;
    - `bodyShape.test.ts` runs both new sliders on both bodies.
- End to end: `e2e/phase135.spec.ts` (new):
  - Hanuman, Ravana and Sita are picked from the picker, with undo;
  - picking Vali shows Vali as picked, not his double Sugriva;
  - the vanara, rakshasa, Shurpanakha and deva studies open.
  Full suite: 120 passed and 1 failed (79 skipped: desktop-only and
  mobile-only tests on the other device). The failure was the Phase 0 camera
  pan check, timing out with two workers on a busy machine. It passes alone,
  3 times out of 3. After the follow-ups: 120 passed and 1 failed, the Phase
  10 dhoti fan when seated (its cloth settling under load). It passes alone,
  3 times out of 3.

HAPPY PATH:
- Body → Type → Characters → Vanaras → Hanuman. The figure takes the ape's
  head with fur, the tail, the Mighty build and long arms, and keeps its
  pose. Undo goes back.
- Rakshasas → Ravana: ten heads, twenty arms with weapons, red silk. Then
  Sita: the feminine body, and Ravana's arms are gone.
- Library → Scene → Presets → *Vanaras*, *Vanaras as men*, *Rakshasas of
  many forms*, *Ravana's family*, *Shurpanakha's three forms*, *Devas*.
- Body → Face → Features → *Nose cut off* and *Ears cut off*, then Items →
  Markings → *Nose and ears cut (wounds)*.
- Turn Hanuman's head (Body → joints, or a pose): the collar stays on the
  neck and the fur follows.

WIN CONDITION: PASS. The classes are built and reusable:
- rakshasas of many forms;
- vanaras with monkeys' faces and as masked men;
- Hanuman as a mendicant;
- devas on a larger canon.
Each is applied in one step, keeps the pose and stays editable part by
part. No Hanuman holds a mace.

KNOWN LIMITATIONS:
- **The ape head builds on the main thread,** about 1.7 s per body, and the
  mask about 0.9 s; each
  new sculpted build costs another. A *Mighty* figure builds it twice:
  once on the stored fits, then again when the measured fits arrive.
  Moving both to a worker is planned (Phase 13.7, row 11).
- **The head's rough edges** (Phase 13.7, row 11): the muzzle is a little puffy, there is a
  crease below the cheekbone, and a faint seam shows where the collar
  enters the body in raised-arm poses (mostly under the fur).
- **The fur:**
  - seen from above, it stands up a little on the crown;
  - the skin under it keeps the body's colour, so light gaps show through
    dark fur;
  - the tail has no fur yet: it is a tube with a tuft shape (row 7).
- **The ears cut off** are pressed flat, so seen from the side the ear's
  outline still shows faintly under the wound.
- **The wounds are a mark of their own:** the sliders take the nose and ears
  away, and the mark adds the wounds. Each can be used without the other.
- **The kacha** is a single wrapped cloth; the separate turns of the strip
  show only as slanting folds.
- **The muzzle slider** stays for human faces with a stronger jaw. Whether
  to keep it is decided with Phase 13.7's face sliders.
- **The misshapen rakshasa** is as misshapen as the sliders allow: a large
  head, short neck and legs, long arms, a heavy brow and jaw. Stronger
  deformity needs the face types and builds of 13.7.
- **The default woman is too muscular** (your note). Fixing her is the
  first row of 13.7.
- **The saree** (your review) is redone in Phase 13.8.

ARCHITECTURAL DECISIONS:
- ADR 0021:
  - the ape's head is generated in code as a distance field and meshed;
  - the body's head is hidden by weights and a shader discard;
  - the collar is measured from neck rings;
  - the head is skinned to the neck and head bones, with fur grown over
    it;
  - characters are data;
  - applying a character keeps the pose and is one undo step;
  - scenes and the picker share one look builder.

FILES / MODULES CHANGED (whole phase):
- Data:
  - `data/characters/characters.ts` (new);
  - `sceneTemplates.ts` (`character`, the studies);
  - `catalogue.ts` (the ape head, mask and tails; the mace's text);
  - `bodyTypes.ts` (Mighty); `shapeParams.ts` (face sliders);
  - `bodyColours.ts` (face colour); `facialHair.ts` (the ruff);
  - `skullFits` and `faceFits` (neck rings, eyes).
- Engine:
  - `geometry/sdfMesh.ts` (new);
  - `attachments/apeHead.ts` and `apeHeadSkin.ts` (new);
  - `maskBuilders.ts`, `followSkin.ts`, `assetKit.ts`,
    `proceduralAssets.ts`;
  - `drape/softParts.ts` (tails);
  - `fitting/skullMeasure.ts`, `faceMeasure.ts`, `fitInput.ts`,
    `fitBody.ts` (the neck and eyes);
  - `rigging/bodyRegions.ts` (face and hide weights), `bodyShape.ts`,
    `faceFeatures.ts`, `faceExpressions.ts`;
  - `materials/bodyColourShading.ts` and `figureMaterials.ts` (face colour,
    hidden head);
  - `scene/FigureModel.tsx` (skinning the head), `TestHooks.tsx`.
- Features:
  - `figures/characterActions.ts` (new);
  - `scenes/sceneDocument.ts` (`lookDocument`, `armsDocument`,
    `withCharacter`).
- UI:
  - `panels/CharacterPicker.tsx` (new), `BodyTab.tsx`;
  - `SoftItemControls.tsx` (fur, tail and mask colours);
  - `AttachmentInspector.tsx`.
- Persistence: `schemas.ts` (the face colour). Export: `modelExport.ts`.
- Tests:
  - new: `characters.test.ts`, `apeHead.test.ts`, `sdfMesh.test.ts`,
    `tail.test.ts`, `e2e/phase135.spec.ts`;
  - extended: `bodyRegions.test.ts`, `bodyShape.test.ts`,
    `facialHair.test.ts`, `bodyColourShading.test.ts`,
    `fits.generate.test.ts`, `itemStudio.test.ts`.
- After your review:
  - `maskBuilders.ts` (traced on the ape head), `markingBuilders.ts` (the
    wounds), `assetKit.ts` (painted fur colours, wound and blood);
  - `faceFeatures.ts` (the cuts), `shapeParams.ts`, `types/bodyShape.ts`;
  - `garments.ts` (the kacha);
  - `characters.ts`, `characterActions.ts` (every matching character),
    `CharacterPicker.tsx` (the one you picked), `figureParts.ts`,
    `FigureModel.tsx` (brows hidden under a mask);
  - `sceneTemplates.ts` (the Shurpanakha study).
- Thumbnails: the six studies, and the Mighty build.
- Docs: PHASES2 (13.5 rows; 13.7 and the new 13.8 planned), ARCHITECTURE,
  DATA_MODEL, ASSET_PIPELINE, TESTING, ADR 0021, this report, and a note
  on the saree in the Phase 13 report.

NEXT PHASE:
- Now that 13 and 13.5 are approved:
  - **Phase 13.7**, faces and builds: first a softer default woman, then
    face types for women (cute, motherly, sultry) and men, and softer
    builds;
  - **Phase 13.8**, the saree properly.

RESUME INSTRUCTIONS:
- `git checkout gallery`, `npm ci`, `npx vitest run`, `npx playwright test`
  (`--workers=2` on a busy machine).
- `npx vite --port 5173`, then Body → Type → Characters, or Library → Scene
  → Presets → the character studies.
- Regenerate the stored fits after changing the neck or face measures:
  `AKRITI_WRITE_FITS=1 npx vitest run src/data/assets/fits.generate.test.ts`.
