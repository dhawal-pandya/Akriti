# ADR 0019: Extra heads, measured fits for the face and body, facial hair and marks

- **Status:** Accepted (Roadmap 2, Phase 11)
- **Date:** 2026-12-26

## Context

Ravana needs ten heads, twenty arms, jewellery on every arm and head, a
twirled moustache, fangs, scars and sandal paste. Rama needs a forehead mark,
and Nataraja needs the dwarf Apasmara under his foot. All of it must fit
every body type and sculpt, follow every pose, and come from our own code on
our CC0 bodies.

Phase 3 settled extra arms (ADR 0004): a cut of the body's own arm, cloned
on its own bones and mounted on the torso. Fitted items so far measured the
skull (crowns, hair) and the chest (garlands). Nothing measured the face, the
limbs' girth or the torso's surface.

## Decision

1. **A head is a limb.** `LimbInstance.template` is `'arm' | 'head'`. A head
   is the body's own head and neck cut from the mesh, with the eyes and brows,
   on cloned bones. It grows a neck of its own from the cut down to the
   shoulders, and is mounted like an arm: offset and turn from the base of the
   neck. It keeps the face's morphs, so it takes the figure's expression and
   colours. Layouts (a row, tiers, around) are data. Items on a head are
   ordinary attachments with its `limbId`. *Dress like the first* copies the
   base head's and neck's items to every extra head, so marks and facial hair
   come along with no extra code.
2. **Measure, never hand-place.** Each new kind of item has a fit measured on
   each body by ray casts against the skin at rest. The fits are stored in
   generated data and measured again in the browser worker for a sculpted
   body:
   - *rings* round the upper arm, wrist, ankle, waist and neck, and the ear
     lobes, for jewellery;
   - the *face*: a 3° grid of skin distances round a centre at mouth height,
     and the mid-profile's landmarks (glabella, nasion, nose base, lips,
     chin) found where the profile turns, for facial hair, fangs and forehead
     marks. Rays in the band of the mouth keep the outer lip: a ray that
     slips through the gap between closed lips takes the furthest surface it
     leaves within 3 cm of the first hit, not the inside of the mouth;
   - the *torso*: a cylinder of skin distances round a vertical axis through
     the chest, for paste, ash and scars.
3. **Facial hair is hair.** Moustaches and beards are strands grown from roots
   spread over regions of the face fit (moustache, cheeks, chin, jaw,
   sideburns), with feathered edges. A long beard hangs and drapes in the hair
   worker on guide chains. Short styles keep a fixed shape within a shell over
   the skin. They are a catalogue category (`facial-hair`), chosen in Body →
   Face, one per head.
4. **Marks are rigid fitted geometry.** Forehead marks, fangs, paste, ash and
   scars are thin ribbons, spots and tubes lying on the measured skin, on the
   head or the chest joint. An asset's `slot` keeps one of a kind per head (a
   forehead mark, the chest paint).
5. **Builds are a body type; poses can be solved on one.** The dwarf is a
   body type of slider values (the leg and arm sliders now reach 0.7×). A
   pose spec may name a body type (`type`), so the generator solves its
   targets, hips and contacts on that build: Apasmara's lying pose is solved
   on the dwarf. A new contact, `forearm-down`, keeps a forearm on the floor
   on any body.
6. **A gallery piece may hold more figures than the studio adds.** Project
   files hold up to five figures; the studio still adds up to three (one on a
   phone) and opens any file whole.

## Consequences

- A new head-borne or limb-borne item is a builder over an existing fit: no
  per-body tuning, and it follows sculpts and every extra head.
- Fits are measured at rest: an item on the face or chest is rigid with its
  joint. Facial hair and marks do not follow the face's expression morphs,
  and a deep twist of the spine can lift a chest mark's ends a little.
- Fixed facial hair is the exception to rigid: the skin of the jaw and
  throat moves with the neck as well as the head (up to 2 cm at the chin when
  the head turns far), and a head-rigid beard let the chin show through it.
  Each strand takes the skin weights of the three body vertices nearest its
  root, and moves by those bones' motion relative to the head
  (`followSkin`); an exported model bakes the moved strands.
- The moustache's top follows the nose's underside column by column, found
  on the face fit (up under the nostrils, the columella's dip bridged), not
  the profile's nose base, which is the philtrum's hollow a few millimetres
  lower. Its hair always reaches past the lip's edge, whatever the length
  setting.
- The arms have no surface fit yet, so scars and paste stop at the chest.
- Heads cost what arms cost (a cloned chain and mesh each). With nine extra
  heads, eighteen extra arms and all their jewellery, a pose change is about
  18 ms a frame on an M2, because items are merged into one mesh per material.
- Poses solved on a body type store that build's hips. The app grounds a
  preset live on whatever body it is applied to, so this holds everywhere;
  only the stock-body fallback table skips them.
