import type { JointRotation } from '../../types/pose';
import { FIST_SHAPE, type HandShape } from '../presets/handShapes';
import type { ArmPlacement, MudraContact, MudraDefinition, MudraSource } from './mudras';

/**
 * The 28 single-hand gestures (asaṃyuta hastas) of the Abhinaya Darpana, as
 * taught in Bharatanatyam (Phase 6.2).
 *
 * Each shape follows the text's own definition, which often builds one hasta
 * from another ("Tripataka: Pataka with the ring finger bent"). The code
 * mirrors that, so the family resemblance is exact. Where fingertips must meet
 * (Mayura, Hamsasya, Mukula and others), a contact is declared and
 * re-established on the figure's actual hand when the hasta is applied.
 *
 * Usage notes list some of the gesture's uses (viniyoga) given in the text.
 * They are a few examples, not the full list. Schools differ in details of
 * the shapes (e.g. Tamrachuda and Sandamsha). Where they do, the common
 * Bharatanatyam form is used and the variation is noted.
 */

const r = ({ x = 0, y = 0, z = 0 }: Partial<JointRotation>): JointRotation => ({ x, y, z });

type Finger = 'index' | 'middle' | 'ring' | 'pinky';
/** A finger's three joint bends (curl, degrees) and its sideways lean (− towards the thumb, + towards the little finger). */
type Bend = [number, number, number, number?];
type Thumb = { t1: Partial<JointRotation>; t2?: number; t3?: number };

const STRAIGHT: Bend = [2, 0, 0];
const FOLDED: Bend = [82, 98, 62];

function hand(fingers: Partial<Record<Finger, Bend>>, thumb: Thumb, base: HandShape = {}): HandShape {
  const out: HandShape = { ...base };
  for (const [f, b] of Object.entries(fingers) as [Finger, Bend][]) {
    out[`${f}1`] = r({ y: b[3] ?? 0, z: b[0] });
    out[`${f}2`] = r({ z: b[1] });
    out[`${f}3`] = r({ z: b[2] });
  }
  out.thumb1 = r(thumb.t1);
  out.thumb2 = r({ z: thumb.t2 ?? 0 });
  out.thumb3 = r({ z: thumb.t3 ?? 0 });
  return out;
}
const all = (b: Bend): Record<Finger, Bend> => ({ index: b, middle: b, ring: b, pinky: b });

// Thumb positions.
/** Bent at its base against the side of the index finger (Pataka). */
const T_BENT: Thumb = { t1: { x: -5, y: -16, z: -14 }, t2: 18, t3: 8 };
/** Stretched away from the hand (Ardhachandra, Chandrakala). */
const T_OUT: Thumb = { t1: { y: 30, z: -18 } };
/** Raised straight up from a fist (Shikhara). */
const T_UP: Thumb = { t1: { x: -10, y: 8, z: -28 }, t2: -10, t3: -5 };
/** Wrapped across the folded fingers (Mushti). */
const T_FIST: Thumb = { t1: { x: -45, y: -40, z: 34 }, t2: -30 };
/** Pressed into the palm at the base of the middle finger (Chatura). */
const T_PALM: Thumb = { t1: { x: -45, y: -40, z: 30 }, t2: 12, t3: 10 };
/** Reaching towards the fingertips (a start for contacts to close). */
const T_MEET: Thumb = { t1: { x: 13, y: -19, z: -1 }, t2: 4, t3: 4 };
/** Holding down the bent ring and little fingers (Kartarimukha, Trishula). */
const T_HOLD: Thumb = { t1: { x: -40, y: -42, z: 32 }, t2: -8, t3: 5 };

const tips = (...b: ('index' | 'middle' | 'ring' | 'pinky')[]): MudraContact[] => b.map((d) => ({ kind: 'tips', a: 'thumb', b: d }));

// Shapes, built as the text builds them.
const PATAKA = hand(all(STRAIGHT), T_BENT);
const TRIPATAKA = hand({ ...all(STRAIGHT), ring: FOLDED }, T_BENT);
const ARDHAPATAKA = hand({ ...all(STRAIGHT), ring: FOLDED, pinky: FOLDED }, T_BENT);
const KARTARIMUKHA = hand({ index: [2, 0, 0, -9], middle: [2, 0, 0, 7], ring: FOLDED, pinky: FOLDED }, T_HOLD);
const MAYURA = hand({ index: [4, 2, 0, -6], middle: [4, 2, 0, 0], ring: [55, 52, 30, 2], pinky: [4, 2, 0, 14] }, T_MEET);
const ARDHACHANDRA = hand(all(STRAIGHT), T_OUT);
const ARALA = hand({ ...all(STRAIGHT), index: [28, 55, 40] }, T_BENT);
const SHUKATUNDA = hand({ ...all(STRAIGHT), index: [28, 55, 40], ring: FOLDED }, T_BENT);
const MUSHTI = FIST_SHAPE;
const SHIKHARA = hand(all(FOLDED), T_UP);
const KAPITTHA = hand({ ...all(FOLDED), index: [55, 70, 45] }, T_UP);
const KATAKAMUKHA = hand({ index: [45, 40, 22], middle: [50, 40, 22], ring: [8, 4, 0, 6], pinky: [8, 4, 0, 14] }, T_MEET);
const SUCHI = hand({ ...all(FOLDED), index: STRAIGHT }, T_FIST);
const CHANDRAKALA = hand({ ...all(FOLDED), index: STRAIGHT }, T_OUT);
const PADMAKOSHA = hand({ index: [30, 28, 18, -10], middle: [30, 28, 18, -3], ring: [30, 28, 18, 5], pinky: [32, 28, 18, 13] }, { t1: { x: 10, y: 5, z: 12 }, t2: 12, t3: 8 });
const SARPASHIRSHA = hand(all([32, 10, 4]), { t1: { x: -5, y: -20, z: -8 }, t2: 8 });
const MRIGASHIRSHA = hand({ index: [50, 60, 30], middle: [50, 60, 30], ring: [50, 60, 30], pinky: [0, 0, 0, 12] }, T_OUT);
const SIMHAMUKHA = hand({ index: [4, 2, 0, -8], middle: [50, 45, 25], ring: [50, 45, 25], pinky: [4, 2, 0, 12] }, T_MEET);
const KANGULA = hand({ index: [30, 28, 18, -10], middle: [30, 28, 18, -3], ring: FOLDED, pinky: [32, 28, 18, 13] }, { t1: { x: 10, y: 5, z: 12 }, t2: 12, t3: 8 });
const ALAPADMA = hand({ index: [4, 0, 0, -18], middle: [14, 6, 2, -6], ring: [24, 10, 4, 8], pinky: [34, 14, 6, 22] }, { t1: { y: 24, z: -10 }, t2: 6 });
const CHATURA = hand({ index: STRAIGHT, middle: STRAIGHT, ring: STRAIGHT, pinky: [2, 0, 0, 16] }, T_PALM);
const BHRAMARA = hand({ index: [70, 88, 58], middle: [50, 45, 25], ring: [6, 3, 0, 6], pinky: [6, 3, 0, 14] }, T_MEET);
const HAMSASYA = hand({ index: [50, 42, 22], middle: [6, 3, 0, 0], ring: [6, 3, 0, 7], pinky: [6, 3, 0, 15] }, T_MEET);
const HAMSAPAKSHA = hand({ index: [32, 10, 4], middle: [32, 10, 4], ring: [32, 10, 4], pinky: [2, 0, 0, 18] }, { t1: { x: -5, y: -20, z: -8 }, t2: 8 });
const SANDAMSHA = hand({ index: [35, 40, 22], middle: [60, 70, 42], ring: [62, 72, 42], pinky: [64, 72, 42] }, T_MEET);
// Mukula: all five tips gathered, solved per body (every tip within 3 cm of the bud's centre; fingers only curl forward).
const MUKULA = hand({ index: [0, 80, 22, 15], middle: [7, 85, 19, 11], ring: [0, 74, 20, -15], pinky: [19, 34, 19, -15] }, { t1: { x: 18, y: -30, z: -21 }, t2: 0, t3: 7 });
const MUKULA_FEMALE = hand({ index: [9, 85, 20, 15], middle: [17, 85, 20, 8], ring: [7, 85, 21, -15], pinky: [12, 60, 20, -15] }, { t1: { x: 13, y: -30, z: -11 }, t2: 0, t3: 6 });
const TAMRACHUDA = hand({ ...all(FOLDED), index: [0, 88, 62] }, T_FIST);
const TRISHULA = hand({ index: [2, 0, 0, -8], middle: [2, 0, 0, 0], ring: [2, 0, 0, 8], pinky: FOLDED }, T_HOLD);

/** The index finger pointing (as Suchi), for the basic shapes. */
export const POINT_SHAPE: HandShape = SUCHI;

const SOURCES: MudraSource[] = [
  { title: 'Nandikeśvara, Abhinaya Darpaṇa, trans. A. Coomaraswamy & G. K. Duggirala, “The Mirror of Gesture” (1917): asaṃyuta hastas' },
  { title: 'Wikipedia: Mudra', url: 'https://en.wikipedia.org/wiki/Mudra' },
];


interface HastaSpec {
  id: string;
  name: string;
  sanskrit: string;
  shape: HandShape;
  description: string;
  uses: string;
  distinguish?: string;
  contacts?: MudraContact[];
  bodies?: MudraDefinition['bodies'];
}

const SPECS: HastaSpec[] = [
  { id: 'pataka', name: 'Pataka', sanskrit: 'patāka · पताक', shape: PATAKA, description: 'Flag: all fingers extended and held together, the thumb bent against the base of the index finger.', uses: 'the start of a dance, clouds, a forest, forbidding, night, a river, wind', distinguish: 'Ardhachandra is the same hand with the thumb stretched out; Sarpashirsha bends the fingers slightly at the knuckles.' },
  { id: 'tripataka', name: 'Tripataka', sanskrit: 'tripatāka · त्रिपताक', shape: TRIPATAKA, description: 'Three parts of the flag: Pataka with the ring finger bent.', uses: 'a crown, a tree, Indra’s thunderbolt, a lamp flame, an arrow' },
  { id: 'ardhapataka', name: 'Ardhapataka', sanskrit: 'ardhapatāka · अर्धपताक', shape: ARDHAPATAKA, description: 'Half flag: Tripataka with the little finger also bent; index and middle fingers stay up together.', uses: 'tender leaves, a knife, a flag, a temple tower, the number two', distinguish: 'Kartarimukha separates the index and middle fingers like the blades of scissors.' },
  { id: 'kartarimukha', name: 'Kartarimukha', sanskrit: 'kartarīmukha · कर्तरीमुख', shape: KARTARIMUKHA, description: 'Scissors’ face: index and middle fingers spread apart, ring and little fingers bent and held by the thumb.', uses: 'separation of lovers, opposition, lightning, falling, a creeper' },
  { id: 'mayura', name: 'Mayura', sanskrit: 'mayūra · मयूर', shape: MAYURA, contacts: tips('ring'), description: 'Peacock: the tip of the ring finger touches the tip of the thumb; the other fingers extended and slightly apart, the shape of a peacock’s head and crest.', uses: 'a peacock, a bird, a creeper, applying a tilaka, flicking water', distinguish: 'Hamsasya joins the index finger to the thumb instead.' },
  { id: 'ardhachandra', name: 'Ardhachandra', sanskrit: 'ardhacandra · अर्धचन्द्र', shape: ARDHACHANDRA, description: 'Half moon: Pataka with the thumb stretched away from the fingers.', uses: 'the crescent moon, seizing by the neck, a spear, a plate, the waist' },
  { id: 'arala', name: 'Arala', sanskrit: 'arāla · अराल', shape: ARALA, description: 'Bent: Pataka with the index finger curved like a bow.', uses: 'drinking poison or nectar, a violent wind' },
  { id: 'shukatunda', name: 'Shukatunda', sanskrit: 'śukatuṇḍa · शुकतुण्ड', shape: SHUKATUNDA, description: 'Parrot’s beak: Arala with the ring finger bent as well.', uses: 'shooting an arrow, throwing a spear, a fierce mood' },
  { id: 'mushti', name: 'Mushti', sanskrit: 'muṣṭi · मुष्टि', shape: MUSHTI, description: 'Fist: the fingers closed into the palm, the thumb over them.', uses: 'steadiness, grasping the hair, holding things, wrestling' },
  { id: 'shikhara', name: 'Shikhara', sanskrit: 'śikhara · शिखर', shape: SHIKHARA, description: 'Peak: Mushti with the thumb raised straight up.', uses: 'Kama, a bow, a pillar, silence, the husband, ringing a bell, questioning' },
  { id: 'kapittha', name: 'Kapittha', sanskrit: 'kapittha · कपित्थ', shape: KAPITTHA, contacts: tips('index'), description: 'Wood apple: Shikhara with the index finger curled over the tip of the raised thumb.', uses: 'Lakshmi, Saraswati, holding cymbals, milking a cow, holding the end of the sari' },
  { id: 'katakamukha', name: 'Katakamukha', sanskrit: 'kaṭakāmukha · कटकामुख', shape: KATAKAMUKHA, contacts: tips('index', 'middle'), description: 'Opening in a bracelet: the thumb, index and middle fingertips joined, the ring and little fingers raised.', uses: 'picking flowers, holding a garland, drawing a bow, offering betel' },
  { id: 'suchi', name: 'Suchi', sanskrit: 'sūcī · सूची', shape: SUCHI, description: 'Needle: the index finger points straight out from a fist; the thumb over the middle finger.', uses: 'the number one, the sun, the world, threatening, astonishment', distinguish: 'The everyday pointing hand. Chandrakala stretches the thumb out as well.' },
  { id: 'chandrakala', name: 'Chandrakala', sanskrit: 'candrakalā · चन्द्रकला', shape: CHANDRAKALA, description: 'Digit of the moon: Suchi with the thumb stretched out, index and thumb forming a crescent.', uses: 'the moon, the face, the crescent on Shiva’s head, the Ganga' },
  { id: 'padmakosha', name: 'Padmakosha', sanskrit: 'padmakośa · पद्मकोश', shape: PADMAKOSHA, description: 'Lotus bud: fingers apart and curved, the thumb opposite, as if holding a ball or a fruit.', uses: 'fruits such as the bilva and wood apple, a ball, a pot, a flower bud' },
  { id: 'sarpashirsha', name: 'Sarpashirsha', sanskrit: 'sarpaśīrṣa · सर्पशीर्ष', shape: SARPASHIRSHA, description: 'Snake’s head: fingers together and slightly bent at the knuckles, the palm hollowed like a hood.', uses: 'a snake, sandalwood, slowness, sprinkling water, an elephant’s ears' },
  { id: 'mrigashirsha', name: 'Mrigashirsha', sanskrit: 'mṛgaśīrṣa · मृगशीर्ष', shape: MRIGASHIRSHA, description: 'Deer’s head: the three middle fingers bent down, the thumb and little finger raised like a deer’s ears.', uses: 'a deer, a woman, the cheek, fear' },
  { id: 'simhamukha', name: 'Simhamukha', sanskrit: 'siṃhamukha · सिंहमुख', shape: SIMHAMUKHA, contacts: tips('middle', 'ring'), description: 'Lion’s face: the middle and ring fingertips touch the thumb; the index and little fingers extended.', uses: 'a lion, an elephant, coral, a pearl, a fire sacrifice' },
  { id: 'kangula', name: 'Kangula', sanskrit: 'kāṅgula · काङ्गुल', shape: KANGULA, description: 'Bell: Padmakosha with the ring finger bent into the palm.', uses: 'a small bell, the lakucha fruit, an areca nut, a coconut' },
  { id: 'alapadma', name: 'Alapadma', sanskrit: 'alapadma · अलपद्म', shape: ALAPADMA, description: 'Full-blown lotus: all fingers spread and turned out, each a little more bent than the last from index to little finger.', uses: 'a blossoming lotus, beauty, a lake, praise, a circling movement' },
  { id: 'chatura', name: 'Chatura', sanskrit: 'catura · चतुर', shape: CHATURA, description: 'Clever: index, middle and ring fingers together and straight, the little finger apart, the thumb pressed in at the base of the middle finger.', uses: 'musk, a little, gold, sorrow, oil' },
  { id: 'bhramara', name: 'Bhramara', sanskrit: 'bhramara · भ्रमर', shape: BHRAMARA, contacts: tips('middle'), description: 'Bee: the middle fingertip touches the thumb, the index finger curled, the ring and little fingers extended.', uses: 'a bee, a parrot, a crane, a cuckoo, yoga' },
  { id: 'hamsasya', name: 'Hamsasya', sanskrit: 'haṃsāsya · हंसास्य', shape: HAMSASYA, contacts: tips('index'), description: 'Swan’s beak: the tips of the index finger and thumb touch; the other fingers extended and apart.', uses: 'tying the marriage thread, a pearl, a lamp wick, jasmine, painting, certainty', distinguish: 'The same circle as Chin and Jnana, but held up in dance and named for the swan’s beak.' },
  { id: 'hamsapaksha', name: 'Hamsapaksha', sanskrit: 'haṃsapakṣa · हंसपक्ष', shape: HAMSAPAKSHA, description: 'Swan’s wing: Sarpashirsha with the little finger stretched away from the others.', uses: 'the number six, building a bridge, covering, nail marks' },
  { id: 'sandamsha', name: 'Sandamsha', sanskrit: 'sandaṃśa · सन्दंश', shape: SANDAMSHA, contacts: tips('index'), description: 'Pincers: index finger and thumb pinch together, the other fingers curled. In dance it opens and closes; this is the closed moment.', uses: 'pincers, worship, an offering, the number five', distinguish: 'Some schools form it from Padmakosha with all the fingertips repeatedly gathered.' },
  { id: 'mukula', name: 'Mukula', sanskrit: 'mukula · मुकुल', shape: MUKULA, bodies: { 'ubc-female': { shape: MUKULA_FEMALE } }, description: 'Bud: all five fingertips gathered together.', uses: 'a water lily, eating, Kama’s five arrows, the navel, a banana flower' },
  { id: 'tamrachuda', name: 'Tamrachuda', sanskrit: 'tāmracūḍa · ताम्रचूड', shape: TAMRACHUDA, description: 'Rooster: a fist with the index finger raised and hooked at its middle joint, like a cock’s comb.', uses: 'a rooster, a crane, a camel, a calf, writing', distinguish: 'Some schools join the thumb and middle finger instead of making a fist.' },
  { id: 'trishula', name: 'Trishula', sanskrit: 'triśūla · त्रिशूल', shape: TRISHULA, description: 'Trident: index, middle and ring fingers extended and apart, the thumb holding down the bent little finger.', uses: 'the bilva leaf, the three gods, the number three, Shiva’s trident' },
];

/** A hasta's hand shape (the body's own where it has one), or undefined for an unknown id. */
export function hastaShape(id: string, body?: string): HandShape | undefined {
  const h = SPECS.find((s) => s.id === id);
  return h && ((body ? h.bodies?.[body]?.shape : undefined) ?? h.shape);
}

/** The hastas as library entries; `presentation` raises the hand palm forward, the way hastas are shown and learned. */
export function hastaDefinitions(presentation: ArmPlacement): MudraDefinition[] {
  return SPECS.map((h) => ({
    id: h.id,
    name: h.name,
    sanskrit: h.sanskrit,
    group: 'hasta',
    description: `${h.description} Among its uses in the Abhinaya Darpana: ${h.uses}.`,
    distinguish: h.distinguish,
    hands: 'one',
    intendedHand: 'either',
    placementNote: 'Arm placement raises the hand before the chest, palm forward, as hastas are usually shown.',
    shape: h.shape,
    arm: presentation,
    contacts: h.contacts,
    bodies: h.bodies,
    sources: SOURCES,
  }));
}
