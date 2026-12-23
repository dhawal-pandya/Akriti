PHASE: 9.5 (Roadmap 2) — Canon pass: the gallery pieces checked against their texts
STATUS: COMPLETE — gate approved on 23 Dec 2026, with Apasmara planned for
Phase 11. On the `gallery` branch.

IMPLEMENTED:
- **Face and body colours** (Body → Face → Colours): eye colour, lips,
  eyelids, palms and fingertips, soles. Each part is *As is*, a swatch
  (Kumkum red, Alta, Henna, Kajal…) or any colour.
  - The part weights come per vertex from the face's landmarks and the hand
    and foot bones, extra arms included.
  - The irises are recoloured inside the painted iris.
  - Shyama brings pink lids, lips, palms and fingertips, and soles (Valmiki's
    *tritāmra*) in one undo step.
  - Saved per figure; scenes can set them; clay model exports carry them as
    vertex colours.
- **Nataraja**, measured from the Cleveland bronze (1930.331: front, side
  and back photographs) in torso lengths, and solved on both bodies:
  - *Abhaya* held well forward, the palm to the front, the fingers up, the
    middle fingertip at the throat line (the *Amsumadbhedagama*).
  - *Gaja hasta* almost straight, swung across in front of the body, the
    hand hanging towards the raised foot.
  - The hips pushed out and turned about 35°, the torso leaning back about
    12°, the head tilted right about 15°, the *Serene* face at 50%.
  - The raised foot level with the standing knee (higher would be
    *Bhujanga-lalita*).
  - The back arms spread wide, the damaru and the flame upright.
  - The head and the standing foot on the ring's centre line.
  - The solo piece cast in bronze.
- **Shivakami** gets her own pose, *Shivakami (Uma) standing*, in place of
  Krishna's *Tribhanga*: three bends, the right leg planted, the right hand
  in *Katakamukha* before the breast, the left hanging loose (the
  *Sritatva-nidhi*; the Met's Standing Parvati, 57.51.3). She stands on
  Nataraja's left.
- **Durga** checked against the *Devi Mahatmya* (Pargiter, canto 82) and the
  *Shilparatna* (Gopinatha Rao, vol. 1, pp. 345–347). Every item is one of
  the gods' gifts; the trident in Mahisha's chest; Mahisha with sword and
  shield. The composition is unchanged.
- **Action poses** can aim the fingers (`fingers`) as well as the palm, and
  name a hasta for an empty hand (`hastas`).
- **Reference boards:** [Nataraja and Shivakami](../references/nataraja.md)
  and [Durga](../references/durga.md), with the passages quoted, the images
  measured, and a checklist per piece.
- **All three pieces republished** (images and walk-round models), with
  their sources on their pages.

TESTS:
- Unit: 678 pass (1 skipped), 57 files. New this phase:
  - `src/data/gallery/canon.test.ts` (13): each rule from the boards checked
    on both bodies, naming its text or bronze (the hands' hastas and
    directions, the raised foot, Shivakami's stance, Durga's items, the
    bronze finish).
  - The pose generator checks the `fingers` targets and the hastas.
  - Colours: `bodyRegions.test.ts`, the colour actions, saving.
- End to end: `e2e/phase95.spec.ts`, 2 tests (desktop): face and body
  colours with an extra arm, saved, undone and reset; Shyama's colours in one
  undo step. Full suite: 104 passed, 2 failed. The failures were the
  gallery test counting Durga's sources, which went from four to five; the
  count was updated and the gallery files then passed (13).
- Typecheck passes.

HAPPY PATH:
- Gallery → Nataraja: the bronze, centred in its ring; *View in 3D* walks
  round it. Gallery → Nataraja with Shivakami: her kataka hand raised.
  *Open in studio* gives an editable copy.
- Body → Face → Colours: Alta on the palms and soles, Kajal on the lids;
  Body → Skin → Shyama brings its pink lids, lips and palms.

WIN CONDITION: PASS
- Each piece compared side by side with its board; the corrections asked
  for in review (the hands further forward, the hips turned, the head
  tilted, the bronze, the centring) made; approved.
- Settled at the gate (defaults where you did not choose; each can be
  changed later):
  - Apasmara: planned for Phase 11 (a dwarf's build and his pose), his
    snake with the serpents (Phase 16).
  - Durga keeps eight arms, as at Mamallapuram, and the stock skin.
    The buffalo-headed Mahisha comes with the animal heads (Phase 16), the
    lion with Phase 14.
  - The group piece stays in natural skin: the devotee is a person, not
    part of the bronze group.
  - Nataraja's snake bracelet comes with the jewellery sets (Phase 11).

KNOWN LIMITATIONS:
- Apasmara, the snake bracelet, Durga's lion and a buffalo-headed Mahisha
  are not modelled yet (planned, above).
- The poses are solved per body; a strongly sculpted body may need the
  hands nudged.
- Palms and fingertips are one part, so they take one colour.

ARCHITECTURAL DECISIONS:
- The canon checks live beside the gallery data (`canon.test.ts`), so a
  change to a shared pose or scene that breaks a piece's iconography fails
  a test naming the source.
- A pose can carry a hand shape by name (`hastas`), so an empty hand
  in a pose and the Hands library share one definition.

FILES / MODULES CHANGED:
- New: `src/data/gallery/canon.test.ts`, `docs/references/nataraja.md`
  (rewritten), `docs/references/durga.md`, `e2e/phase95.spec.ts`; the
  colour engine (`bodyRegions.ts`, `bodyColourShading.ts`,
  `BodyColoursSection`).
- Changed: `actionPoses.ts` and its data, `poseAuthoring.ts`,
  `actionPoses.generate.test.ts`, `hastas.ts`, `sceneTemplates.ts`,
  `pieces.ts`, `e2e/phase8.spec.ts`; the figure stores, schemas, materials
  and model export (colours); `public/gallery/*`.
- Docs: PHASES2, DATA_MODEL, TESTING, ARCHITECTURE, MOBILE_UX.

NEXT PHASE:
- Phase 10, Clothing engine I. It opens with a spike: one fitted and one
  hanging garment on Rama, for a go or no-go before the full engine.

RESUME INSTRUCTIONS:
- `git checkout gallery`, `npm ci`, `npx vitest run`, `npx playwright test`.
- `npx vite` and open `/gallery/` to see the pieces.
