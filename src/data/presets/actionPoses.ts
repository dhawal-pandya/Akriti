import type { Contact } from '../../types/contact';
import type { LinkGoal, LinkReach } from '../../types/link';
import type { JointRotation, Pose, Vec3 } from '../../types/pose';
import { ARROW_REST } from './handShapes';
import { BOULDER, PEAK, SLAB } from '../assets/rocks';

/**
 * Action poses (Phase 6.5): fights, leaps, archery, falls. Each is written as
 * TARGETS, not angles: where each wrist goes (a direction from the shoulder
 * and how far it reaches), which way the elbow points, which way a weapon's
 * blade or shaft points, which point of a held weapon a second hand grips.
 * The torso, head and legs are written as angles. `actionPoses.generate.test.ts`
 * solves the targets on every bundled body's real mesh and stores the
 * joints in `actionPoses.data.ts`; the same test checks that the stored
 * poses still meet their targets.
 *
 * Directions are in figure axes: +X the figure's left, +Y up, +Z the way the
 * figure faces (towards an opponent in front). The right side is −X. *
 * Legs: a planted foot lies flat when its point/flex angle is about the
 * thigh's swing minus the knee's bend, and the foot only flexes to −30°, so a
 * leg reaching back keeps its knee nearly straight.
 */

export type Side = 'L' | 'R';

/** An arm placed by targets (figure axes: +X figure's left, +Y up, +Z front). */
export interface ArmTarget {
  side: Side;
  /** Direction from the shoulder to the wrist. */
  toward: Vec3;
  /** Shoulder-to-wrist distance as a fraction of the arm's length (1 = straight). */
  reach: number;
  /** Which way the elbow points (optional). */
  elbow?: Vec3;
  /** Which way the held item's main axis points (blade, shaft; its +Y). */
  item?: Vec3;
  /** For flat items (a shield's face, a bow's back): which way the item's +Z faces. */
  itemFace?: Vec3;
  /** Which way the palm faces (empty hands). */
  palm?: Vec3;
  /** Which way the fingers point (empty hands, with `palm`): turns the hand about its palm, e.g. Abhaya's fingers up. */
  fingers?: Vec3;
  /** Wrist flex (+) or extension (−) to hold, in degrees: a drooping or bent-back hand. */
  flex?: number;
}

/** A hand gripping an item held in the other hand (two-handed weapons, drawing a bowstring, a rock lifted in both hands). */
export interface SecondHand {
  side: Side;
  /**
   * The holding hand and the point of its item, in the item's frame (metres); for a hand braced on
   * a flat face, the face's outward `normal` there.
   */
  on: { side: Side; at: Vec3; normal?: Vec3 };
  /**
   * How it takes it: a fist round a shaft (default); `draw`, the string hooked in the fingers (the
   * drawing hand); `log`, the palm under a great trunk (an uprooted tree overhead); `brace`, the
   * open hand flat on a rock's face.
   */
  hold?: 'draw' | 'log' | 'brace';
  elbow?: Vec3;
}

/**
 * A contact within the figure, solved after the arms: e.g. a drawn arrow's
 * nock at the cheek. The reaching arm (or leg) moves; the targets of that
 * arm only start it.
 */
export interface Anchor {
  reach: LinkReach;
  goal: LinkGoal;
  gap?: number;
  /**
   * The gap straight out from the skin (along the goal's direction), so the reaching part goes to
   * one point. Without it the gap is a distance in any direction: anywhere on a sphere round the
   * goal, wherever the arm happens to meet it first.
   */
  along?: boolean;
}

type R = Partial<JointRotation>;
const r = ({ x = 0, y = 0, z = 0 }: R): JointRotation => ({ x, y, z });

export interface ActionSpec {
  id: string;
  /** Library category. Default `action`. */
  category?: 'action' | 'together' | 'deity';
  name: string;
  description: string;
  note?: string;
  /** What the hands hold (added to empty hands when the pose is applied). */
  holds: { side: Side; assetId: string }[];
  /** How the hands hold it: one hand, or both on one weapon. */
  grip: 'one' | 'two' | 'none';
  /** Torso, head and legs. */
  body: Pose;
  /** Shape of empty hands. Default fist. */
  emptyHands?: 'fist' | 'relaxed' | 'flat' | 'claw';
  /** A hasta (`hastas.ts` id) for an empty hand, in place of `emptyHands`: e.g. Katakamukha holding a flower. */
  hastas?: Partial<Record<Side, string>>;
  /** Hips offset X and Z (m); the height is measured. */
  hips?: [number, number];
  /** Airborne: the lowest point this far above the floor (m). */
  airborne?: number;
  arms: ArmTarget[];
  /** Contacts within the figure, solved after the arms and before the second hands. */
  anchors?: Anchor[];
  second?: SecondHand[];
  /** What must touch (planted feet, a knee on the floor). */
  contacts?: Contact[];
  /**
   * Solved on this body type (`bodyTypes.ts`) rather than the stock build: a
   * lying dwarf's reach and the height of his hips differ from a man's.
   */
  type?: string;
  /**
   * Aims what one hand holds (a drawn arrow: the item's +Z) this many degrees above level, exactly:
   * after solving, the chest bends sideways until it does, carrying the arms, head and item as one
   * piece, so the nock stays at the ear and the hand on the string. The arm solve alone lands within
   * a few degrees; across a battlefield that misses by a body's width. The figure's turn in the scene
   * does the same across.
   */
  aim?: { side: Side; pitch: number };
}

const flat = (...sides: Side[]): Contact[] => sides.map((side) => ({ kind: 'foot-flat', side }));

/** Full draw: the arrow's nock at the right side of the face, so the arrow runs beside it, never through the neck. */
const NOCK_AT_CHEEK: Anchor = {
  reach: { kind: 'item', side: 'L', point: 'nock' },
  goal: { kind: 'skin', joint: 'head', dir: [-0.7, -0.3, 0.65] },
  gap: 0.012,
};

/**
 * Drawn to the ear (*ākarṇa*): the nock past the cheek, by the right ear. Held 8.5 cm off the skin,
 * so the fletching (1.2 cm each side of the shaft), the string and the drawing hand clear the jaw, a
 * full beard and the neck (measured: the string 4.5 cm from the head, the hand 3.4 cm).
 */
const NOCK_AT_EAR: Anchor = {
  reach: { kind: 'item', side: 'L', point: 'nock' },
  goal: { kind: 'skin', joint: 'head', dir: [-0.95, 0.3, 0] },
  gap: 0.11,
  along: true,
};

/**
 * A fist on the waist (hands on hips): the palm's centre, inside the curled fingers, held 4 cm out
 * from the flank just above the hip bone and a little behind the side, so the fingers rest on it.
 */
const FIST_ON_WAIST = (side: Side): Anchor => ({
  reach: { kind: 'palm', side },
  goal: { kind: 'skin', joint: 'spine1', dir: [side === 'L' ? 1 : -1, -0.1, -0.25] },
  gap: 0.04,
  along: true,
});

/** Standing on the left leg, the right foot raised in front to rest on something low (a fallen foe). */
const FOOT_RAISED: Pose = {
  'thigh.R': r({ x: 48, z: 6 }),
  'shin.R': r({ x: 58 }),
  'foot.R': r({ x: -6 }),
  'thigh.L': r({ x: -4, z: 4 }),
  'shin.L': r({ x: 4 }),
};

/** Mid-stride (as everyday.walking): left leg forward, right toes pushing off. */
const STRIDE: Pose = {
  pelvis: r({ y: -5 }),
  'thigh.L': r({ x: 22, y: 2, z: 1 }),
  'thigh.R': r({ x: -15, y: -2, z: 2 }),
  'shin.L': r({ x: -2 }),
  'shin.R': r({ x: 17 }),
  'foot.L': r({ x: 6, y: 1, z: 5 }),
  'foot.R': r({ x: -3, y: -3, z: 2 }),
  'toes.R': r({ x: -26 }),
};

/** Upright on both knees (as everyday.kneeling). */
const KNEELING: Pose = {
  'shin.L': r({ x: 84 }),
  'shin.R': r({ x: 84 }),
  'foot.L': r({ x: 55 }),
  'foot.R': r({ x: 55 }),
  'toes.L': r({ x: 34 }),
  'toes.R': r({ x: 34 }),
};

export const ACTION_SPECS: ActionSpec[] = [
  {
    id: 'action.sword-guard',
    name: 'Sword guard',
    description: 'Right foot leading, knees bent, sword held out in front with the point raised towards the opponent’s face; the free hand guards the chest.',
    holds: [{ side: 'R', assetId: 'sword' }],
    grip: 'one',
    body: {
      pelvis: r({ y: 28 }),
      spine1: r({ x: 6, y: -4 }),
      spine2: r({ x: 4, y: -4 }),
      neck: r({ y: -10 }),
      head: r({ x: 4, y: -10 }),
      'thigh.R': r({ x: 38, y: -8, z: 4 }),
      'shin.R': r({ x: 42 }),
      'foot.R': r({ x: 8 }),
      'thigh.L': r({ x: -8, y: 24, z: 10 }),
      'shin.L': r({ x: 18 }),
      'foot.L': r({ x: -24 }),
    },
    arms: [
      { side: 'R', toward: [-0.2, -0.25, 1], reach: 0.8, elbow: [-0.3, -1, 0], item: [0, 0.45, 1] },
      { side: 'L', toward: [-0.45, -0.35, 1], reach: 0.5, elbow: [0.4, -1, 0], palm: [-1, 0, 0.2] },
    ],
    contacts: flat('L', 'R'),
  },
  {
    id: 'action.bow-draw',
    name: 'Bow draw',
    description: 'Side-on to the target, bow arm straight, the string drawn to the cheek with the arrow nocked, the drawing elbow level and behind.',
    holds: [{ side: 'L', assetId: 'bow-drawn' }],
    grip: 'two',
    body: {
      pelvis: r({ y: -72 }),
      spine2: r({ y: -6 }),
      spine3: r({ y: -4 }),
      neck: r({ y: 38 }),
      head: r({ x: 4, y: 40 }),
      'thigh.L': r({ z: 9 }),
      'thigh.R': r({ z: 9 }),
    },
    arms: [{ side: 'L', toward: [-0.12, 0.19, 1], reach: 0.84, item: [0, 1, 0.08], itemFace: [0, 0, 1] }],
    anchors: [NOCK_AT_CHEEK],
    second: [{ side: 'R', on: { side: 'L', at: [ARROW_REST[0], ARROW_REST[1], -0.62] }, hold: 'draw', elbow: [-0.25, 0.15, -1] }],
    contacts: flat('L', 'R'),
  },
  {
    id: 'action.leaping-strike',
    name: 'Leaping strike',
    description: 'In mid-air, the sword raised high behind the head for a downward cut, the free arm thrust forward, the lead knee drawn up and the rear leg trailing.',
    holds: [{ side: 'R', assetId: 'sword' }],
    grip: 'one',
    emptyHands: 'flat',
    airborne: 0.35,
    body: {
      pelvis: r({ x: 4, y: 12 }),
      spine1: r({ x: -6 }),
      spine2: r({ x: -6, y: -4 }),
      spine3: r({ x: -4, y: -4 }),
      neck: r({ x: 4, y: -6 }),
      head: r({ x: 6 }),
      'thigh.L': r({ x: 78, z: 6 }),
      'shin.L': r({ x: 84 }),
      'foot.L': r({ x: 30 }),
      'thigh.R': r({ x: -22, z: 4 }),
      'shin.R': r({ x: 72 }),
      'foot.R': r({ x: 40 }),
    },
    arms: [
      { side: 'R', toward: [-0.2, 1, -0.3], reach: 0.82, elbow: [-1, -0.1, 0.1], item: [0, 0.35, -1] },
      { side: 'L', toward: [0.25, 0.25, 1], reach: 0.95, palm: [0, 0, 1] },
    ],
  },
  {
    id: 'action.flying-kick',
    name: 'Flying kick',
    description: 'In mid-air, the right leg driven straight out at chest height, the left leg tucked under, the torso leaning back, fists guarding.',
    holds: [],
    grip: 'none',
    airborne: 0.45,
    body: {
      pelvis: r({ x: -12 }),
      spine1: r({ x: -6 }),
      spine2: r({ x: -4 }),
      neck: r({ x: 10 }),
      head: r({ x: 8 }),
      'thigh.R': r({ x: 88 }),
      'shin.R': r({ x: 0 }),
      'foot.R': r({ x: -20 }),
      'thigh.L': r({ x: 82, z: 6 }),
      'shin.L': r({ x: 125 }),
      'foot.L': r({ x: 35 }),
    },
    arms: [
      { side: 'L', toward: [-0.15, 0.15, 1], reach: 0.5, elbow: [0.2, -1, 0] },
      { side: 'R', toward: [-0.35, -0.55, 0.45], reach: 0.55, elbow: [-0.2, -0.3, -1] },
    ],
  },
  {
    id: 'action.overhead-swing',
    name: 'Mace raised',
    description: 'Weight on the back foot, both hands on the gada raised over the right shoulder, ready to bring it down.',
    holds: [{ side: 'R', assetId: 'gada' }],
    grip: 'two',
    body: {
      pelvis: r({ y: -14 }),
      spine1: r({ x: -4, y: -8 }),
      spine2: r({ x: -4, y: -8 }),
      spine3: r({ y: -4 }),
      neck: r({ y: 14 }),
      head: r({ x: 4, y: 12 }),
      'thigh.L': r({ x: 26, y: 6, z: 8 }),
      'shin.L': r({ x: 16 }),
      'foot.L': r({ x: 10 }),
      'thigh.R': r({ x: -12, y: -14, z: 8 }),
      'shin.R': r({ x: 8 }),
      'foot.R': r({ x: -20 }),
    },
    arms: [{ side: 'R', toward: [-0.5, 0.88, -0.05], reach: 0.74, elbow: [-0.85, -0.45, 0.25], item: [0.15, 0.55, -1] }],
    second: [{ side: 'L', on: { side: 'R', at: [0, -0.1, 0] }, elbow: [0.4, -1, 0.4] }],
    contacts: flat('L', 'R'),
  },
  {
    id: 'action.mace-swing',
    name: 'Mace swing',
    description: 'Mid-swing: the gada sweeping across at shoulder height in both hands, the torso turned into the blow, feet wide.',
    holds: [{ side: 'R', assetId: 'gada' }],
    grip: 'two',
    body: {
      pelvis: r({ y: 10 }),
      spine1: r({ x: 6, y: 6 }),
      spine2: r({ x: 4, y: 6 }),
      spine3: r({ y: 6 }),
      neck: r({ y: -14 }),
      head: r({ y: -12 }),
      'thigh.L': r({ x: 16, y: 14, z: 16 }),
      'shin.L': r({ x: 22 }),
      'foot.L': r({ x: -6 }),
      'thigh.R': r({ x: -8, y: -10, z: 14 }),
      'shin.R': r({ x: 14 }),
      'foot.R': r({ x: -22 }),
    },
    arms: [{ side: 'R', toward: [0.28, -0.15, 1], reach: 0.56, elbow: [-0.3, -1, 0], item: [1, 0.15, 0.45] }],
    second: [{ side: 'L', on: { side: 'R', at: [0, 0.11, 0] }, elbow: [0.3, -1, 0] }],
    contacts: flat('L', 'R'),
  },
  {
    id: 'action.thrust',
    name: 'Spear thrust',
    description: 'A deep lunge on the left leg, both hands driving the spear straight ahead, the rear hand at the hip and the lead hand forward on the shaft.',
    holds: [{ side: 'R', assetId: 'spear' }],
    grip: 'two',
    body: {
      pelvis: r({ y: -30 }),
      spine1: r({ x: 12 }),
      spine2: r({ x: 8 }),
      neck: r({ x: -10, y: 14 }),
      head: r({ x: -6, y: 14 }),
      'thigh.L': r({ x: 72, y: 6, z: 6 }),
      'shin.L': r({ x: 76 }),
      'foot.L': r({ x: -4 }),
      'thigh.R': r({ x: -26, y: -12, z: 6 }),
      'shin.R': r({ x: 4 }),
      'foot.R': r({ x: -30 }),
    },
    arms: [{ side: 'R', toward: [-0.1, -0.7, 0.6], reach: 0.75, elbow: [-0.3, -0.2, -1], item: [0, -0.06, 1] }],
    second: [{ side: 'L', on: { side: 'R', at: [0, 0.24, 0] }, elbow: [0.2, -1, 0] }],
    contacts: flat('L'),
  },
  {
    id: 'action.shield-block',
    name: 'Shield block',
    description: 'Crouched behind the shield raised before the face, the sword drawn back low at the hip, ready to answer.',
    holds: [
      { side: 'L', assetId: 'shield' },
      { side: 'R', assetId: 'sword' },
    ],
    grip: 'one',
    body: {
      pelvis: r({ y: -10 }),
      spine1: r({ x: 12 }),
      spine2: r({ x: 8 }),
      neck: r({ x: -6 }),
      head: r({ x: -2, y: 6 }),
      'thigh.L': r({ x: 40, y: 6, z: 8 }),
      'shin.L': r({ x: 52 }),
      'foot.L': r({ x: -12 }),
      'thigh.R': r({ x: 6, y: -16, z: 10 }),
      'shin.R': r({ x: 32 }),
      'foot.R': r({ x: -26 }),
    },
    arms: [
      { side: 'L', toward: [-0.15, 0.2, 1], reach: 0.55, elbow: [0.7, -1, 0], itemFace: [-0.1, 0.1, 1] },
      { side: 'R', toward: [-0.35, -0.6, -0.15], reach: 0.72, elbow: [-0.3, 0, -1], item: [-0.5, 0.35, 1] },
    ],
    contacts: flat('L', 'R'),
  },
  {
    id: 'action.two-handed-ready',
    name: 'Trident ready',
    description: 'Knees soft, the trishul held across the body in both hands, the lower hand at the right hip, the head angled up and forward.',
    holds: [{ side: 'R', assetId: 'trishul' }],
    grip: 'two',
    body: {
      pelvis: r({ y: -10 }),
      spine1: r({ x: 4 }),
      spine2: r({ x: 2 }),
      head: r({ y: 8 }),
      'thigh.L': r({ x: 20, y: 8, z: 6 }),
      'shin.L': r({ x: 18 }),
      'foot.L': r({ x: 2 }),
      'thigh.R': r({ x: -6, y: -12, z: 8 }),
      'shin.R': r({ x: 12 }),
      'foot.R': r({ x: -18 }),
    },
    arms: [{ side: 'R', toward: [-0.25, -0.65, 0.55], reach: 0.72, elbow: [-0.6, -0.4, -0.6], item: [0.45, 0.8, 0.45] }],
    second: [{ side: 'L', on: { side: 'R', at: [0, 0.42, 0] }, elbow: [0.4, -1, 0] }],
    contacts: flat('L', 'R'),
  },
  {
    id: 'action.staff-block',
    name: 'Trident block',
    description: 'Braced low with the left foot forward, the trishul held level above the head in both hands, hands wide, to take a blow from above.',
    holds: [{ side: 'R', assetId: 'trishul' }],
    grip: 'two',
    body: {
      pelvis: r({ y: -10 }),
      spine1: r({ x: 2, y: 4 }),
      spine2: r({ x: 2, y: 4 }),
      neck: r({ x: -14, y: 2 }),
      head: r({ x: -10 }),
      'thigh.L': r({ x: 36, y: -6, z: 6 }),
      'shin.L': r({ x: 40 }),
      'foot.L': r({ x: 6 }),
      'thigh.R': r({ x: -10, y: 18, z: 10 }),
      'shin.R': r({ x: 16 }),
      'foot.R': r({ x: -24 }),
    },
    arms: [{ side: 'R', toward: [-0.18, 0.88, 0.42], reach: 0.8, elbow: [-1, 0, -0.15], item: [1, 0.06, 0.05] }],
    second: [{ side: 'L', on: { side: 'R', at: [0, 0.5, 0] }, elbow: [1, 0, -0.15] }],
    contacts: flat('L', 'R'),
  },
  {
    id: 'action.dodge',
    name: 'Dodge',
    description: 'Ducking aside: the weight dropped onto the bent right leg, the left leg stretched out, the body leaning away, the left forearm raised to cover the head.',
    holds: [],
    grip: 'none',
    emptyHands: 'relaxed',
    body: {
      pelvis: r({ z: -8, y: 6 }),
      spine1: r({ x: 8, z: -10 }),
      spine2: r({ x: 6, z: -8 }),
      spine3: r({ z: -4 }),
      neck: r({ z: 10 }),
      head: r({ x: 4, z: 10, y: 10 }),
      'thigh.R': r({ x: 34, y: -10, z: 14 }),
      'shin.R': r({ x: 62 }),
      'foot.R': r({ x: -26 }),
      'thigh.L': r({ x: 6, z: 36 }),
      'shin.L': r({ x: 4 }),
      'foot.L': r({ x: 2 }),
    },
    arms: [
      { side: 'L', toward: [-0.15, 0.55, 0.8], reach: 0.42, elbow: [0.6, -0.1, 0.5] },
      { side: 'R', toward: [-1, -0.35, 0.25], reach: 0.95, palm: [0, -1, 0] },
    ],
    contacts: flat('R'),
  },
  {
    id: 'action.recoil',
    name: 'Recoil',
    description: 'Struck and thrown back: the chest and head arched back, one leg lifting forward, the arms flung out, still on one foot.',
    holds: [],
    grip: 'none',
    emptyHands: 'relaxed',
    body: {
      pelvis: r({ x: -6 }),
      spine1: r({ x: -12, y: 4 }),
      spine2: r({ x: -12 }),
      spine3: r({ x: -8 }),
      neck: r({ x: -14 }),
      head: r({ x: -12, y: 10 }),
      'thigh.L': r({ x: 42, z: 6 }),
      'shin.L': r({ x: 36 }),
      'foot.L': r({ x: 30 }),
      'thigh.R': r({ x: -8, z: 4 }),
      'shin.R': r({ x: 18 }),
      'foot.R': r({ x: -26 }),
    },
    arms: [
      { side: 'L', toward: [0.55, 0.85, -0.25], reach: 0.95, palm: [0, 0, 1] },
      { side: 'R', toward: [-0.85, 0.15, 0.55], reach: 0.95, palm: [0, 0, 1] },
    ],
    contacts: flat('R'),
  },
  {
    id: 'action.kneeling-archer',
    name: 'Kneeling archer',
    description: 'Down on the right knee, the left foot planted forward, the bow at full draw towards the target ahead.',
    holds: [{ side: 'L', assetId: 'bow-drawn' }],
    grip: 'two',
    body: {
      pelvis: r({ y: -38 }),
      spine1: r({ x: 4, y: -12 }),
      spine2: r({ y: -12 }),
      spine3: r({ y: -8 }),
      neck: r({ y: 38 }),
      head: r({ x: 4, y: 36 }),
      // As the one-knee kneel (everyday.kneeling-one-knee), measured on both bodies.
      'thigh.L': r({ x: 100, y: -4, z: 3 }),
      'shin.L': r({ x: 96 }),
      'foot.L': r({ x: 2, y: -6, z: 2 }),
      'thigh.R': r({ x: -7, z: 1 }),
      'shin.R': r({ x: 94 }),
      'foot.R': r({ x: 1, y: 1, z: -3 }),
      'toes.R': r({ x: 1 }),
    },
    arms: [{ side: 'L', toward: [0, 0.04, 1], reach: 0.97, item: [0, 1, 0.08], itemFace: [0, 0, 1] }],
    anchors: [NOCK_AT_CHEEK],
    second: [{ side: 'R', on: { side: 'L', at: [ARROW_REST[0], ARROW_REST[1], -0.62] }, hold: 'draw', elbow: [-0.25, 0.15, -1] }],
    contacts: [...flat('L'), { kind: 'knee-down', side: 'R' }],
  },
  {
    id: 'action.fallen',
    name: 'Fallen',
    description: 'Thrown down on the back, one knee raised, one arm flung out to the side and the other above the head, the head turned aside.',
    holds: [],
    grip: 'none',
    emptyHands: 'relaxed',
    body: {
      pelvis: r({ x: -88 }),
      spine1: r({ x: -4 }),
      spine2: r({ x: -2 }),
      neck: r({ y: 20 }),
      head: r({ y: 26 }),
      'thigh.L': r({ x: 58, z: 6 }),
      'shin.L': r({ x: 100 }),
      'foot.L': r({ x: 10 }),
      'thigh.R': r({ x: 6, z: 4 }),
      'shin.R': r({ x: 6 }),
      'foot.R': r({ x: 20 }),
    },
    arms: [
      { side: 'R', toward: [-1, -0.08, 0.15], reach: 0.95, palm: [0, 1, 0] },
      { side: 'L', toward: [0.5, -0.08, -1], reach: 0.95, palm: [0, 1, 0] },
    ],
  },
  {
    id: 'action.leaping-blow',
    name: 'Leaping blow',
    description: 'At the end of a leap, still in the air, the sword brought down in front onto the opponent, the free arm swung back for balance, the lead knee drawn up.',
    holds: [{ side: 'R', assetId: 'sword' }],
    grip: 'one',
    emptyHands: 'flat',
    airborne: 0.25,
    body: {
      pelvis: r({ x: 10, y: 10 }),
      spine1: r({ x: 10 }),
      spine2: r({ x: 8, y: -4 }),
      spine3: r({ x: 4, y: -4 }),
      neck: r({ x: -8, y: -4 }),
      head: r({ x: -4 }),
      'thigh.L': r({ x: 70, z: 6 }),
      'shin.L': r({ x: 80 }),
      'foot.L': r({ x: 25 }),
      'thigh.R': r({ x: -25, z: 4 }),
      'shin.R': r({ x: 70 }),
      'foot.R': r({ x: 35 }),
    },
    arms: [
      { side: 'R', toward: [-0.15, 0.1, 1], reach: 0.9, elbow: [-0.4, -1, 0], item: [0, -0.35, 1] },
      { side: 'L', toward: [0.6, 0.1, -0.8], reach: 0.9, elbow: [0, -1, 0], palm: [0, -1, 0] },
    ],
  },
  {
    id: 'action.shield-high',
    name: 'Shield raised',
    description: 'Braced low with the left foot forward, the shield raised above the head to take a blow from above, the sword held low and back, ready to answer.',
    holds: [
      { side: 'L', assetId: 'shield' },
      { side: 'R', assetId: 'sword' },
    ],
    grip: 'one',
    body: {
      pelvis: r({ y: -24 }),
      spine1: r({ x: 4, y: 6 }),
      spine2: r({ x: 2, y: 6 }),
      neck: r({ x: -14, y: 8 }),
      head: r({ x: -10, y: 6 }),
      'thigh.L': r({ x: 38, y: -8, z: 4 }),
      'shin.L': r({ x: 42 }),
      'foot.L': r({ x: 8 }),
      'thigh.R': r({ x: -8, y: 24, z: 10 }),
      'shin.R': r({ x: 18 }),
      'foot.R': r({ x: -24 }),
    },
    arms: [
      { side: 'L', toward: [0.15, 0.85, 0.5], reach: 0.75, elbow: [1, 0.2, 0], itemFace: [0, 0.75, 0.65] },
      { side: 'R', toward: [-0.45, -0.75, -0.1], reach: 0.85, elbow: [-0.3, 0, -1], item: [-0.3, 0.3, 1] },
    ],
    contacts: flat('L', 'R'),
  },
  {
    id: 'action.victory',
    name: 'Victory, foot on the foe',
    description: 'Standing tall on the left leg, the right foot raised to rest on a fallen foe, the trishul held high in the right hand, the left fist on the hip.',
    holds: [{ side: 'R', assetId: 'trishul' }],
    grip: 'one',
    body: {
      pelvis: r({ y: -6 }),
      spine1: r({ x: -2 }),
      spine2: r({ x: -2 }),
      neck: r({ x: 4 }),
      head: r({ x: 6 }),
      ...FOOT_RAISED,
    },
    arms: [
      { side: 'R', toward: [-0.35, 0.9, 0.15], reach: 0.92, elbow: [-1, 0, -0.2], item: [0, 1, 0.05] },
      { side: 'L', toward: [0.35, -0.75, -0.2], reach: 0.55, elbow: [1, 0.5, -0.6] },
    ],
    contacts: flat('L'),
  },
  {
    id: 'action.pierce',
    name: 'Piercing downwards',
    description: 'The right foot raised onto a fallen foe, the trishul driven down into him with the right hand, the left arm thrown out to the side.',
    note: 'Modelled on the Mahishasuramardini stance; see the scene “Durga and Mahishasura” for sources.',
    holds: [{ side: 'R', assetId: 'trishul' }],
    grip: 'one',
    emptyHands: 'flat',
    body: {
      pelvis: r({ y: -6 }),
      spine1: r({ x: 8 }),
      spine2: r({ x: 6 }),
      neck: r({ x: 8 }),
      head: r({ x: 10 }),
      ...FOOT_RAISED,
    },
    arms: [
      { side: 'R', toward: [-0.2, -0.2, 1], reach: 0.85, elbow: [-1, 0.2, 0], item: [0, -0.75, 0.66] },
      { side: 'L', toward: [1, 0.15, 0.2], reach: 0.95, palm: [0, 0, 1] },
    ],
    contacts: flat('L'),
  },
  {
    id: 'together.bless',
    category: 'together',
    name: 'Blessing (ashirwad)',
    description: 'Standing, leaning a little forward, the right palm held out flat and low as if resting on the head of someone bowing; the left arm relaxed.',
    holds: [],
    grip: 'none',
    emptyHands: 'relaxed',
    body: {
      spine1: r({ x: 6 }),
      spine2: r({ x: 4 }),
      neck: r({ x: 14 }),
      head: r({ x: 10 }),
      'thigh.L': r({ z: 3 }),
      'thigh.R': r({ z: 3 }),
    },
    arms: [
      { side: 'R', toward: [0.05, -0.15, 1], reach: 0.85, elbow: [-1, -0.3, 0], palm: [0, -1, 0.1] },
      { side: 'L', toward: [0.12, -1, 0.05], reach: 0.96, palm: [-1, 0, 0] },
    ],
    contacts: flat('L', 'R'),
  },
  {
    id: 'together.kneel-anjali',
    category: 'together',
    name: 'Kneeling with folded hands',
    description: 'On both knees, the head bowed and the palms pressed together before the chest, as when receiving a blessing.',
    holds: [],
    grip: 'none',
    emptyHands: 'flat',
    body: {
      spine1: r({ x: 10 }),
      spine2: r({ x: 8 }),
      spine3: r({ x: 4 }),
      neck: r({ x: 22 }),
      head: r({ x: 12 }),
      ...KNEELING,
    },
    arms: [
      { side: 'R', toward: [0.6, -0.5, 0.8], reach: 0.55, elbow: [-0.3, -1, 0], palm: [1, 0, 0] },
      { side: 'L', toward: [-0.6, -0.5, 0.8], reach: 0.55, elbow: [0.3, -1, 0], palm: [-1, 0, 0] },
    ],
    contacts: [{ kind: 'palms' }, { kind: 'knee-down', side: 'L' }, { kind: 'knee-down', side: 'R' }],
  },
  {
    id: 'together.bow-anjali',
    category: 'together',
    name: 'Bowing with folded hands',
    description: 'Standing and bowing forward from the hips, the head lowered and the palms pressed together before the chest, as when receiving a blessing.',
    holds: [],
    grip: 'none',
    emptyHands: 'flat',
    body: {
      // The pelvis tips forward and the thighs turn back by as much, so the legs stay upright.
      pelvis: r({ x: 28 }),
      spine1: r({ x: 8 }),
      spine2: r({ x: 6 }),
      spine3: r({ x: 2 }),
      neck: r({ x: 12 }),
      head: r({ x: 6 }),
      'thigh.L': r({ x: 28, z: 2 }),
      'thigh.R': r({ x: 28, z: 2 }),
    },
    arms: [
      { side: 'R', toward: [0.6, -0.7, 0.8], reach: 0.55, elbow: [-0.3, -1, 0], palm: [1, 0, 0] },
      { side: 'L', toward: [-0.6, -0.7, 0.8], reach: 0.55, elbow: [0.3, -1, 0], palm: [-1, 0, 0] },
    ],
    contacts: [{ kind: 'palms' }, ...flat('L', 'R')],
  },
  {
    id: 'together.pranam',
    category: 'together',
    name: 'Touching the feet (pranam)',
    description: 'On both knees and bowing low from the hips, both hands reaching forward to touch the feet of the person in front.',
    holds: [],
    grip: 'none',
    emptyHands: 'flat',
    body: {
      // The pelvis tips forward and the thighs turn back by as much, so the knees stay planted.
      pelvis: r({ x: 70 }),
      spine1: r({ x: 10 }),
      spine2: r({ x: 8 }),
      spine3: r({ x: 4 }),
      neck: r({ x: -16 }),
      head: r({ x: -6 }),
      ...KNEELING,
      'thigh.L': r({ x: 70, z: 3 }),
      'thigh.R': r({ x: 70, z: 3 }),
    },
    arms: [
      { side: 'R', toward: [0.1, -0.75, 0.65], reach: 0.95, palm: [0, -1, 0] },
      { side: 'L', toward: [-0.1, -0.75, 0.65], reach: 0.95, palm: [0, -1, 0] },
    ],
    contacts: [{ kind: 'knee-down', side: 'L' }, { kind: 'knee-down', side: 'R' }],
  },
  {
    id: 'together.hug',
    category: 'together',
    name: 'Embrace',
    description: 'Standing close, the right arm high round the other’s shoulders and the left low round the waist, the head turned to rest beside theirs.',
    holds: [],
    grip: 'none',
    emptyHands: 'relaxed',
    body: {
      spine1: r({ x: 4 }),
      spine2: r({ x: 4 }),
      neck: r({ x: 6, y: 28 }),
      head: r({ y: 18, z: -6 }),
      'thigh.L': r({ z: 2 }),
      'thigh.R': r({ x: 6, z: 2 }),
      'shin.R': r({ x: 8 }),
    },
    arms: [
      { side: 'R', toward: [0.45, 0.12, 1], reach: 0.72, elbow: [-1, 0.2, 0.4], palm: [0.3, 0, -1] },
      { side: 'L', toward: [-0.35, -0.8, 1], reach: 0.9, elbow: [1, -0.4, 0.3], palm: [-0.3, 0, -1] },
    ],
    contacts: flat('L', 'R'),
  },
  {
    id: 'together.feed',
    category: 'together',
    name: 'Feeding a sweet',
    description: 'Standing close, the right hand raised to the other’s mouth with a sweet on the fingertips, the left hand cupped beneath it.',
    holds: [{ side: 'R', assetId: 'laddu' }],
    grip: 'none',
    emptyHands: 'relaxed',
    body: {
      spine1: r({ x: 4 }),
      spine2: r({ x: 2 }),
      neck: r({ x: 6 }),
      head: r({ x: 4 }),
      'thigh.L': r({ z: 3 }),
      'thigh.R': r({ x: 8, z: 3 }),
      'shin.R': r({ x: 6 }),
    },
    arms: [
      { side: 'R', toward: [0.15, 0.25, 1], reach: 0.72, elbow: [-0.6, -1, 0], palm: [0.3, 0.2, 1] },
      { side: 'L', toward: [-0.25, -0.3, 1], reach: 0.6, elbow: [0.5, -1, 0], palm: [0, 1, 0] },
    ],
    contacts: flat('L', 'R'),
  },
  {
    id: 'together.shoulder-arm',
    category: 'together',
    name: 'Arm round a shoulder',
    description: 'Standing side by side, the left arm across the other’s back with the hand resting on their far shoulder, the head tilted towards them.',
    holds: [],
    grip: 'none',
    emptyHands: 'relaxed',
    body: {
      spine2: r({ z: 2 }),
      neck: r({ z: 6 }),
      head: r({ y: 6, z: 4 }),
      'thigh.L': r({ z: 3 }),
      'thigh.R': r({ z: 4 }),
    },
    arms: [
      { side: 'L', toward: [1, 0.12, -0.15], reach: 0.88, elbow: [0, -0.2, -1], palm: [0, -1, 0] },
      { side: 'R', toward: [-0.12, -1, 0.05], reach: 0.96, palm: [1, 0, 0] },
    ],
    contacts: flat('L', 'R'),
  },
  {
    id: 'together.waist-arm',
    category: 'together',
    name: 'Arm round a waist',
    description: 'Standing side by side, the right arm round the other’s waist with the hand on their far hip, the left hand loosely at the side.',
    holds: [],
    grip: 'none',
    emptyHands: 'relaxed',
    body: {
      spine2: r({ z: -2 }),
      neck: r({ z: -4 }),
      head: r({ y: -8 }),
      'thigh.L': r({ z: 4 }),
      'thigh.R': r({ z: 3 }),
    },
    arms: [
      { side: 'R', toward: [-1, -0.85, -0.25], reach: 0.97, elbow: [0, -0.3, -1], palm: [1, 0, 0] },
      { side: 'L', toward: [0.12, -1, 0.05], reach: 0.96, palm: [-1, 0, 0] },
    ],
    contacts: flat('L', 'R'),
  },
  {
    id: 'together.lead',
    category: 'together',
    name: 'Leading by the hand',
    description: 'Walking on ahead and looking back over the right shoulder, the right hand reaching back to hold the hand of someone following.',
    holds: [],
    grip: 'none',
    emptyHands: 'relaxed',
    body: {
      ...STRIDE,
      spine2: r({ x: 2, y: -12 }),
      spine3: r({ y: -12 }),
      neck: r({ y: -34 }),
      head: r({ x: -4, y: -28 }),
    },
    arms: [
      { side: 'R', toward: [-0.35, -0.45, -0.8], reach: 0.95, palm: [0, 0.2, -1] },
      { side: 'L', toward: [0.15, -1, 0.25], reach: 0.95, palm: [-1, 0, 0] },
    ],
    contacts: flat('L'),
  },
  {
    id: 'together.follow',
    category: 'together',
    name: 'Following, hand held',
    description: 'Walking a step behind, the left hand reaching forward to be led, the right arm swinging back.',
    holds: [],
    grip: 'none',
    emptyHands: 'relaxed',
    body: {
      ...STRIDE,
      spine2: r({ x: 2, y: 4 }),
      neck: r({ x: -4, y: 6 }),
      head: r({ x: -4 }),
    },
    arms: [
      { side: 'L', toward: [-0.05, -0.3, 1], reach: 0.95, palm: [0, 0, 1] },
      { side: 'R', toward: [-0.1, -1, -0.3], reach: 0.95, palm: [1, 0, 0] },
    ],
    contacts: flat('L'),
  },
  {
    id: 'together.back-to-back',
    category: 'together',
    name: 'Hands on hips, looking aside',
    description: 'Standing tall, leaning back a little, both fists on the hips with the elbows out, the head turned to look over the left shoulder — for standing back to back.',
    holds: [],
    grip: 'none',
    body: {
      spine1: r({ x: -4 }),
      spine2: r({ x: -2 }),
      neck: r({ y: 30 }),
      head: r({ x: -4, y: 22 }),
      'thigh.L': r({ z: 6 }),
      'thigh.R': r({ z: 6 }),
    },
    arms: [
      { side: 'R', toward: [-0.45, -0.8, -0.15], reach: 0.6, elbow: [-1, 0.6, -0.5] },
      { side: 'L', toward: [0.45, -0.8, -0.15], reach: 0.6, elbow: [1, 0.6, -0.5] },
    ],
    contacts: flat('L', 'R'),
  },
  {
    id: 'together.carry-shoulders',
    category: 'together',
    name: 'Carrying on the shoulders',
    description: 'Standing steady with the feet apart, both hands raised in front of the chest to hold the shins of a child sitting on the shoulders, the head held level.',
    holds: [],
    grip: 'none',
    emptyHands: 'relaxed',
    body: {
      spine1: r({ x: -2 }),
      neck: r({ x: 14 }),
      head: r({ x: -6 }),
      'thigh.L': r({ z: 6 }),
      'thigh.R': r({ z: 6 }),
    },
    arms: [
      { side: 'R', toward: [-0.4, 0.3, 0.85], reach: 0.5, elbow: [-0.8, -0.6, 0] },
      { side: 'L', toward: [0.4, 0.3, 0.85], reach: 0.5, elbow: [0.8, -0.6, 0] },
    ],
    contacts: flat('L', 'R'),
  },
  {
    id: 'together.ride-shoulders',
    category: 'together',
    name: 'Riding on the shoulders',
    description: 'Sitting astride, the thighs spread wide and the knees bent so the shins hang down in front, both hands resting forward — for a child on someone’s shoulders.',
    holds: [],
    grip: 'none',
    emptyHands: 'relaxed',
    body: {
      spine1: r({ x: 6 }),
      spine2: r({ x: 4 }),
      neck: r({ x: 4 }),
      'thigh.L': r({ x: 74, z: 24 }),
      'thigh.R': r({ x: 74, z: 24 }),
      'shin.L': r({ x: 48 }),
      'shin.R': r({ x: 48 }),
      'foot.L': r({ x: 25 }),
      'foot.R': r({ x: 25 }),
    },
    arms: [
      { side: 'R', toward: [-0.2, -0.15, 1], reach: 0.6, elbow: [-0.7, -0.7, 0] },
      { side: 'L', toward: [0.2, -0.15, 1], reach: 0.6, elbow: [0.7, -0.7, 0] },
    ],
  },
  {
    id: 'deity.nataraja',
    category: 'deity',
    name: 'Nataraja-inspired dance',
    description: 'Ananda tandava: on the bent right leg, the left leg raised high and swung across the body, its foot hanging before the right knee; the right hand in Abhaya, the left arm swept across the chest like an elephant’s trunk, pointing down to the raised foot. Add two arms behind for the damaru and the flame.',
    note: 'After the Chola bronzes of Shiva as Nataraja (10th–11th century, Chidambaram tradition), e.g. the Metropolitan Museum of Art, 1987.80.1. An approximation for reference, not a canonical depiction.',
    holds: [],
    grip: 'none',
    emptyHands: 'flat',
    body: {
      // The sway and twist of Cleveland 1930.331 (solved on both bodies, in torso lengths): the hips
      // pushed out to the left a quarter of a torso past the standing foot and turned, the left hip
      // forward; the spine turns back so the chest faces the front and leans back over the foot; the
      // head tilted to the right, about 15° off upright.
      pelvis: r({ y: -36, z: -20 }),
      spine1: r({ y: 11, z: 4 }),
      spine2: r({ y: 11, z: 5 }),
      spine3: r({ y: 11, z: 3 }),
      neck: r({ y: 2, z: -6 }),
      head: r({ z: -4 }),
      // Standing leg: bent and turned out, carrying the shifted hips back over the foot.
      'thigh.R': r({ x: 48, y: 40, z: 35 }),
      'shin.R': r({ x: 64 }),
      'foot.R': r({ x: -24 }),
      // Raised leg (measured off the bronze, relative to the shoulders): the thigh lifted level and swung
      // across, the knee in front of the right hip; the shin carries on down and out, the foot past the
      // standing leg at the height of its knee. Not higher: the Agamas call that Bhujanga-lalita, a
      // different dance (Gopinatha Rao, vol. 2, p. 227).
      'thigh.L': r({ x: 89, y: 31, z: -19 }),
      'shin.L': r({ x: 36 }),
      // The foot pointed, the toes down and out.
      'foot.L': r({ x: 55 }),
    },
    arms: [
      // Abhaya (measured off the bronze's side view): held well out in front of the shoulder, the wrist a
      // little below and outside it, the forearm rising, the hand bent back so the palm faces the front
      // with the fingers up.
      { side: 'R', toward: [-0.36, -0.26, 0.89], reach: 0.74, elbow: [-0.4, -1, -0.1], palm: [0.05, 0.15, 1], fingers: [-0.15, 1, -0.15], flex: -40 },
      // Gaja hasta (danda hasta): the arm almost straight, swung across and well out in front of the body;
      // the hand hangs from the wrist like an elephant's trunk, the palm to the body, pointing down to
      // the raised foot.
      { side: 'L', toward: [-0.77, -0.33, 0.55], reach: 0.95, palm: [0.74, -0.51, -0.43], fingers: [-0.39, -0.84, 0.36], flex: 45 },
    ],
    contacts: flat('R'),
  },
  {
    id: 'deity.shivakami',
    category: 'deity',
    name: 'Shivakami (Uma) standing',
    description: 'Uma as Shivakami, the consort on Nataraja’s left: standing in tribhanga, the right leg planted and the left a little bent, the hip out to the right, the body leaning back to the left and the head tilted to the right; the right hand raised before the breast in Katakamukha, as if holding a flower; the left arm hanging loose beside the thigh (lola hasta).',
    note: 'After the Sritatva-nidhi as given by T. A. Gopinatha Rao (Elements of Hindu Iconography, vol. 2, p. 121): three bends, the right leg planted, the left slightly bent, a flower in the right hand. The arms are measured from Standing Parvati, the Metropolitan Museum of Art, 57.51.3 (Chola, c. first quarter of the 10th century), which stands the other way about. An approximation for reference, not a canonical depiction.',
    holds: [],
    grip: 'none',
    emptyHands: 'relaxed',
    hastas: { R: 'katakamukha' },
    body: {
      // The three bends: the hips out to the right over the planted right foot, the body back to the
      // left, the head to the right.
      pelvis: r({ z: 7 }),
      spine1: r({ z: 3 }),
      spine2: r({ z: 3 }),
      spine3: r({ z: 2 }),
      neck: r({ y: 6, z: -12 }),
      head: r({ z: -9 }),
      // Standing on the right leg, planted firmly; the left a little bent beside it, the foot flat and
      // turned out.
      // (Limb angles mirror side for side with the same values; only the centre joints above flip.)
      'thigh.R': r({ x: 1, y: 8, z: -9 }),
      'shin.R': r({ x: -5 }),
      'foot.R': r({ x: 5, y: 7 }),
      'thigh.L': r({ x: 10, y: 12, z: 12 }),
      'shin.L': r({ x: 14 }),
      'foot.L': r({ x: -4, y: 10 }),
    },
    arms: [
      // Katakamukha before the right breast: the upper arm down by the side, the forearm rising steeply
      // forward, the palm to the front and the fingers up, curled as if holding a flower.
      { side: 'R', toward: [-0.16, -0.73, 0.68], reach: 0.41, elbow: [-0.2, -1, -0.4], palm: [0.3, -0.2, 0.93], fingers: [-0.15, 0.95, 0.27], flex: -30 },
      // Lola hasta: the arm hanging nearly straight, a little out from the hip, the hand loose.
      { side: 'L', toward: [0.26, -0.97, 0.03], reach: 0.95, palm: [-0.9, 0, -0.3] },
    ],
    contacts: flat('R', 'L'),
  },
  {
    id: 'deity.durga-slaying',
    category: 'deity',
    name: 'Mahishasuramardini (slaying)',
    description: 'Standing on the right leg, the left foot lifted to spring at the demon, the trishul in the right hand driven down into him, the left hand reaching down for his hair. Add arms behind for the other weapons.',
    note: 'After Mahishasuramardini images such as the Pala-period Durga in the Metropolitan Museum of Art (1986.498), who grips the demon by the hair and transfixes him with the trident. An approximation for reference, not a canonical depiction.',
    holds: [{ side: 'R', assetId: 'trishul' }],
    grip: 'one',
    emptyHands: 'relaxed',
    body: {
      pelvis: r({ y: -10 }),
      spine1: r({ x: 6, y: -6 }),
      spine2: r({ x: 5, y: -4 }),
      neck: r({ x: 4, y: 6 }),
      head: r({ x: 2, y: 4 }),
      'thigh.R': r({ x: 4, z: 6 }),
      'shin.R': r({ x: 8 }),
      'thigh.L': r({ x: 58, y: 10, z: 12 }),
      'shin.L': r({ x: 60 }),
      'foot.L': r({ x: 10 }),
    },
    arms: [
      { side: 'R', toward: [-0.15, -0.15, 1], reach: 0.78, elbow: [-1, 0.1, -0.1], item: [0.1, -0.7, 0.7] },
      { side: 'L', toward: [0.2, -0.3, 1], reach: 0.82, palm: [0, -1, 0.2] },
    ],
    contacts: flat('R'),
  },
  {
    id: 'deity.mahisha',
    category: 'deity',
    name: 'Mahisha, struck down (fighting back)',
    description: 'Down on the left knee, the right foot planted forward, leaning back and looking up at his attacker, the sword raised to strike and the shield up — for Mahishasura.',
    note: 'After Mahishasuramardini images in which the demon, emerging, still fights back with sword and shield (e.g. the Mamallapuram panel, 7th century). An approximation for reference.',
    holds: [
      { side: 'R', assetId: 'sword' },
      { side: 'L', assetId: 'shield' },
    ],
    grip: 'one',
    body: {
      pelvis: r({ x: -4, y: 20 }),
      spine1: r({ x: -10, y: 6 }),
      spine2: r({ x: -8, y: 4 }),
      spine3: r({ x: -4 }),
      neck: r({ x: -16, y: -10 }),
      head: r({ x: -16, y: -6 }),
      // As the one-knee kneel, the other way round: left knee down, right foot forward.
      'thigh.R': r({ x: 100, y: -4, z: 3 }),
      'shin.R': r({ x: 96 }),
      'foot.R': r({ x: 2, y: -6, z: 2 }),
      'thigh.L': r({ x: -7, z: 1 }),
      'shin.L': r({ x: 94 }),
      'foot.L': r({ x: 1, y: 1, z: -3 }),
      'toes.L': r({ x: 1 }),
    },
    arms: [
      { side: 'R', toward: [-0.45, 0.7, -0.2], reach: 0.8, elbow: [-1, -0.2, -0.4], item: [0.2, 1, -0.5] },
      { side: 'L', toward: [0.35, 0.35, 0.85], reach: 0.55, elbow: [1, -0.3, 0], itemFace: [0, 0.4, 1] },
    ],
    contacts: [...flat('R'), { kind: 'knee-down', side: 'L' }],
  },
  // Phase 14.5: Mahishasuramardini as Bengal's Durga Puja images stand (Ekdalia Evergreen Club, Kolkata, 2017).
  {
    id: 'deity.durga-pandal',
    category: 'deity',
    name: 'Mahishasuramardini (puja image)',
    description: 'As Bengal’s Durga Puja images stand: square to the front, the right foot up on the lion’s back, the left leg reaching down to the buffalo; the right hand crosses the body to drive the trishul down into the demon, the left holds the serpent noose that binds him. Add arms behind for the other weapons.',
    note: 'After Kolkata puja images such as Ekdalia Evergreen Club’s (2017), and the Shilparatna: “the right leg of the Devi should be placed on the back of her lion and her left leg should touch the buffalo-body of Mahishasura” (Gopinatha Rao, vol. 1, pp. 345–347). An approximation for reference, not a canonical depiction.',
    holds: [
      { side: 'R', assetId: 'trishul-bengal' },
      { side: 'L', assetId: 'naga-pasha' },
    ],
    grip: 'one',
    body: {
      pelvis: r({ y: 6 }),
      spine1: r({ x: 2, y: 3 }),
      spine2: r({ x: 2, y: 2 }),
      neck: r({ x: 6, y: 8 }),
      head: r({ x: 8, y: 10, z: -4 }),
      // The right knee up and out to the lion's back; the left leg long, down to the buffalo.
      'thigh.R': r({ x: 40, y: 18, z: 24 }),
      'shin.R': r({ x: 52 }),
      'foot.R': r({ x: 8 }),
      'thigh.L': r({ x: 6, z: 16 }),
      'shin.L': r({ x: 6 }),
      'foot.L': r({ x: 22 }),
    },
    arms: [
      { side: 'R', toward: [0.05, -0.8, 0.6], reach: 0.85, elbow: [-0.7, -0.3, -0.4], item: [-0.68, 0.69, -0.27] },
      // The serpent hangs from the fist, down and forward to the demon's neck.
      { side: 'L', toward: [0.5, -0.75, 0.42], reach: 0.93, elbow: [0.85, 0.5, -0.1], item: [0.3, -1, 0.22], itemFace: [0, 0.25, 1] },
    ],
  },
  {
    id: 'deity.mahisha-pandal',
    category: 'deity',
    name: 'Mahisha, pierced (puja image)',
    description: 'Down on the left knee, the right foot planted forward, the body arched back and the head thrown back to look up at the goddess in his death agony; the sword still held out in the right hand, the shield sinking on the left.',
    note: 'After Bengal’s Durga Puja images of Mahisha (Ekdalia Evergreen Club, Kolkata, 2017; College Square Sarbojanin), half risen from the buffalo, the trishul in his chest. An approximation for reference.',
    holds: [
      { side: 'R', assetId: 'sword' },
      { side: 'L', assetId: 'shield' },
    ],
    grip: 'one',
    body: {
      pelvis: r({ x: -6, y: 18 }),
      spine1: r({ x: -14, y: 4 }),
      spine2: r({ x: -14, y: 4 }),
      spine3: r({ x: -10, z: 4 }),
      // Thrown back a little and turned up over the right shoulder, towards the goddess above him.
      neck: r({ x: -12, y: -14 }),
      head: r({ x: -10, y: -12, z: 8 }),
      'thigh.R': r({ x: 100, y: -4, z: 3 }),
      'shin.R': r({ x: 96 }),
      'foot.R': r({ x: 2, y: -6, z: 2 }),
      'thigh.L': r({ x: -7, z: 1 }),
      'shin.L': r({ x: 94 }),
      'foot.L': r({ x: 1, y: 1, z: -3 }),
      'toes.L': r({ x: 1 }),
    },
    arms: [
      // The sword raised over his head at the goddess; the shield flung up and out to his left.
      { side: 'R', toward: [-0.45, 0.75, 0.3], reach: 0.9, elbow: [-0.6, -0.2, -0.7], item: [0.2, 0.6, -0.75] },
      { side: 'L', toward: [0.8, 0.2, 0.15], reach: 0.85, elbow: [0.2, -1, -0.4], itemFace: [0.5, 0.2, 0.8] },
    ],
    contacts: [...flat('R'), { kind: 'knee-down', side: 'L' }],
  },
  {
    id: 'deity.apasmara',
    category: 'deity',
    name: 'Apasmara (lying under the dancer)',
    description: 'Lying face down, propped on the forearms, the head raised and turned to look up: the dwarf of forgetfulness under Nataraja’s right foot. Turn the figure so his head lies on the dancer’s right.',
    note: 'After the dwarf Apasmara (Muyalaka) under the right foot of Chola Nataraja bronzes: “the Apasmārapurusha … lying with his head turned to the right of Natarāja” (Amsumadbhedagama, in Gopinatha Rao, vol. 2, p. 225). An approximation for reference.',
    holds: [],
    grip: 'none',
    emptyHands: 'relaxed',
    type: 'dwarf',
    // The whole body pitched forward onto the floor (head towards the figure's front): he lies on his belly, the neck lifting the head.
    body: {
      pelvis: r({ x: 88 }),
      spine1: r({ x: 2 }),
      spine2: r({ x: 0 }),
      spine3: r({ x: -2 }),
      neck: r({ x: -36, y: 30 }),
      head: r({ x: -32, y: 26, z: -8 }),
      'thigh.L': r({ x: 20, z: 7 }),
      'thigh.R': r({ x: 21, z: 5 }),
      'shin.L': r({ x: 24 }),
      'shin.R': r({ x: 44 }),
      'foot.L': r({ x: 34 }),
      'foot.R': r({ x: 30 }),
    },
    // On his belly, the arms reaching down and forward, the forearms on the floor ahead of the shoulders.
    arms: [
      { side: 'R', toward: [0.04, -0.7, 0.7], reach: 0.78, elbow: [-0.5, -1, -0.4], palm: [0, -1, 0] },
      { side: 'L', toward: [-0.04, -0.7, 0.7], reach: 0.78, elbow: [0.5, -1, -0.4], palm: [0, -1, 0] },
    ],
    contacts: [
      { kind: 'forearm-down', side: 'L' },
      { kind: 'forearm-down', side: 'R' },
    ],
  },
  {
    id: 'deity.rama-akarna',
    category: 'deity',
    name: 'Rama draws the Kodanda to the ear',
    description: 'Side-on to the foe, the Kodanda held out at arm’s length and the string drawn back to the ear (ākarṇa), the arrow level; the leading knee a little bent, the weight between the feet.',
    note: 'After Rama loosing the Brahma weapon at Ravana, which strikes his chest and tears through his heart (Valmiki, Ramayana, Yuddha Kanda 108). An approximation for reference.',
    holds: [{ side: 'L', assetId: 'kodanda-drawn' }],
    grip: 'two',
    body: {
      pelvis: r({ y: -72 }),
      spine1: r({ x: 2 }),
      spine2: r({ y: -6 }),
      spine3: r({ y: -4 }),
      neck: r({ y: 38 }),
      head: r({ x: 2, y: 40 }),
      // The leading (left) leg forward and a little bent, the back leg straight.
      'thigh.L': r({ x: 14, z: 12 }),
      'shin.L': r({ x: 16 }),
      'foot.L': r({ x: -2 }),
      'thigh.R': r({ x: -6, z: 10 }),
    },
    // The bow canted about 9° to his left (its top out over the bow hand): the lower string then runs
    // clear of the chest (3.6 cm) as well as the upper clear of the head (canted the other way, the
    // lower string lay on the chest).
    arms: [{ side: 'L', toward: [-0.1, 0.23, 1], reach: 0.88, item: [0.15, 1, 0.06], itemFace: [0, 0, 1] }],
    anchors: [NOCK_AT_EAR],
    // Aimed a little upward: at the heart of a foe a third taller, 7.4 m off (the Rama and Ravana piece's test measures it).
    aim: { side: 'L', pitch: 1.1 },
    second: [{ side: 'R', on: { side: 'L', at: [ARROW_REST[0], ARROW_REST[1], -0.7] }, hold: 'draw', elbow: [-0.2, 0.2, -1] }],
    contacts: flat('L', 'R'),
  },
  {
    id: 'deity.lakshmana-ready',
    category: 'deity',
    name: 'Bow and arrow at the ready, beside his brother',
    description: 'Standing at ease and watchful, the bow held upright in the left hand before the hip, an arrow in the lowered right hand, the head turned well to the left to watch the foe.',
    note: 'After the hands of Chola bronzes of Rama and Lakshmana, placed for a bow in the left and an arrow in the right. An approximation for reference.',
    holds: [
      { side: 'L', assetId: 'bow' },
      { side: 'R', assetId: 'arrow' },
    ],
    grip: 'one',
    body: {
      pelvis: r({ y: 4 }),
      spine1: r({ x: 2, y: 4 }),
      neck: r({ y: 22 }),
      head: r({ x: 3, y: 24 }),
      'thigh.L': r({ x: 6, z: 5 }),
      'shin.L': r({ x: 6 }),
      'thigh.R': r({ x: -3, z: 4 }),
    },
    arms: [
      { side: 'L', toward: [0.3, -0.55, 0.75], reach: 0.72, elbow: [0.5, -1, -0.5], item: [0, 1, 0.1] },
      { side: 'R', toward: [-0.22, -0.95, 0.2], reach: 0.95, item: [-0.1, -0.6, 1] },
    ],
    contacts: flat('L', 'R'),
  },
  {
    id: 'deity.ravana-defiant',
    category: 'deity',
    name: 'Hands on hips, facing the foe',
    description: 'Standing square to the foe, the feet planted apart, the chest thrown out and the head up, both fists on the hips with the elbows out.',
    note: 'Ravana facing Rama on the battlefield, unafraid. Solved on the Muscular build. An approximation for reference.',
    holds: [],
    grip: 'none',
    type: 'muscular',
    body: {
      spine1: r({ x: -4 }),
      spine2: r({ x: -3 }),
      spine3: r({ x: -2 }),
      neck: r({ x: 2 }),
      head: r({ x: -3 }),
      'thigh.L': r({ z: 9 }),
      'thigh.R': r({ z: 9 }),
    },
    arms: [
      { side: 'R', toward: [-0.45, -0.8, -0.1], reach: 0.62, elbow: [-1, 0.5, -0.4] },
      { side: 'L', toward: [0.45, -0.8, -0.1], reach: 0.62, elbow: [1, 0.5, -0.4] },
    ],
    // The fists on the waist itself, a little behind the side, the curled fingers against it.
    anchors: [FIST_ON_WAIST('R'), FIST_ON_WAIST('L')],
    contacts: flat('L', 'R'),
  },
  {
    id: 'deity.vali-gaining',
    category: 'deity',
    name: 'Wrestling head to head, pressing down',
    description: 'The kushti lock: bent forward from the hips, head to head with the other, the right arm over his neck, pressing down, the left hand at his flank; the back leg straight, driving his weight forward and down.',
    note: 'Vali gaining on Sugriva in their second fight (Valmiki, Ramayana, Kishkindha Kanda 16.26–29). Valmiki names fists, nails, knees, feet and arms but no hold: the head-to-head lock of Indian wrestling (kushti) is our staging. Solved on the Mighty build. An approximation for reference.',
    holds: [],
    grip: 'none',
    emptyHands: 'relaxed',
    type: 'mighty',
    body: {
      // Leaning his weight into the other: the back leg straight, the body along its line, the back long.
      pelvis: r({ x: 50, y: -6 }),
      spine1: r({ x: 6 }),
      spine2: r({ x: 5 }),
      spine3: r({ x: 3 }),
      // The head up, looking along the back, the forehead to the other's.
      neck: r({ x: -30, y: 4 }),
      head: r({ x: -16, y: 4 }),
      // The left knee deep under him, the right leg straight back on the ball of the foot, driving.
      'thigh.L': r({ x: 88, y: 4, z: 12 }),
      'shin.L': r({ x: 68 }),
      'foot.L': r({ x: -30 }),
      'thigh.R': r({ x: 10, y: -8, z: 10 }),
      'shin.R': r({ x: 0 }),
      'foot.R': r({ x: -8 }),
      'toes.R': r({ x: -28 }),
    },
    arms: [
      // The right over the other's nape, the elbow high, pressing down; the left low at his flank (the scene's links place both).
      { side: 'R', toward: [0.1, 0.35, 1], reach: 0.8, elbow: [-0.6, 0.8, 0], palm: [0, -0.6, -0.8] },
      { side: 'L', toward: [0.05, -0.25, 1], reach: 0.72, elbow: [0.8, -0.6, 0], palm: [-0.6, 0, 0.8] },
    ],
    contacts: flat('L'),
  },
  {
    id: 'deity.sugriva-giving-way',
    category: 'deity',
    name: 'Wrestling head to head, giving way',
    description: 'The kushti lock, pressed down: bent low from the hips and the knees giving, the left arm over the other’s neck and the right hand gripping his forearm; the face turned aside, looking for help.',
    note: 'Sugriva giving way to Vali and looking about for Rama (Valmiki, Ramayana, Kishkindha Kanda 16.27, 16.31). Valmiki names no hold: the head-to-head lock of Indian wrestling (kushti) is our staging. Solved on the Mighty build. An approximation for reference.',
    holds: [],
    grip: 'none',
    emptyHands: 'relaxed',
    type: 'mighty',
    body: {
      pelvis: r({ x: 54, y: 6 }),
      spine1: r({ x: 8 }),
      spine2: r({ x: 6 }),
      spine3: r({ x: 4 }),
      // Head up under the other's, the face turned to his right (towards Rama).
      neck: r({ x: -32, y: -22 }),
      head: r({ x: -10, y: -20 }),
      // Lower than the other: the left knee giving, the right leg straight back on the ball of the foot, bracing.
      'thigh.L': r({ x: 96, y: 4, z: 12 }),
      'shin.L': r({ x: 72 }),
      'foot.L': r({ x: -30 }),
      'thigh.R': r({ x: 12, y: -6, z: 10 }),
      'shin.R': r({ x: 0 }),
      'foot.R': r({ x: -8 }),
      'toes.R': r({ x: -28 }),
    },
    arms: [
      { side: 'L', toward: [-0.1, 0.25, 1], reach: 0.74, elbow: [0.9, -0.1, 0], palm: [0, -0.5, -1] },
      { side: 'R', toward: [0.05, -0.1, 1], reach: 0.62, elbow: [-0.6, -0.8, 0], palm: [0.5, 0, 0.8] },
    ],
    contacts: flat('L'),
  },
  {
    id: 'deity.rama-akarna-kneeling',
    category: 'deity',
    name: 'Rama draws the bow to the ear, kneeling in hiding',
    description: 'Down on the right knee behind cover, the left foot planted forward, side-on to the foe, the bow held out and the string drawn back to the ear (ākarṇa), the arrow level.',
    note: 'After Rama loosing the arrow at Vali from the thickets by Kishkindha (Valmiki, Ramayana, Kishkindha Kanda 14.1, 16.33–35). Valmiki does not say how he stood: kneeling is our staging. An approximation for reference.',
    holds: [{ side: 'L', assetId: 'kodanda-drawn' }],
    grip: 'two',
    body: {
      pelvis: r({ y: -60 }),
      spine1: r({ x: 4, y: -4 }),
      spine2: r({ y: -6 }),
      spine3: r({ y: -4 }),
      neck: r({ y: 36 }),
      head: r({ x: 2, y: 38 }),
      // As the one-knee kneel (everyday.kneeling-one-knee), measured on both bodies.
      'thigh.L': r({ x: 100, y: -4, z: 3 }),
      'shin.L': r({ x: 96 }),
      'foot.L': r({ x: 2, y: -6, z: 2 }),
      'thigh.R': r({ x: -7, z: 1 }),
      'shin.R': r({ x: 94 }),
      'foot.R': r({ x: 1, y: 1, z: -3 }),
      'toes.R': r({ x: 1 }),
    },
    // The bow canted out over the bow hand, as standing: its lower limb runs clear of the raised knee.
    arms: [{ side: 'L', toward: [-0.1, 0.18, 1], reach: 0.88, item: [0.3, 1, 0.06], itemFace: [0, 0, 1] }],
    anchors: [NOCK_AT_EAR],
    // A touch down: at the chest of a man bent into the fight, about 4 m off (the piece's test measures it).
    aim: { side: 'L', pitch: -3.6 },
    second: [{ side: 'R', on: { side: 'L', at: [ARROW_REST[0], ARROW_REST[1], -0.7] }, hold: 'draw', elbow: [-0.2, 0.2, -1] }],
    contacts: [...flat('L'), { kind: 'knee-down', side: 'R' }],
  },
  {
    id: 'deity.lakshmana-crouched',
    category: 'deity',
    name: 'Crouched in hiding, bow ready',
    description: 'Down on the right knee, leaning forward, the bow upright in the left hand and an arrow in the right, ready to nock; watching ahead.',
    note: 'Lakshmana beside Rama in the thickets by Kishkindha as Rama shoots Vali (Valmiki, Ramayana, Kishkindha Kanda 14.1). Valmiki does not describe him at the shot. An approximation for reference.',
    holds: [
      { side: 'L', assetId: 'bow' },
      { side: 'R', assetId: 'arrow' },
    ],
    grip: 'one',
    body: {
      pelvis: r({ y: -10 }),
      spine1: r({ x: 12, y: 2 }),
      spine2: r({ x: 8, y: 2 }),
      spine3: r({ x: 4 }),
      neck: r({ x: -12, y: 8 }),
      head: r({ x: -6, y: 8 }),
      'thigh.L': r({ x: 100, y: -4, z: 3 }),
      'shin.L': r({ x: 96 }),
      'foot.L': r({ x: 2, y: -6, z: 2 }),
      'thigh.R': r({ x: -7, z: 1 }),
      'shin.R': r({ x: 94 }),
      'foot.R': r({ x: 1, y: 1, z: -3 }),
      'toes.R': r({ x: 1 }),
    },
    arms: [
      { side: 'L', toward: [0.25, -0.35, 0.9], reach: 0.8, elbow: [0.5, -1, -0.3], item: [0.05, 1, 0.15] },
      // The arrow ready at his side: the arm hanging a little out and forward, the palm in to the thigh and
      // the fingers down, the wrist straight, so the fist's grip (across the palm) carries the arrow ahead.
      { side: 'R', toward: [-0.3, -0.9, 0.3], reach: 0.86, elbow: [-0.2, 0, -1], palm: [1, 0, 0], fingers: [0, -1, 0.25] },
    ],
    contacts: [...flat('L'), { kind: 'knee-down', side: 'R' }],
  },
  // ---- Phase 15.3: the vanaras' weapons (Valmiki, Yuddha Kanda 52–58). A small stone is thrown
  // from the hand; the great ones, rocks, a peak and a whole tree, are raised overhead and hurled
  // from above the head. How they are held is not in the text: our staging, from how people throw
  // and lift. Palms turn in under a load held overhead: a wrist does not bend back far enough to
  // turn a palm straight up over the head. ----
  {
    id: 'action.stone-throw',
    name: 'Stone thrown',
    description: 'Winding up to hurl a stone: side-on to the foe, the weight on the back foot, the stone drawn back beside the head, the free arm pointing at the target.',
    holds: [{ side: 'R', assetId: 'stone' }],
    grip: 'one',
    emptyHands: 'flat',
    body: {
      pelvis: r({ y: -48 }),
      spine1: r({ x: -3, y: -8 }),
      spine2: r({ x: -5, y: -8, z: 4 }),
      spine3: r({ x: -3, y: -6, z: 4 }),
      neck: r({ y: 30 }),
      head: r({ x: 4, y: 30 }),
      'thigh.L': r({ x: 24, z: 14 }),
      'shin.L': r({ x: 12 }),
      'thigh.R': r({ x: -8, z: 10 }),
      'shin.R': r({ x: 12 }),
    },
    arms: [
      { side: 'R', toward: [-0.45, 0.55, -0.7], reach: 0.78, elbow: [-0.44, -0.82, -0.37], item: [0.1, 0.5, -1] },
      { side: 'L', toward: [0.05, 0.22, 1], reach: 0.95, palm: [0, -1, 0.1], fingers: [0, 0.1, 1] },
    ],
    contacts: flat('L', 'R'),
  },
  {
    id: 'action.boulder-overhead',
    name: 'Boulder raised',
    description: 'A boulder lifted overhead in both hands, the palms under its sides, about to be hurled; the legs braced apart, the back arched a little under its weight.',
    holds: [{ side: 'R', assetId: 'boulder' }],
    grip: 'two',
    body: {
      spine1: r({ x: -5 }),
      spine2: r({ x: -5 }),
      spine3: r({ x: -3 }),
      neck: r({ x: -6 }),
      head: r({ x: -8 }),
      'thigh.L': r({ x: 8, z: 12 }),
      'shin.L': r({ x: 14 }),
      'thigh.R': r({ x: -6, z: 12 }),
      'shin.R': r({ x: 10 }),
    },
    // The boulder's way up out of the right palm: up and in, towards the other hand.
    arms: [{ side: 'R', toward: [-0.06, 1, 0.12], reach: 0.9, elbow: [-1, 0, 0.1], item: [0.6, 0.8, 0], itemFace: [0, 0, 1] }],
    second: [{ side: 'L', on: { side: 'R', at: BOULDER.faces.brace!.at, normal: BOULDER.faces.brace!.normal }, hold: 'brace', elbow: [1, 0, 0.1] }],
    contacts: flat('L', 'R'),
  },
  {
    id: 'action.boulder-hurl',
    name: 'Boulder hurled',
    description: 'The boulder flung from above the head: both arms driving it forward, the body pitching after it onto the front foot, the back leg straight on its toes.',
    holds: [{ side: 'R', assetId: 'boulder' }],
    grip: 'two',
    body: {
      pelvis: r({ x: 6 }),
      spine1: r({ x: 8 }),
      spine2: r({ x: 8 }),
      spine3: r({ x: 4 }),
      neck: r({ x: -14 }),
      head: r({ x: -10 }),
      'thigh.L': r({ x: 46, z: 8 }),
      'shin.L': r({ x: 44 }),
      'thigh.R': r({ x: -24, z: 6 }),
      'shin.R': r({ x: 16 }),
      'foot.R': r({ x: -20 }),
      'toes.R': r({ x: -30 }),
    },
    // As raised, the whole turned 60° forward: the palms behind it, pushing.
    arms: [{ side: 'R', toward: [-0.06, 0.55, 0.85], reach: 0.94, elbow: [-1, -0.2, 0], item: [0.6, 0.4, 0.69], itemFace: [0, -0.87, 0.5] }],
    second: [{ side: 'L', on: { side: 'R', at: BOULDER.faces.brace!.at, normal: BOULDER.faces.brace!.normal }, hold: 'brace', elbow: [1, -0.2, 0] }],
    contacts: flat('L'),
  },
  {
    id: 'action.slab-overhead',
    name: 'Slab raised',
    description: 'A slab of rock raised overhead on both palms under its edges, ready to be hurled down; the feet apart, the knees a little bent.',
    holds: [{ side: 'R', assetId: 'slab' }],
    grip: 'two',
    body: {
      spine1: r({ x: -4 }),
      spine2: r({ x: -4 }),
      spine3: r({ x: -3 }),
      neck: r({ x: -6 }),
      head: r({ x: -8 }),
      'thigh.L': r({ x: 10, z: 12 }),
      'shin.L': r({ x: 16 }),
      'thigh.R': r({ x: 4, z: 12 }),
      'shin.R': r({ x: 14 }),
    },
    arms: [{ side: 'R', toward: [-0.18, 1, 0.1], reach: 0.9, elbow: [-1, -0.1, 0], item: [0.5, 0.87, 0], itemFace: [0, 0, 1] }],
    second: [{ side: 'L', on: { side: 'R', at: SLAB.faces.brace!.at, normal: SLAB.faces.brace!.normal }, hold: 'brace', elbow: [1, -0.1, 0] }],
    contacts: flat('L', 'R'),
  },
  {
    id: 'action.peak-overhead',
    name: 'Mountain peak raised',
    description: 'A mountain’s peak held up on both palms under its broken base, to be brought down on the foe (Hanuman’s on Dhumraksha); the legs wide and bent under the weight.',
    holds: [{ side: 'R', assetId: 'mountain-peak' }],
    grip: 'two',
    body: {
      spine1: r({ x: -4 }),
      spine2: r({ x: -4 }),
      spine3: r({ x: -3 }),
      neck: r({ x: -6 }),
      head: r({ x: -8 }),
      'thigh.L': r({ x: 16, z: 16 }),
      'shin.L': r({ x: 26 }),
      'thigh.R': r({ x: 8, z: 16 }),
      'shin.R': r({ x: 22 }),
    },
    arms: [{ side: 'R', toward: [-0.14, 1, 0.1], reach: 0.9, elbow: [-1, -0.1, 0], item: [0.42, 0.91, 0], itemFace: [0, 0, 1] }],
    second: [{ side: 'L', on: { side: 'R', at: PEAK.faces.brace!.at, normal: PEAK.faces.brace!.normal }, hold: 'brace', elbow: [1, -0.1, 0] }],
    contacts: flat('L', 'R'),
  },
  {
    id: 'action.peak-hurl',
    name: 'Mountain peak hurled',
    description: 'The peak flung from above the head, both arms driving it forward, the body pitching after it onto the front foot.',
    holds: [{ side: 'R', assetId: 'mountain-peak' }],
    grip: 'two',
    body: {
      pelvis: r({ x: 6 }),
      spine1: r({ x: 8 }),
      spine2: r({ x: 8 }),
      spine3: r({ x: 4 }),
      neck: r({ x: -14 }),
      head: r({ x: -10 }),
      'thigh.L': r({ x: 46, z: 8 }),
      'shin.L': r({ x: 44 }),
      'thigh.R': r({ x: -24, z: 6 }),
      'shin.R': r({ x: 16 }),
      'foot.R': r({ x: -20 }),
      'toes.R': r({ x: -30 }),
    },
    arms: [{ side: 'R', toward: [-0.12, 0.6, 0.8], reach: 0.94, elbow: [-1, -0.2, 0], item: [0.42, 0.45, 0.79], itemFace: [0, -0.87, 0.5] }],
    second: [{ side: 'L', on: { side: 'R', at: PEAK.faces.brace!.at, normal: PEAK.faces.brace!.normal }, hold: 'brace', elbow: [1, -0.2, 0] }],
    contacts: flat('L'),
  },
  {
    id: 'action.tree-overhead',
    name: 'Tree raised',
    description: 'A great tree torn up by its roots, raised overhead like a pillar, its trunk across both palms, the roots to one side and the crown to the other (Hanuman against Akampana, Nila against Prahasta).',
    holds: [{ side: 'R', assetId: 'uprooted-tree' }],
    grip: 'two',
    body: {
      spine1: r({ x: -5 }),
      spine2: r({ x: -5 }),
      spine3: r({ x: -3 }),
      neck: r({ x: -6 }),
      head: r({ x: -8 }),
      'thigh.L': r({ x: 12, z: 14 }),
      'shin.L': r({ x: 18 }),
      'thigh.R': r({ x: 4, z: 14 }),
      'shin.R': r({ x: 14 }),
    },
    // The trunk across, its crown to the figure's left; the palms under it, turned forward and up.
    arms: [{ side: 'R', toward: [-0.14, 1, 0.1], reach: 0.9, elbow: [-1, -0.1, 0], item: [1, 0, 0], itemFace: [0, 0.8, 0.6] }],
    second: [{ side: 'L', on: { side: 'R', at: [0, 0.55, 0], normal: [0, 0, -1] }, hold: 'log', elbow: [1, -0.1, 0] }],
    contacts: flat('L', 'R'),
  },
  {
    id: 'action.tree-hurl',
    name: 'Tree hurled',
    description: 'The great tree flung from above the head: both arms driving the trunk forward, the body pitching after it onto the front foot.',
    holds: [{ side: 'R', assetId: 'uprooted-tree' }],
    grip: 'two',
    body: {
      pelvis: r({ x: 6 }),
      spine1: r({ x: 8 }),
      spine2: r({ x: 8 }),
      spine3: r({ x: 4 }),
      neck: r({ x: -14 }),
      head: r({ x: -10 }),
      'thigh.L': r({ x: 46, z: 8 }),
      'shin.L': r({ x: 44 }),
      'thigh.R': r({ x: -24, z: 6 }),
      'shin.R': r({ x: 16 }),
      'foot.R': r({ x: -20 }),
      'toes.R': r({ x: -30 }),
    },
    arms: [{ side: 'R', toward: [-0.14, 0.6, 0.8], reach: 0.94, elbow: [-1, -0.2, 0], item: [1, 0, 0], itemFace: [0, 0, 1] }],
    second: [{ side: 'L', on: { side: 'R', at: [0, 0.55, 0], normal: [0, 0, -1] }, hold: 'log', elbow: [1, -0.2, 0] }],
    contacts: flat('L'),
  },
  {
    id: 'action.shataghni-raised',
    name: 'Shataghni raised',
    description: 'A rakshasa with the spiked log raised over the right shoulder in both hands, about to bring it down; the weight on the back foot.',
    holds: [{ side: 'R', assetId: 'shataghni' }],
    grip: 'two',
    body: {
      pelvis: r({ y: -14 }),
      spine1: r({ x: -4, y: -8 }),
      spine2: r({ x: -4, y: -8 }),
      spine3: r({ y: -4 }),
      neck: r({ y: 14 }),
      head: r({ x: 4, y: 12 }),
      'thigh.L': r({ x: 26, y: 6, z: 8 }),
      'shin.L': r({ x: 16 }),
      'foot.L': r({ x: 10 }),
      'thigh.R': r({ x: -12, y: -14, z: 8 }),
      'shin.R': r({ x: 8 }),
      'foot.R': r({ x: -20 }),
    },
    arms: [{ side: 'R', toward: [-0.5, 0.88, -0.05], reach: 0.74, elbow: [-0.85, -0.45, 0.25], item: [0.15, 0.55, -1] }],
    second: [{ side: 'L', on: { side: 'R', at: [0, -0.15, 0] }, elbow: [0.4, -1, 0.4] }],
    contacts: flat('L', 'R'),
  },  // ---- Phase 15.9: the first sortie at Lanka's gates (Yuddha Kanda 42). The rakshasas come out with
  // "flaming maces, spears, harpoons and axes" (42.41); the vanaras meet them with "trees,
  // mountain-tops, nails and teeth" (42.43). How each is held is ours. ----
  {
    id: 'action.harpoon-hurl',
    name: 'Harpoon hurled',
    description: 'Drawn back to fling the bhindipala overhand: side-on to the foe, the weight on the back foot, the harpoon above the shoulder with its head aimed ahead, the free arm pointing the way.',
    holds: [{ side: 'R', assetId: 'bhindipala' }],
    grip: 'one',
    emptyHands: 'flat',
    body: {
      pelvis: r({ y: -44 }),
      spine1: r({ x: -4, y: -8 }),
      spine2: r({ x: -6, y: -8, z: 4 }),
      spine3: r({ x: -4, y: -6, z: 4 }),
      neck: r({ y: 28 }),
      head: r({ x: 4, y: 28 }),
      'thigh.L': r({ x: 26, z: 14 }),
      'shin.L': r({ x: 12 }),
      'thigh.R': r({ x: -10, z: 10 }),
      'shin.R': r({ x: 14 }),
    },
    arms: [
      // The hand back and up beside the head, the shaft over the shoulder and out ahead, a little up.
      { side: 'R', toward: [-0.5, 0.62, -0.6], reach: 0.8, elbow: [-0.5, -0.8, -0.3], item: [0.12, 0.3, 1] },
      { side: 'L', toward: [0.05, 0.2, 1], reach: 0.95, palm: [0, -1, 0.1], fingers: [0, 0.1, 1] },
    ],
    contacts: flat('L', 'R'),
  },
  {
    id: 'action.axe-raised',
    name: 'Axe raised',
    description: 'The parashu lifted high behind the head in one hand for a downward cut, the free arm out in front to fend, striding in on a bent front knee.',
    holds: [{ side: 'R', assetId: 'parashu' }],
    grip: 'one',
    emptyHands: 'flat',
    body: {
      pelvis: r({ y: 10 }),
      spine1: r({ x: -4 }),
      spine2: r({ x: -6, y: -6 }),
      spine3: r({ x: -4, y: -6 }),
      neck: r({ x: 4, y: -4 }),
      head: r({ x: 6 }),
      'thigh.L': r({ x: 42, z: 6 }),
      'shin.L': r({ x: 40 }),
      'foot.L': r({ x: -2 }),
      'thigh.R': r({ x: -24, z: 4 }),
      'shin.R': r({ x: 10 }),
      'foot.R': r({ x: -22 }),
    },
    arms: [
      { side: 'R', toward: [-0.25, 1, -0.25], reach: 0.84, elbow: [-1, -0.1, 0.1], item: [0, 0.4, -1] },
      { side: 'L', toward: [0.3, 0.2, 1], reach: 0.92, palm: [0, 0, 1], fingers: [0, 1, 0.2] },
    ],
    contacts: flat('L'),
  },
  {
    id: 'action.pounce',
    name: 'Pounce',
    description: 'A vanara flung through the air onto a foe, nails and teeth first: the body stretched out forward, both clawed hands reaching for the shoulders, the head up, one knee drawn in to land on him, the other leg trailing from the spring.',
    note: 'The vanaras strike with “nails and teeth” (Yuddha Kanda 42.43).',
    holds: [],
    grip: 'none',
    emptyHands: 'claw',
    airborne: 0.5,
    body: {
      pelvis: r({ x: 44 }),
      spine1: r({ x: 12 }),
      spine2: r({ x: 10 }),
      spine3: r({ x: 6 }),
      neck: r({ x: -32 }),
      head: r({ x: -30 }),
      'thigh.L': r({ x: 66, z: 6 }),
      'shin.L': r({ x: 92 }),
      'foot.L': r({ x: 30 }),
      'thigh.R': r({ x: -20, z: 4 }),
      'shin.R': r({ x: 48 }),
      'foot.R': r({ x: 44 }),
    },
    arms: [
      { side: 'L', toward: [0.32, 0.12, 1], reach: 0.9, elbow: [0.5, -1, 0], palm: [0, -0.35, 1], fingers: [0, 1, 0.3] },
      { side: 'R', toward: [-0.32, 0.12, 1], reach: 0.9, elbow: [-0.5, -1, 0], palm: [0, -0.35, 1], fingers: [0, 1, 0.3] },
    ],
  },
];
