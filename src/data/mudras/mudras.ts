import type { JointRotation } from '../../types/pose';
import { DEFAULT_BODY_MODEL_ID } from '../models/bodyModels';
import { CUP_SHAPE, FIST_SHAPE, FLAT_SHAPE, GRIP_SHAPE, GRIP_SHAPES, RELAXED_SHAPE, shapeFromSide, type HandShape } from '../presets/handShapes';
import { POSE_PRESET_MAP, presetPoseData } from '../presets/poses';
import { hastaDefinitions, POINT_SHAPE } from './hastas';

/**
 * Mudra library (Phase 4): hand gestures stored as data.
 *
 * A mudra has a *shape*: finger and thumb rotations, side-less (`index1`, not
 * `index1.L`). Because joint values are anatomical and side-symmetric
 * (ADR 0005), the same shape fits any hand: left, right, or the hand of an
 * additional arm. Many mudras also have a customary *arm placement*: shoulder,
 * elbow and wrist, e.g. Abhaya raised with the palm facing out. It is applied
 * only when the user asks for it, so a mudra can be given to a hand that is
 * already posed.
 *
 * Shapes and placements were solved against each body's actual mesh (see
 * `mudras.contacts.test.ts`). Examples: the thumb and index fingertips meet in
 * Chin / Jnana / Vitarka, and the palms meet in Anjali. Where bodies differ,
 * `bodies` holds per-body overrides, as with pose presets.
 *
 * Descriptions follow the cited sources. Gestures that look alike are
 * distinguished explicitly, and where traditions disagree the disagreement is
 * stated rather than settled.
 */

export type ArmBase = 'upperArm' | 'forearm' | 'hand';
/** Shoulder, elbow and wrist rotations, side-less. */
export type ArmPlacement = Record<ArmBase, JointRotation>;

export interface MudraSource {
  title: string;
  url?: string;
}

export interface MudraVariant {
  shape: HandShape;
  /** Customary arm placement (for two-handed mudras: the left arm). */
  arm?: ArmPlacement;
  /** Two-handed mudras whose hands differ: the right arm. Defaults to `arm`. */
  armRight?: ArmPlacement;
  /** Two-handed mudras whose hands differ: the right hand's shape. Defaults to `shape`. */
  shapeRight?: HandShape;
}

/** Mudras (iconography, yoga), classical dance hastas, and basic shapes. */
export type MudraGroup = 'mudra' | 'hasta' | 'basic';

/** A mudra's contact: two fingertips of the hand meet, or (two-handed) the palms press together. */
export type MudraContact = { kind: 'tips'; a: 'thumb'; b: 'index' | 'middle' | 'ring' | 'pinky' } | { kind: 'palms' };

export interface MudraDefinition extends MudraVariant {
  id: string;
  /** Common English name. */
  name: string;
  /** Sanskrit name, in IAST and Devanagari. */
  sanskrit?: string;
  group: MudraGroup;
  /** What the gesture is and what it conventionally expresses. */
  description: string;
  /** How it differs from gestures that look similar. */
  distinguish?: string;
  /** One hand, or both hands of the natural pair together. */
  hands: 'one' | 'both';
  /** The hand it is customarily shown with, where a convention exists. */
  intendedHand: 'right' | 'left' | 'either' | 'both';
  /** What the arm placement assumes (e.g. a seated figure). */
  placementNote?: string;
  /**
   * What must touch (side-less: on the hand it is applied to). Re-established
   * on the figure's actual body when applied (Phase 5.3).
   */
  contacts?: MudraContact[];
  bodies?: Partial<Record<string, Partial<MudraVariant>>>;
  sources: MudraSource[];
}

const r = ({ x = 0, y = 0, z = 0 }: Partial<JointRotation>): JointRotation => ({ x, y, z });
const arm = (upperArm: Partial<JointRotation>, forearm: Partial<JointRotation>, hand: Partial<JointRotation>): ArmPlacement => ({
  upperArm: r(upperArm),
  forearm: r(forearm),
  hand: r(hand),
});

// ---- sources ---------------------------------------------------------------

const SRC = {
  gopinatha: { title: 'T. A. Gopinatha Rao, Elements of Hindu Iconography, vol. 1 (1914): abhaya-hasta, varada-hasta' },
  wikiMudra: { title: 'Wikipedia: Mudra', url: 'https://en.wikipedia.org/wiki/Mudra' },
  wikiYoga: { title: 'Wikipedia: List of mudras (yoga)', url: 'https://en.wikipedia.org/wiki/List_of_mudras_(yoga)' },
  smithsonian: { title: 'Smithsonian Magazine: Decoding the hand gestures of Indian art', url: 'https://www.smithsonianmag.com/travel/india-hand-gestures-mudra-180958089/' },
  lionsRoar: { title: "Lion's Roar: A guide to Buddhist mudras", url: 'https://lionsroar.com/a-guide-to-buddhist-mudras/' },
  tricycle: { title: 'Tricycle: Mudra', url: 'https://tricycle.org/magazine/mudra/' },
  yinYoga: { title: 'YinYoga.com: Mudras', url: 'https://yinyoga.com/yinsights/mudras' },
  habuild: { title: 'Habuild: Jnana mudra', url: 'https://habuild.in/habitology/asana-mudra/jnana-mudra/' },
} satisfies Record<string, MudraSource>;

// ---- shapes ----------------------------------------------------------------

/**
 * Index fingertip on the thumb tip; middle, ring and little fingers extended
 * with a slight natural curl, fanning a little. Solved per body so the tips
 * meet (contact within a few millimetres).
 */
function circleShape(index: [number, number], thumb1: Partial<JointRotation>, thumb2z: number): HandShape {
  const out: HandShape = {
    index1: r({ z: index[0] }),
    index2: r({ z: index[1] }),
    thumb1: r(thumb1),
    thumb2: r({ z: thumb2z }),
  };
  (['middle', 'ring', 'pinky'] as const).forEach((f, i) => {
    out[`${f}1`] = r({ y: (i - 1) * 4, z: 6 + i * 3 });
    out[`${f}2`] = r({ z: 8 + i * 3 });
    out[`${f}3`] = r({ z: 4 });
  });
  return out;
}
const CIRCLE_MALE = circleShape([57, 45], { x: 13, y: -19, z: -1 }, 2);
const CIRCLE_FEMALE = circleShape([67, 55], { x: 14, y: -15, z: 5 }, 4);

/** Open palm, fingers together and very slightly curled, thumb along the palm (resting in the lap). */
const LAP_SHAPE: HandShape = {
  ...FLAT_SHAPE,
  index1: r({ z: 8 }),
  middle1: r({ z: 8 }),
  ring1: r({ z: 8 }),
  pinky1: r({ z: 8 }),
};

/** Shoulder, elbow and wrist of the solved Prayer pose (palms pressed together). */
function prayerArm(bodyId: string): ArmPlacement {
  const joints = presetPoseData(POSE_PRESET_MAP.get('yoga.prayer')!, bodyId).joints;
  const s = shapeFromSide(joints, 'L', ['upperArm', 'forearm', 'hand']);
  return { upperArm: s.upperArm!, forearm: s.forearm!, hand: s.hand! };
}

/** Abhaya's raised arm, palm forward: also how hastas are presented. */
const RAISED_ARM = arm({ x: -69, y: 28, z: -59 }, { x: 20, y: 145 }, { x: 22, y: -5, z: -16 });

// ---- library ---------------------------------------------------------------

export const MUDRAS: readonly MudraDefinition[] = [
  {
    id: 'abhaya',
    name: 'Abhaya',
    sanskrit: 'abhaya-mudrā · अभय मुद्रा',
    group: 'mudra',
    description:
      'The gesture of fearlessness and protection: the hand raised to about shoulder height, palm facing the viewer, fingers extended upwards and together. Usually the right hand.',
    distinguish:
      'Varada is the same open palm facing out, but lowered, with the fingers pointing down. Vitarka raises the hand similarly but joins the thumb and index finger in a circle.',
    hands: 'one',
    intendedHand: 'right',
    shape: FLAT_SHAPE,
    arm: RAISED_ARM,
    sources: [SRC.gopinatha, SRC.wikiMudra, SRC.smithsonian, SRC.lionsRoar],
  },
  {
    id: 'varada',
    name: 'Varada',
    sanskrit: 'varada-mudrā · वरद मुद्रा',
    group: 'mudra',
    description:
      'The gesture of granting boons: the arm lowered, palm open and facing the viewer, fingers extended and pointing downwards. Usually the left hand, often paired with Abhaya in the right.',
    distinguish: 'Abhaya shows the same open palm raised with the fingers up; Varada lowers it with the fingers down.',
    hands: 'one',
    intendedHand: 'left',
    shape: FLAT_SHAPE,
    arm: arm({ x: -14, y: 14, z: -81 }, { x: -50, y: 42 }, { x: -45, y: -30, z: -14 }),
    sources: [SRC.gopinatha, SRC.wikiMudra, SRC.smithsonian, SRC.lionsRoar],
  },
  {
    id: 'anjali',
    name: 'Anjali',
    sanskrit: 'añjali-mudrā · अञ्जलि मुद्रा',
    group: 'mudra',
    description:
      'Salutation and offering: both palms pressed together, fingers pointing up, held in front of the heart. The gesture of “namaste”.',
    distinguish: 'Uses both hands with the palms together. Dhyana also uses both hands, but they rest open in the lap, palms up.',
    hands: 'both',
    intendedHand: 'both',
    shape: FLAT_SHAPE,
    arm: prayerArm(DEFAULT_BODY_MODEL_ID),
    bodies: { 'ubc-female': { arm: prayerArm('ubc-female') } },
    contacts: [{ kind: 'palms' }],
    sources: [SRC.wikiMudra, SRC.wikiYoga, SRC.smithsonian],
  },
  {
    id: 'chin',
    name: 'Chin',
    sanskrit: 'cin-mudrā · चिन् मुद्रा',
    group: 'mudra',
    description:
      'The gesture of consciousness: the tip of the index finger touches the tip of the thumb, the other three fingers extended. Shown here with the palm facing up and the hand resting on the knee in a seated posture.',
    distinguish:
      'Chin and Jnana share the same finger shape. Sources disagree on which is which: several yoga references (e.g. Wikipedia, following Satyananda) give Chin with the palm up and Jnana with the palm down, while many teachers reverse this. Vitarka uses the same circle with the hand raised and the palm facing out.',
    hands: 'one',
    intendedHand: 'either',
    placementNote: 'Arm placement assumes a cross-legged seat, such as the Easy seat preset.',
    shape: CIRCLE_MALE,
    arm: arm({ x: -25, y: 35, z: -63 }, { x: -64, y: 86 }, { x: -45, y: 8, z: -25 }),
    bodies: {
      'ubc-female': { shape: CIRCLE_FEMALE, arm: arm({ x: -24, y: 10, z: -69 }, { x: -62, y: 90 }, { x: -45, y: -8, z: -8 }) },
    },
    contacts: [{ kind: 'tips', a: 'thumb', b: 'index' }],
    sources: [SRC.wikiYoga, SRC.yinYoga, SRC.habuild],
  },
  {
    id: 'jnana',
    name: 'Jnana',
    sanskrit: 'jñāna-mudrā · ज्ञान मुद्रा',
    group: 'mudra',
    description:
      'The gesture of knowledge: the tip of the index finger touches the tip of the thumb, the other three fingers extended. Shown here with the palm facing down and the hand resting on the knee in a seated posture.',
    distinguish:
      'Same finger shape as Chin; the two are told apart by the palm’s direction, and sources disagree on which name goes with which (see Chin). In Buddhist iconography, a circle held at the chest is usually called Vitarka.',
    hands: 'one',
    intendedHand: 'either',
    placementNote: 'Arm placement assumes a cross-legged seat, such as the Easy seat preset.',
    shape: CIRCLE_MALE,
    arm: arm({ x: 2, y: 26, z: -43 }, { x: 3, y: 85 }, { x: 29, y: -30, z: -29 }),
    bodies: {
      'ubc-female': { shape: CIRCLE_FEMALE, arm: arm({ x: 16, y: 5, z: -32 }, { x: 9, y: 89 }, { x: 12, y: -30, z: -23 }) },
    },
    contacts: [{ kind: 'tips', a: 'thumb', b: 'index' }],
    sources: [SRC.wikiYoga, SRC.yinYoga, SRC.habuild],
  },
  {
    id: 'dhyana',
    name: 'Dhyana',
    sanskrit: 'dhyāna-mudrā · ध्यान मुद्रा',
    group: 'mudra',
    description:
      'The gesture of meditation: both hands rest in the lap, palms up, the right hand on the left. Some traditions (notably Buddhist) raise the thumbs so their tips touch; that variant is not built in. You can shape the thumbs yourself.',
    distinguish: 'Both hands open and resting palms up, in contrast to Anjali’s palms pressed together upright.',
    hands: 'both',
    intendedHand: 'both',
    placementNote: 'Arm placement rests the hands on the lap of a cross-legged seat, such as the Easy seat preset.',
    shape: LAP_SHAPE,
    // Solved on each body against its mesh: palms up, the right hand resting on the left, no part of
    // either hand inside the other, the belly or the legs (seated and standing).
    arm: arm({ x: 17, y: 4, z: -100 }, { x: -29, y: 74 }, { x: -30, y: -25, z: 32 }),
    armRight: arm({ x: -4, y: 25, z: -100 }, { x: -27, y: 83 }, { x: -41, y: -25, z: 49 }),
    bodies: {
      'ubc-female': {
        arm: arm({ x: 29, y: 4, z: -88 }, { x: -45, y: 65 }, { x: -38, y: -4, z: 43 }),
        armRight: arm({ x: 37, y: 8, z: -78 }, { x: -54, y: 81 }, { x: -44, y: 5, z: 18 }),
      },
    },
    sources: [SRC.wikiMudra, SRC.lionsRoar, SRC.tricycle],
  },
  {
    id: 'vitarka',
    name: 'Vitarka',
    sanskrit: 'vitarka-mudrā · वितर्क मुद्रा',
    group: 'mudra',
    description:
      'The gesture of discussion and teaching: the thumb and index fingertips join in a circle, the other fingers extended, with the hand raised to chest height and the palm facing outwards.',
    distinguish:
      'Like Abhaya, the hand is raised with the palm out, but the thumb and index finger form a circle. It is easily confused with Varada in images where the hand is lowered. The finger circle is the same as Chin / Jnana, which rest on the knee instead.',
    hands: 'one',
    intendedHand: 'right',
    shape: CIRCLE_MALE,
    arm: arm({ x: -21, y: 18, z: -73 }, { x: 50, y: 115 }, { x: 25, y: 13, z: -59 }),
    bodies: { 'ubc-female': { shape: CIRCLE_FEMALE } },
    contacts: [{ kind: 'tips', a: 'thumb', b: 'index' }],
    sources: [SRC.lionsRoar, SRC.tricycle, SRC.wikiMudra],
  },

  // Classical dance hastas (Abhinaya Darpana).
  ...hastaDefinitions(RAISED_ARM),

  // Basic hand shapes (not mudras): starting points for custom hands.
  {
    id: 'cupped',
    name: 'Cupped',
    group: 'basic',
    description:
      'Open hand, palm slightly hollowed, for carrying a kapala, kalasha or flame on the palm. Its arm placement turns the palm up: elbow at the side, forearm forward.',
    hands: 'one',
    intendedHand: 'either',
    shape: CUP_SHAPE,
    // Solved on both bodies: forearm forward, palm facing straight up, wrist straight.
    arm: arm({ x: -32, y: 27, z: -80 }, { x: -90, y: 91 }, { x: -8, y: 0, z: -8 }),
    sources: [],
  },
  { id: 'relaxed', name: 'Relaxed', group: 'basic', description: 'Fingers softly curled, thumb resting beside the index finger.', hands: 'one', intendedHand: 'either', shape: RELAXED_SHAPE, sources: [] },
  { id: 'flat', name: 'Flat', group: 'basic', description: 'Palm flat, fingers together, thumb along the index finger.', hands: 'one', intendedHand: 'either', shape: FLAT_SHAPE, sources: [] },
  { id: 'point', name: 'Pointing', group: 'basic', description: 'Index finger pointing straight out, the other fingers closed, the thumb over them (the dance hasta Suchi).', hands: 'one', intendedHand: 'either', shape: POINT_SHAPE, sources: [] },
  { id: 'fist', name: 'Fist', group: 'basic', description: 'Closed fist, thumb wrapped across the index and middle fingers.', hands: 'one', intendedHand: 'either', shape: FIST_SHAPE, sources: [] },
  {
    id: 'grip',
    name: 'Grip',
    group: 'basic',
    description:
      'Fingers wrapped around a shaft of a few centimetres (trishul, gada, lotus stem). Its arm placement holds a staff upright: elbow at the side, forearm forward, thumb on top.',
    hands: 'one',
    intendedHand: 'either',
    shape: GRIP_SHAPE,
    // Solved on both bodies: forearm forward and level, the held shaft vertical, wrist straight.
    arm: arm({ x: -53, y: 45, z: -80 }, { x: -6, y: 88 }, { x: 0, y: -7, z: 0 }),
    bodies: { 'ubc-female': { shape: GRIP_SHAPES['ubc-female']! } },
    sources: [],
  },
];

export const MUDRA_MAP: ReadonlyMap<string, MudraDefinition> = new Map(MUDRAS.map((m) => [m.id, m]));

/** The mudra's shape and placements for a body (per-body overrides merged). */
export function mudraVariant(mudra: MudraDefinition, bodyModelId: string): Required<Pick<MudraVariant, 'shape'>> & MudraVariant {
  const o = mudra.bodies?.[bodyModelId] ?? {};
  return {
    shape: o.shape ?? mudra.shape,
    arm: o.arm ?? mudra.arm,
    armRight: o.armRight ?? mudra.armRight,
    shapeRight: o.shapeRight ?? mudra.shapeRight,
  };
}
