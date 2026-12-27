PHASE: 13.8 (Roadmap 2) — The saree, properly
STATUS: COMPLETE for now. Approved on 27 Dec ("good enough for now; the sarees can always get better"). The unfinished rows move to Phase 18, the saree, further. On the `gallery` branch.

IMPLEMENTED:
- **A reference board** (`docs/SAREE.md`) covers:
  - the cloth (about 5.5 m by 1.1 m: the plain end, the body, the borders,
    the pallu);
  - the petticoat, the blouse and the older breast bands;
  - the nivi in steps (5–7 pleats of 10–13 cm, tucked just left of the
    navel, facing left; the pallu to the back of the knee);
  - the regional drapes and the weaves, with sources.
- **Wrapped garments.** A fitted garment can go round the body as a length
  of cloth does:
  - it is pushed out from the spine to the body's outline seen from above,
    then to its profile seen from the side;
  - so it spans the cleavage and the crease under the bust, instead of
    hugging each breast;
  - it fades out above the armpits, and the arms take no part in it.
- **Breast bands:**
  - the *kuchabandha*, knotted behind, worn under the saree (Sita, Lakshmi,
    Parvati, Durga, the lovely Shurpanakha);
  - the *stanapatta*, knotted in front with two ends and a loop, worn alone
    (Shurpanakha as a rakshasi, the rakshasi).
- **The blouse (choli), in three cuts:**
  - round neck, short sleeves, a deep U at the back;
  - sleeveless, with a sweetheart neck;
  - boat neck, with sleeves to the elbow.

  Fitted garments gained a `neckline` (depth front and back, width, shape:
  round, V, square, sweetheart) and `sleeves` (length down the upper arm).
- **The petticoat,** with its drawstring, worn on its own.
- **The pleats fan out:** seven, tucked just left of the navel, facing left,
  opening to 2.4 times their width at the feet. The skirt either side makes
  room for them.
- **The waist stays narrow** (your note). The saree, the lehenga and the
  petticoat are tied snug:
  - the skirt hangs 1.5 mm outside the waistband;
  - the pleats and the lehenga's gathers lie flat where tucked and open over
    the first 20 cm;
  - a skirt can `hugsHips`: it goes down over the hips before it flares.
- **The men's waist too:** the veshti, the draped dhoti and the bark cloth
  are snug, and the dhotis' rolled waistbands are thinner (7 mm, from
  11–12 mm).
- **The pallu as one cloth over the shoulder:**
  - **pleated from the front** (your idea): five knife pleats along the band
    from the waist, gathered in from 18 cm across at the waist to 8.5 cm at
    the shoulder pin;
  - its folds are pressed shallower and its borders narrower as it gathers,
    as folded-in cloth is;
  - the band's ends have no border or rolled hem, since the cloth goes on
    there;
  - the fall hangs from the band behind the shoulder and covers its end:
    the same five pleats, bunched at 11 cm, pinned flat, fanning out to
    42 cm;
  - it is settled by the cloth solve and blown by the wind.
- **Seven weaves, as data** (`weaves.ts`): Kanjeevaram, Banarasi, Paithani,
  Patola, Bandhani, Kasavu and Bengal tant.
  - Each sets the cloth's colours and silk, its body's figure, its border's
    figure and its woven end.
  - The woven end is drawn only on the pallu's fall, with both long edges
    bordered.
  - A garment's weave is saved with it, and a wearer's colours go over the
    weave's.
- **Softer silk:** less shine, more sheen.
- **Studies** (Library → Scene → Presets): *Seven saree weaves* (new), and
  *Nivi saree*, *Sarees*, *Lehenga*, *Devas* and *Shurpanakha's three forms*
  redressed.
- **The *Rama and Ravana* gallery piece is published again,** with the
  thinner dhoti waistbands.

MEASURED:
- Round the hips, where the skirt meets the waistband:
  - the saree's pleats stood 36 mm out of it; now 6–7 mm;
  - the lehenga's gathers stood 18–28 mm out; now 3–9 mm.
- The men's waist cloths stood 30 mm off the skin at the waist; now 4–5 mm.
- The breast band stands more than 1 cm forward of a hugging one at the
  cleavage.
- The Rama and Ravana model: 51.7 MB baked, 7.1 MB published.

TESTS:
- Unit: 988 pass (33 skipped), 77 files. Typecheck and the production build
  pass. New or changed this phase:
  - `wrapped.test.ts` (new, 4 tests): the band spans the cleavage, is convex
    across the front at every height, stays off the skin and has no spikes;
    the pallu over it neither;
  - `saree.test.ts` (new, 7 tests):
    - the blouse's neckline, sleeves and spanned cleavage;
    - the pallu goes just over the shoulder;
    - it is pleated along its length, narrower and pressed shallower at
      the shoulder, its borders narrowing with it;
    - no border across the band's end;
    - the fall fans out from the pin, pinned flat;
  - `weaves.test.ts` (new, 9 tests): the weaves' data, `wovenLook`, the
    woven end;
  - `skirts.test.ts`: the pleats fan out; a hip-hugging skirt's gathers
    start flat;
  - `garments.test.ts`: a garment's weave survives save and load.
- End to end: `e2e/phase13.spec.ts` gained the weaves study: each saree in
  its weave, the woven end on the fall only, kept over a reload. The saree
  study checks all five pieces.
  - Full suite: 122 passed, none failed (80 skipped: desktop-only and
    mobile-only tests on the other device).

HAPPY PATH:
- Library → Scene → Presets → *Seven saree weaves*. Seven women, each in
  one weave over the gold blouse. Turn the camera to the back: each pallu
  goes over the left shoulder as one cloth and falls in a fan of pleats.
- *Nivi saree*: the pleats fan out at the feet; the pallu is pleated across
  the chest and gathered to the shoulder.
- Body → Hair → wind: the pallu's fall and the skirts blow downwind.
- Save, reload: the weaves and colours come back.

WIN CONDITION: PASS (for now, by your approval). A saree looks like a
saree, standing and in ordinary poses:
- it is worn over a blouse or a breast band that bridges the breasts;
- the pleats fan out and the pallu falls in pleats from the shoulder;
- the waist keeps its line;
- it comes in seven weaves, as data.

The drape as one cloth and the regional drapes are not done. They move to
Phase 18.

KNOWN LIMITATIONS (moved to Phase 18, the saree, further):
- **The skirt and the pallu are two cloths.** There is no second wrap round
  the hips, so the pallu reads as a sash from the waist (row 5).
- **The pallu's other options:** open across the back, over the head
  (*ghunghat*), over the arm, tucked in (row 6).
- **The regional drapes:** seedha pallu, athpourey, nauvari, Kodava,
  madisar, mundum neriyathum (row 7).
- **More weaves and woven ends:** peacocks and lotuses for the Paithani and
  Kanjeevaram ends; Sambalpuri, Chanderi, Jamdani (row 8).
- **Fabrics:** cotton, chiffon, zari only in the woven gold; the fabric
  changing the drape (row 9).
- **The fit bench** across builds and poses (row 10).
- **The saree in the studio:** drape, weave, colours, blouse (row 11).
- **Studies:** the drapes study, and the gallery's goddesses redressed
  (row 12).
- **Speed** (row 13).
- **Smaller points:**
  - the elbow sleeve has faint creases where the arm's skin starts to blend;
  - the tiger skin keeps its looser waist (any change tips it under the left
    thigh when he sits cross-legged).

ARCHITECTURAL DECISIONS:
- [ADR 0022](../decisions/0022-the-saree.md): the saree built from wrapped
  pieces and hanging cloth that meet as one cloth; weaves as data over any
  garment's look; new abilities as spec fields (`wrapped`, `neckline`,
  `sleeves`, `band.back`, `band.widthTo`, `band.pleats`, `hugsHips`, a
  pleat fan hung `from` a place, `pressed`, `end`).

FILES / MODULES CHANGED:
- `src/engine/garments/fitted.ts`: wraps, necklines, sleeves, the band's
  narrowing, its pleats and its open ends; open rolls.
- `src/engine/garments/figureGarments.ts`: pleat fans hung from a place,
  pressed and fanned; hip-hugging gathers; the woven end's material.
- `src/engine/garments/textiles.ts`: the weaves' figures in the shader,
  `restyle`.
- `src/data/garments/garments.ts`, `src/data/garments/weaves.ts` (new).
- `src/data/scenes/sceneTemplates.ts`: the weaves study; the saree studies.
- `src/types/figure.ts`, `src/persistence/schemas.ts`: a garment's `weave`.
- Docs: `SAREE.md` (new), `ARCHITECTURE.md`, `DATA_MODEL.md`, `TESTING.md`,
  `PHASES2.md`, ADR 0022.

NEXT PHASE:
- **Phase 13.9, Rama shoots Vali,** the gallery's second piece (Kishkindha
  Kanda 12–16). Then back to Phase 13.7 (faces and builds), then Phase 14
  (the vahanas).

RESUME INSTRUCTIONS:
- `git checkout gallery`, `npm install`, `npx vite --port 5173`.
- Tests: `npx vitest run --exclude "src/zz-*" --maxWorkers=4`.
- The saree's pieces are `kuchabandha` or `choli`, `saree-nivi` and
  `saree-pallu` in `src/data/garments/garments.ts`. The weaves are in
  `weaves.ts`.
