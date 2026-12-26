PHASE: 12 (Roadmap 2) — First piece: Rama and Ravana
STATUS: COMPLETE. Approved on 27 Dec 2026 after two reviews. On the `gallery` branch.

IMPLEMENTED:
- **The piece**, published at `/gallery/rama-ravana/`, first in the gallery.
  It follows Valmiki, Yuddha Kanda 108: Rama aims the Brahma weapon at
  Ravana's heart (108.17–18). The story, the note and the sources name the
  tellings not followed (Tulsidas's arrow at the navel).
  - **Rama:** the Kodanda drawn to the ear, Shyama skin with pink lids,
    lips, palms and soles, jata, a full beard, an orange dhoti and an
    uttariya of the same orange, the quiver and the sacred thread.
  - **Lakshmana** at his side: a bow in his left hand, an arrow in his
    right, his head turned to watch Ravana. He has a full beard and natural
    skin (Honey).
  - **Ravana:** 1.35 × a man, facing Rama with two hands on his hips and
    eighteen arms fanned out with weapons. He has ten crowned heads in a
    row, a twirled moustache, fangs, battle scars, and a dhoti of red silk
    with gold flowers and a darker red sash (after approval, below).
  - Rama and Ravana stand about 8.5 m apart, on the bare studio floor
    (chariots come in Phase 15).
  - The model is 7.1 MB, with a cover, card, share image and view. It opens
    in the studio with all three figures.
- **After approval** (your third review):
  - The danda went through Ravana's right thigh: held near its middle and
    pointed out like the other weapons, its lower half crossed the body. It
    is now held at right angles to the arm, along his side. A new check
    keeps every weapon of the fan 2 cm clear of the trunk, head and legs.
  - His fists stopped short of the waist. Each palm is now anchored to the
    flank, just above the hip bone, so the curled fingers rest on it.
  - Ravana in red, as Trijata sees him in her dream of his end
    (*raktavāsāḥ*, Sundara Kanda 27.22). The yellow dress stays in the
    dress study. Scenes can now colour each garment, its flowers included.
  - Both brothers wear uttariyas in their dhoti's orange.
  - Shared necks for Brahma, Kartikeya and Vishnu's many faces are on the
    roadmap (Phase 17). Ravana's heads keep a neck each.
- **After approval** (your fourth review):
  - Ravana's weapons went into one another: five pairs touched or crossed
    in the scene. The broad shield sat mid-fan, the axe's blade met the club
    below it, and the noose's hanging rope fell onto the parigha. The fan is
    re-ordered: the shield in the top left hand, the axe low on the right,
    the noose in the lowest right hand so its rope hangs free, and the danda
    still along the left side. A new check keeps every pair of weapons at
    least 1 cm apart. In the scene the nearest two are 2 cm apart.
  - The shield was see-through from behind: its leather was drawn on one
    side only. Leather, ivory and copper are now drawn on both sides, which
    also closes the quiver's and the kalasha's mouths and the conch's
    opening. Rama and Ravana and Durga are republished.
- **Poses**, written as targets and solved: `deity.rama-akarna`,
  `deity.lakshmana-ready`, `deity.ravana-defiant` (solved on the muscular
  build). Ravana's eighteen arms are solved as a fan and stored as data
  (`ravanaArms.data.ts`).
- **The draw, after the Dhanurveda** (your second review). The Agni
  Purana's archery chapters (249–250) set the form: the head erect and
  still, drawn full to the ear, the arrow under the eye.
  - The nock is held 11 cm straight out from the skin over the ear (a new
    `along` anchor). The string, arrow and drawing hand stand about 6 cm
    clear of the face and chest; the drawing hand is 3 cm off the ear.
  - A new `aim` step bends the chest until the arrow rises at the angle the
    heart needs. Rama's turn sets its direction.
- **Facial hair** (both reviews):
  - The face map no longer reads the inside of the mouth as skin.
  - The moustache starts at the nose's underside, found column by column,
    and always reaches past the lip line, covering the whole upper lip.
  - Beard hair follows the skin of the jaw and throat (`followSkin`), so the
    chin no longer shows through when the head turns.
  - Both brothers wear the full beard. Valmiki describes none, but barbers
    attend Rama once the exile ends (6.128.13).
  - Facial hair has a third of the shine of head hair.
- **The Chandrahas as a scimitar** (your second review). Ravana's right
  hands hold their blades turned half round the handle (`spunInHand`). The
  edge faces the knuckles, outward, and the curved blade's tip sweeps back
  toward the heads.

TESTS:
- Unit: 761 pass (2 skipped), 64 files. New or extended this phase:
  - `sceneTemplates.test.ts`: the drawn arrow's line passes within 5 cm of
    Ravana's heart, 7.4 m away.
  - `actionPoses.generate.test.ts`: the `along` anchor and the `aim` step;
    the three poses checked on their bodies.
  - `ravanaArms.generate.test.ts`: every wrist within 4 cm of its target,
    every weapon within 15° of its direction and, for blades, its face.
  - `itemStudio.test.ts`: an item turned in the hand keeps its handle and
    reverses its edge and flat.
  - `facialHair.test.ts`: every style grows from the skin and stays outside
    it, on every body.
  - `pieces.test.ts`: every published model is under 8 MB.
- End to end: full suite 115 passed, 0 failed (73 skipped: desktop-only and
  mobile-only tests on the other device). `e2e/phase8.spec.ts` lists the
  new piece in the gallery.
- Typecheck passes.

HAPPY PATH:
- Open the gallery: *Rama and Ravana* is first. Open it, switch to 3D, walk
  round. Rama draws to the ear with the string clear of his face.
- *Open in studio*: all three figures, editable.

WIN CONDITION: PASS. Published at `/gallery/rama-ravana/`, compared with
the references twice in review, and it reads on a phone.

KNOWN LIMITATIONS:
- Rama fights on foot; in Valmiki he fights from Indra's chariot. Chariots
  come in Phase 15.
- Wide stances show the dhoti wrapped round each leg; the cloth spanning the
  legs as one comes with the full drape (Phase 13).
- A right hand still takes the left hand's grip mirrored for items in the
  studio. Only Ravana's fan turns its blades; other scenes are unchanged.

ARCHITECTURAL DECISIONS:
- ADR 0019 extended: fixed facial hair follows the jaw and throat skin, and
  the moustache's top follows the nose's underside.
- Pose specs gain the `along` anchor and the `aim` step. Scene figures gain
  `wornHair` (hair settings per worn item), and scene arms gain `spin`.
- The gallery model is packed with meshopt's filters for normals and
  rotations, decoded by three's MeshoptDecoder.

FILES / MODULES CHANGED:
- New: `followSkin.ts`, `ravanaArms.ts` (with generated data), the piece's
  files in `public/gallery/rama-ravana/`, the Rama and Ravana reference
  boards, this report.
- Changed: `actionPoses` (and its generator), `sceneTemplates`,
  `sceneDocument`, `facialHair` (data and engine), `faceMeasure`,
  `strandHair`, `catalogue`, `poseAuthoring`, `pieces`,
  `scripts/publish-gallery.mjs`.
- Docs: PHASES2, TESTING, ADR 0019, the Rama board, README.

NEXT PHASE:
- Phase 13, Clothing engine II: full drape.

RESUME INSTRUCTIONS:
- `git checkout gallery`, `npm ci`, `npx vitest run`, `npx playwright test`
  (`--workers=2` on a busy machine).
- `npx vite --port 5173`, then open the gallery and *Rama and Ravana*.
