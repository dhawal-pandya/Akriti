# Reference board: Nataraja and Shivakami

For the *Nataraja, Lord of the Dance* and *Nataraja with Shivakami* pieces
(Roadmap 2, Phase 9.5), and for anyone posing them in the studio
(Poses → Deity → *Nataraja-inspired dance*, *Shivakami (Uma) standing*).

## Sources

**Texts.** T. A. Gopinatha Rao, *Elements of Hindu Iconography*, vol. 2,
part 1 (Madras, 1916; public domain), read in the
[archive.org scan](https://archive.org/details/WvXl_elements-of-hindu-iconography-vol-2-part-1-t.-a.-gopinatha-rao).
He gives the Agamas' descriptions in English:

- pp. 224–227, the first mode of Shiva's dance after the
  *Amsumadbhedagama* and the *Uttara-Kamikagama*;
- p. 121, the Devi beside Shiva after the *Sritatva-nidhi*.

The quotations below are his words.

**Images.** Each pose is measured from one bronze, photographed from more
than one side. Links only: no image is copied into the repository.

| What | Where | Rights shown |
|------|-------|--------------|
| Nataraja, Shiva as the Lord of Dance, Chola, c. 11th century: front, side and back photographs; **Nataraja's pose is measured from these** | [Cleveland Museum of Art, 1930.331](https://www.clevelandart.org/art/1930.331) | CC0 (open access) |
| Standing Parvati, Chola, c. first quarter of the 10th century; **Shivakami's arms are measured from this** | [The Met, 57.51.3](https://www.metmuseum.org/art/collection/search/39325) | Public domain, per the Met's collection API |
| Shiva as Lord of Dance (Nataraja), Chola, c. 11th century | [The Met, 1987.80.1](https://www.metmuseum.org/art/collection/search/39328) | Public domain, per the Met's collection API |

## How it was measured

Lengths are in **torso lengths** (shoulders to hips; on the bronze about
the shoulder width). Shoulder widths are no use across our bodies: the
female body's shoulders are far narrower than the male's. Directions are in
the figure's own axes. Our arms and legs are shorter against the torso than
the bronze's (Chola proportions lengthen the limbs), so where a limb cannot
reach the bronze's point, its direction is kept.

The poses are solved from these targets on both bodies (`actionPoses.ts`,
`actionPoses.generate.test.ts`). Nataraja's back arms are solved in the app
to the same targets (`sceneTemplates.ts`, `NATARAJA_BACK_ARMS`). The checks
in `src/data/gallery/canon.test.ts` keep the corrections from regressing.

## Nataraja

The text (pp. 224–225): "The front left hand should be held in the
dandahasta or the gajahasta pose across the body, and the back left hand
should carry agni either in a vessel or upon the palm itself … The front
right hand should be held in the abhaya pose, the top of the middle finger
of which should be just touching the hikka-sutra. On the fore-arm of this
hand, there should be the sarpa-valaya … The back right hand should keep a
damaru. The right leg should be slightly bent and placed upon the back of
the Apasmarapurusha … The left leg should be lifted up, somewhat turned
towards the right leg and kept across it." The crescent moon is "tied on the
left side" of the *jatamakuta*. Five to eleven *jatas* "stand either
horizontally or arranged in a circle". "The face should be smiling."

And (p. 227): "If the foot of the uplifted leg is kept higher than the knee
of the standing leg, the dance is said to be Bhujanga-lalita", a different
dance.

| Part | Text and bronze | In Akriti |
|------|-----------------|-----------|
| Front right hand | *Abhaya*, the middle fingertip at the *hikka-sutra* (the line of the throat). On the bronze: well out in front of the shoulder, the palm to the front, the fingers up | ✅ The middle fingertip at the base of the neck; the wrist 0.5 torso lengths in front of the shoulder; palm and fingers within 4° of the targets |
| Front left hand | *Gaja hasta* or *danda hasta* across the body. On the bronze: the arm almost straight, the hand hanging from the wrist, pointing down to the raised foot | ✅ Swung across and in front of the body, the hand hanging, within 2–18 mm and 1° |
| Back right hand | The damaru. On the bronze: far out to the side, about chin height, the forearm rising | ✅ Within 0.05 torso lengths; the drum upright in the fist |
| Back left hand | Agni "upon the palm itself". On the bronze: as far out, the forearm rising at about 45° | ✅ The flame upright on the open palm |
| Snake bracelet | A *sarpa-valaya* on the abhaya forearm | ⏸ Planned with the jewellery sets (Phase 11) |
| Standing leg | The right, "slightly bent", on Apasmara. On the bronze: bent and turned out, the foot under the head | ✅ Bent and turned out, the foot under the neck and flat |
| Raised leg | The left, "lifted up, somewhat turned towards the right leg and kept across it"; the foot no higher than the standing knee. On the bronze: the thigh level, the knee in front of the right hip, the shin on down and out, the foot past the standing leg | ✅ The knee across the body at hip height; the foot past the standing leg, level with its knee (within 1.5 cm); pointed |
| Hips | On the bronze: pushed out to the left past the standing foot, and turned so the left hip comes forward (the back view shows the buttocks at three-quarters) | ✅ A quarter of a torso to the left of the foot; turned about 35° |
| Torso | On the bronze: leans back to the right over the standing foot; the chest faces the front | ✅ About 12° of lean; the chest within 4° of the front |
| Head | "The face should be smiling". On the bronze: tilted to the right, about 15° | ✅ 15–16°; the *Serene* expression (eyes lowered, a faint smile) at 50% |
| Hair | The *jatamakuta*, locks spread to the sides; the crescent on the left | ✅ The *jata* hairstyle, the locks moved by the scene's breeze; the crescent moon on the left |
| Ring of fire | The *prabha*; on the bronze the head and the standing foot are on its centre line | ✅ The prabha ring, the figure placed so the head and the standing foot are on its centre line |
| Material | Cast in bronze | ✅ The solo piece takes the bronze finish: figure, hair, damaru, flame and ring as one casting |
| Apasmara | Under the right foot, "his head on the right side and his legs on the left side of Siva", playing with a snake | ✅ A dwarf face down under the right foot, his head on Nataraja's right, looking up; the snake waits for the serpents (Phase 16): see below |

### Apasmara

Built in Phase 11; his snake comes with the serpents (Phase 16).

- **A dwarf's build:** the *Dwarf* body type (Body → Type): legs and arms
  about three quarters of a man's, a head a quarter larger, a short thick
  neck and a round belly. The same build serves the *ganas* and Vamana. The
  leg and arm length sliders now go down to 0.7×.
- **His pose:** `deity.apasmara`, solved on the dwarf's build: lying on his
  belly, the forearms on the floor ahead of the shoulders (a new
  `forearm-down` contact keeps them there on any body), the neck lifting the
  head, which turns to look up and out.
- **Placing:** turned −90°, so his head lies on Nataraja's right and his legs
  on the left, at 0.72× scale. The standing foot, which turns out along his
  spine as on the Cleveland bronze, rests on his mid-back; Nataraja and the
  ring stand 20 cm higher for it, and a sole-to-back link settles the foot
  (0 mm in the scene tests).
- **The pieces:** both Nataraja pieces have him and are republished. The solo
  piece's scene has been gallery-only since Phase 8, so it simply gains him.
  The group piece now has four figures: project files hold up to five (the
  studio still adds up to three), so *Open in studio* opens it whole.

## Shivakami

The *Amsumadbhedagama* (p. 225): "On the left of Nataraja should be standing
his consort Parvati, in the manner described in
Umā-sahita-Chandrasekharamūrti". There the *Sritatva-nidhi* (p. 121): the
Devi is "standing with three bends in her body (tribhanga); her right leg
should be planted firmly on the pedestal and the left leg, slightly bent.
She should carry in her right hand the nilotpala flower."

| Part | Text and bronze | In Akriti |
|------|-----------------|-----------|
| Place | On Nataraja's left | ✅ To his left in the group piece, turned a little towards him |
| Stance | Three bends; "her right leg … planted firmly … the left leg, slightly bent". The Met bronze stands the other way about (the weight on her left) | ✅ The text's way: the right leg planted, the hips over it and the right hip higher; the left knee eased; both feet flat |
| Right hand | The flower. On the bronze: raised before the right breast in *katakamukha*, the fingers curled to hold it | ✅ *Katakamukha* before the breast, the fingers up. The hand is empty, as on the bronze: our lotus is gripped in a fist, which would undo the hasta |
| Left hand | On the bronze: hanging loose beside the thigh (*lola hasta*) | ✅ Hanging, a little out from the hip |
| Head and face | On the bronze: the head tilted against the hips | ✅ The third bend; the *Serene* expression |
| Crown | The *karanda-mukuta* | ✅ |

The general *Tribhanga* preset (Poses → Dance) is Krishna's flute-playing
stance and is no longer used for her.
