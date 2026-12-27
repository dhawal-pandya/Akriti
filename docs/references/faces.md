# Reference board: faces by type

For Phase 13.7 (Roadmap 2): the face sliders and the face types for women and
men. Each section gives what a source says and what that means for the
sliders. The face types themselves are data, in
`src/data/bodies/faceTypes.ts`. This board says what each one is made of and
why; the file holds the numbers.

These are references for an artist's starting point, not rules. Many
traditions and centuries are behind them, and they do not agree on
everything. Where a text names a form, we use the form and do not claim it
is the only reading.

## Indian painting and sculpture

**The face as a measure.** In the iconometric texts the face, from the
hairline to the chin, is one *tāla*, divided into twelve *aṅgulas*. A
figure's height is given in tālas, and a god's form is a measured one. The
face's own thirds (forehead, nose, the mouth and chin) are close to equal.
[Encyclopedia.com: Hindu iconography](https://encyclopedia.com/environment/encyclopedias-almanacs-transcripts-and-maps/iconography-hindu-iconography).
- *For the sliders:* Face length, Forehead and Chin length change those
  thirds; the face types keep them near equal unless the type is about
  breaking them (the long, lean ascetic; the short, round child).

**The eyes, by temperament.** The *Chitrasūtra* of the
*Viṣṇudharmottara Purāṇa* gives the painter five shapes of eye. Translations
differ on the names and on who gets which, but they agree on these:
- *bow-shaped* (*cāpa*): for the meditating, the yogi; the lid lowered over
  a long, gently curved eye;
- *fish-belly* (*matsyodara*): for women and lovers; long, its middle full,
  its ends tapering;
- *blue-lotus petal* (*utpala*): for the calm; the almond of the lotus
  petal;
- *white-lotus petal* (*padma*): for the frightened and the weeping; wider,
  more open;
- *round*: for anger and pain.

[Vishnudharmottara Purana: art and architecture](https://www.wisdomlib.org/hinduism/essay/vishnudharmottara-purana-art-and-architecture/d/doc1143507.html);
[The art of painting in ancient India: Chitrasutra (3)](https://sreenivasaraos.com/2012/09/18/the-art-of-painting-in-ancient-india-chitrasutra-3/).
- *For the sliders:* Eye shape runs from almond (the lotus petal, the fish)
  to round. Eyes open lowers the lid for the bow-shaped, inward-looking eye.
  Eye tilt lifts the outer corner, as the long painted eye does.

**The lotus and the fish.** The Met's essay on recognising the gods notes
that sculptors model the eyes on the lotus petal or on the fish. The ideal
face is calm, its features smooth and full rather than bony.
[The Met: Recognizing the gods](https://www.metmuseum.org/essays/recognizing-the-gods).
- *For the sliders:* almond eyes, Soft face, and fuller cheeks rather than
  sharp cheekbones for the gods and goddesses.

**The poets' faces.**
- *Mahābhārata* 4.8.12: Draupadi, in disguise as the maid Sairandhri, is
  described with lips like the *bimba* fruit (full and red), a neck like a
  conch shell (with its three lines), and a face like the moon.
  [Mahabharata 4.8.12](https://enjoylearningsanskrit.com/scriptures/mahabharata/book-4/chapter-8/verse-12).
- The *Naiṣadhacarita* praises Damayanti's eyes as lotuses, longer than the
  lotus itself.
  [Naishadha-charita](https://www.wisdomlib.org/hinduism/book/the-naishadha-charita-of-shriharsha/d/doc371793.html).
- Rama is *rājīva-locana*, "lotus-eyed", throughout the *Rāmāyaṇa*.
- *For the sliders:* the moon face is round and full (Soft face, Cheeks, a
  shorter face, a rounded chin); bimba lips are Lips; lotus eyes are a long
  almond (Eye shape −, Eye tilt +). Lip colour is already in Body → Face →
  Colours.

## What artists and science say

**Youth: the baby schema.** Faces read as young and cute when they have: a
round face, a high, rounded forehead, large eyes set low in the face, a
small nose and mouth, a small jaw and chin, and full cheeks. The effect is
graded: the more of these, the cuter.
[Baby schema in faces (PMC4019884)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4019884/);
[PMC4386811](https://pmc.ncbi.nlm.nih.gov/articles/PMC4386811).
- *For the sliders:* Age − mixes these (Soft face, Cheeks, Eye size, a finer
  jaw, a shorter nose and chin, Forehead). The cute and girlish types add
  more.

**Age.** With age the face flattens and sags:
- the fat pads of the cheek descend and thin, so the cheek hollows and
  sags;
- the jaw line is broken by jowls;
- the fold from the nose to the mouth's corner deepens;
- the eyes look smaller under heavier lids, with bags below and hollows
  round them; the temples hollow;
- the lips thin; the nose lengthens and its tip droops; the ears lengthen.

[Facial aging (PMC8438644)](https://pmc.ncbi.nlm.nih.gov/articles/PMC8438644/);
[PMC6771603](https://pmc.ncbi.nlm.nih.gov/articles/PMC6771603);
[Wolters Kluwer: how fat loss accelerates facial aging](https://www.wolterskluwer.com/en/news/how-fat-loss-accelerates-facial-aging).
- *For the sliders:* Age + is all of these.

**Character in a face** (the artist's shorthand, from figure-drawing
practice rather than any one source):
- *rugged:* a heavy brow ridge, a broad, square jaw and chin, cheekbones,
  narrower eyes;
- *noble:* a high nose bridge, a straight, longer nose, a strong forward
  chin, a high forehead;
- *broad-faced:* wide cheeks and jaw, a broad nose and mouth, a shorter
  face;
- *lean:* hollow cheeks, prominent cheekbones, a long, narrow face;
- *sultry:* heavy-lidded almond eyes tilted up, full lips, high cheekbones;
- *gentle (motherly):* soft, full cheeks, a rounded chin, the outer corners
  of the eyes a touch lower, lids a little lowered, thin brows.

## The face types

Each is a set of face slider values (Body → Face → Types). Applying one sets
the face's sliders, and every slider stays editable after. A type leaves the
body, the expression and the colours as they are.

**Women**

| Type | Made of | From |
|------|---------|------|
| Cute | a round, short face; large, rounder eyes; a small, upturned nose; full cheeks; a small chin and jaw; a high forehead; a little younger | the baby schema |
| Girlish | younger still, slighter: a narrower face, larger eyes, a small nose and pointed chin, thin brows | the baby schema, less round |
| Motherly | the moon face: soft and full, broader cheeks, a rounded chin, gentle eyes (the outer corners a touch lower, lids a little lowered), full lips, thin brows | the moon face of the poets; the gentle face |
| Sultry | heavy-lidded almond eyes tilted up (the fish-belly eye), full lips, high cheekbones, a slimmer cheek, a pointed chin, heavier lashes | the Chitrasutra's eye for lovers; the artist's sultry face |
| Regal | long lotus eyes, a little lowered (composed); a high bridge and a straight nose; full lips; a slightly longer face; a firm chin | the lotus eye; the composed faces of the bronzes |
| Elder | old (Age +), softened; lids lower; thinner brows | ageing |

**Men**

| Type | Made of | From |
|------|---------|------|
| Boyish | younger; a finer jaw and smoother brow; fuller cheeks; larger eyes; a shorter nose and chin | the baby schema |
| Rugged | a heavy brow and jaw; a broad, square, forward chin; cheekbones; narrower, heavier-lidded eyes; a broader nose; thinner lips; a little older | the artist's rugged face |
| Noble | a high bridge, a straight, longer nose; a strong forward chin; cheekbones; long lotus eyes; a higher forehead; a slightly longer face | the lotus-eyed hero |
| Broad-faced | a wide face, cheeks to jaw; a broad nose and mouth; a square chin; a shorter face | the artist's broad face |
| Soft and round | the soft face; full cheeks; a wider, shorter face; a short chin; rounder eyes; a smoother brow | the moon face, for a man |
| Lean ascetic | hollow cheeks, cheekbones; a long, narrow face; the bow-shaped, lowered eye; a long nose with a high bridge; thin lips; older | the Chitrasutra's yogic eye; the lean face |
| Elder sage | old (Age + at full); heavy lids; a heavier brow ridge and brows; a high forehead; a long face. With a beard (Body → Face → Facial hair), for Vasishtha or Valmiki | ageing; the rishi |

Not here, kept for later:
- **A brow colour** (white brows for the elders): the brows are near-black
  on everyone; a brow colour is a colour slot, not a slider.
- **Lines in the skin** (wrinkles, crow's feet): the sliders move the mesh;
  fine lines need the skin's texture, which is shared.
