PHASE: 11 (Roadmap 2) — Character kit
STATUS: COMPLETE, waiting for your approval at the gate. On the `gallery` branch.

IMPLEMENTED:
- **Extra heads** (approach in [ADR 0019](../decisions/0019-extra-heads-fits-and-facial-hair.md)):
  - A head is a limb, like an extra arm. It is the body's own head and neck,
    cut from the mesh with the eyes and brows. Each extra head grows its own
    neck, takes the figure's expression, and is posed and dressed on its own.
  - Body → Heads: add one on the left or right, or choose a layout of 1–10
    heads: a row, tiers, or around.
  - The row is Ravana's: ten equal crowned heads, four on his left and five
    on his right. Each stands a little behind the one inside it, a little
    lower and turned further out, so it hides the next one's neck. The
    layout came from look development against effigies, Pahari paintings
    and Ellora. Ellora's tiers are the Tiers layout.
  - *Dress like the first* copies the main head's and neck's items to every
    extra head: crown, earrings, facial hair, forehead mark and fangs.
  - Up to 12 extra heads and 24 extra arms; the Arms tab has 10 and 20 for
    Ravana.
  - Project format version 9.
- **Fits measured per body and per sculpt**, so new items need no tuning:
  - rings round the arm, wrist, ankle, waist and neck, and the ear lobes;
  - a face map: the profile's landmarks (brow, nose, lips, chin, jaw);
  - a torso map: the chest and back as radii round the spine.
  The stock bodies' fits are generated into data files; sculpted bodies are
  measured in the browser's worker.
- **Jewellery fitted to every body:**
  - keyura and kankana, on both arms as a pair, and on every extra arm in
    one step;
  - makara-kundala on the ear lobes; the kirita-mukuta (in Headwear);
  - layered haar, kantha, udarabandha, nupura, and Nataraja's snake bracelet
    (sarpa-valaya);
  - gold or silver per piece, set with rubies, pearls and emeralds;
  - items are merged into one mesh per material, which keeps the studio
    responsive.
- **Weapons:** Chandrahas, mudgara, parigha, tomara, and the shakti hung with
  eight bells. They join the pasha, ankusha, spear, talwar, gada and the
  rest.
- **Rama's kit:** the Kodanda, which can be drawn to the ear with an arrow
  on the string. A quiver, slung from the right shoulder and fitted to the
  wearer. The sacred thread (yajnopavita) over the left shoulder.
- **Archery hands** (from your review):
  - The arrow rests on the bow hand's index finger, beside the bow, with
    that hand's thumb low under it.
  - The drawing hand hooks the string in three fingers, its thumb tucked
    across the palm, and is anchored under the jaw.
  - Both archer poses were solved again.
- **Facial hair** (Body → Face):
  - Styles: moustache; twirled moustache (Ravana's); trimmed, goatee, full
    and long beards.
  - Length, curl and any colour.
  - Grown as strands from each body's measured lower face. The long beard
    hangs on the chest and drapes like hair.
- **Marks on the skin:**
  - Body → Face: a forehead mark (Tripundra, Urdhva pundra, Bindi), one at a
    time, and fangs over the lower lip.
  - Body → Skin: red sandal paste, ash on the chest, and battle scars (the
    tusks, the thunderbolt and the discus).
  - Drawn on the measured forehead, mouth and chest.
- **The dwarf build and Apasmara:**
  - Body → Type → Dwarf: short, thick limbs, a large head and a round belly.
    The leg and arm sliders now reach 0.7×.
  - Apasmara lies on his belly, propped on his forearms, with his head
    raised to look up. A new floor contact keeps the forearms down on any
    body. The pose is solved on the dwarf itself.
  - In both Nataraja pieces he lies under the right foot, his head on
    Nataraja's right, as the *Amsumadbhedagama* says. Nataraja and the ring
    stand on him.
  - Both pieces were republished. Files now hold up to five figures, so the
    four-figure group opens in the studio whole. The studio still adds up to
    three figures, and one on a phone.
- **Giants:** checked at 1.35× beside a man. Hair, beard, cloth and its
  pleats, jewellery and crown all keep their proportions, and the feet stay
  on the floor. Contacts between figures of different sizes hold.

TESTS:
- Unit: 751 pass (1 skipped), 63 files. New or extended this phase:
  - `limbRig.test.ts`: the head is cut with the whole neck, the eyes, brows
    and face shapes. Placed by default it sits exactly on the body's own
    head. The right is the mirror of the left. It takes the expression, the
    head size and the neck length.
  - `ringFits.test.ts`: on each body, every ring closes round its limb
    without hanging loose, and the ear lobes are level and low on the ear.
    `fits.generate.test.ts` keeps the stored fits current.
  - `jewellery.test.ts`:
    - each ring hangs from the bone it closes round;
    - a pair goes on both arms in one undo step, and extra arms and heads
      are dressed in one step;
    - silver can replace gold on a single piece;
    - Ravana's weapons and Rama's kit are built on both bodies;
    - the quiver hangs behind the right shoulder and the sacred thread
      crosses the left.
  - `facialHair.test.ts`:
    - every body has a measured lower face;
    - each style grows from the skin and stays outside it, on every body;
    - the long beard drapes and the other styles are fixed;
    - one style per head, and extra heads take it;
    - it is saved with the project.
  - `markings.test.ts`:
    - every body has a measured torso;
    - forehead marks lie on the forehead skin, and paste, ash and scars on
      the chest skin;
    - one forehead mark per head, and extra heads take it.
  - `canon.test.ts`: Apasmara faces down and lies under the foot with his
    head raised.
  - `actionPoses.generate.test.ts`: poses solved on a body type.
  - `sceneTemplates.test.ts`: Nataraja's sole on Apasmara's back (within 1
    mm); a 1.35× giant's blessing reaches a man's head.
  - `documents.test.ts`: files of five figures open and six are refused.
- End to end: full suite 115 passed, 0 failed (73 skipped: desktop-only and mobile-only tests on the other device). `e2e/phase11.spec.ts`, 6 tests:
  - ten heads, a crown on each, after a reload;
  - the ten-heads study;
  - facial hair;
  - marks;
  - Apasmara and the Dwarf type;
  - jewellery in silver, the drawn Kodanda, the quiver.
- Typecheck passes.

HAPPY PATH:
- Library → Scene → Presets → *Ten heads in a row (character study)*.
- Body → Heads: change the count, try Tiers and Around, then back to a row.
- Body → Face: Twirled moustache, Fangs, a Tripundra. Then *Dress like the
  first* in Heads: every head takes them.
- Items → Jewellery: Keyura on both arms, one in Silver. Arms → 20: every
  arm can be dressed in one step.
- Library → Scene → Presets → *Nataraja group*: Apasmara under the foot.
  Select him: Body → Type shows Dwarf.

WIN CONDITION: PASS. Ravana can be put together in the studio from
reusable parts: ten heads, twenty arms, jewellery, weapons, facial hair and
marks. Each part fits every body type and sculpt. With every part on,
a pose change takes about 18 ms on an M2 laptop. Apasmara lies under
Nataraja's foot in both pieces. Judging how it looks is yours, at the gate.

KNOWN LIMITATIONS:
- Facial hair and marks are rigid on the head and chest. They do not follow
  the face's expression shapes. A deep twist of the spine can lift a chest
  mark's ends a little.
- The arms have no surface map yet, so scars and paste stop at the chest.
- In the row of heads, the outermost head's neck shows from the side.
- Apasmara's snake comes with the serpents (Phase 16).
- A file may hold five figures, but the studio adds only three; a fourth or
  fifth comes only from a gallery piece.
- Ravana himself is put together in Phase 12, with his pose and the scene.

ARCHITECTURAL DECISIONS:
- ADR 0019: heads as limbs; measured fits for rings, lobes, face and torso;
  facial hair as strands over the face map; marks as rigid geometry over
  the fits, one per slot; poses solved on a body type; files of up to five
  figures.
- New `forearm-down` contact, in the floor group with `knee-down`.

FILES / MODULES CHANGED:
- New: `HeadsTab.tsx`; `ringFits`, `faceFits`, `torsoFits` (with generated
  data); `ringMeasure`, `faceMeasure`, `torsoMeasure`; `facialHair` (data and
  engine); `jewelleryBuilders`, `markingBuilders`; ADR 0019; this report.
- Changed: `limbRig`, `canonicalRig`, `figureParts`, `FigureModel`,
  `bodyProbe`, `contacts`, `bodyCollision`; `catalogue`, `assetKit`,
  `proceduralAssets`, `headwearBuilders`, `weaponBuilders`; `limbActions`,
  `attachmentActions`, `handActions`, `poseActions`; `bodyTypes`,
  `shapeParams`, `actionPoses`, `handShapes`, `sceneTemplates`, `pieces`;
  schemas and migrations (version 9); the Body, Arms, Items and Scene tabs;
  `scripts/render-body-thumbs.mjs`; thumbnails and the two Nataraja pieces.
- Docs: PHASES2, ARCHITECTURE, DATA_MODEL, TESTING, the Nataraja board,
  ADR 0019.

NEXT PHASE:
- Phase 12, the first piece: Rama and Ravana, put together from this kit
  and published to the gallery.

RESUME INSTRUCTIONS:
- `git checkout gallery`, `npm ci`, `npx vitest run`, `npx playwright test`
  (`--workers=2` on a busy machine).
- `npx vite --port 5173`, then open *Ten heads in a row (character study)*.
