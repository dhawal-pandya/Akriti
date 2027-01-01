import type { JointRotation, Pose } from '../../types/pose';
import { HOLD_SHAPE_DATA } from './holdShapes.data';
export { HOLD_POINT_DATA } from './holdShapes.data';

/**
 * Reusable hand shapes, shared by pose presets, mudras and the hand editor.
 *
 * A *hand shape* is side-less: keys are base joint names (`index1`, `thumb2`,
 * and optionally `hand` for the wrist). Joint values are anatomical and
 * side-symmetric (ADR 0005), so one shape fits the left hand, the right hand
 * and the hand of any additional arm unchanged — only the key suffix differs.
 */

export type Side = 'L' | 'R';
export type HandShape = Record<string, JointRotation>;

export const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;
export const DIGITS = ['thumb', ...FINGERS] as const;
export type Digit = (typeof DIGITS)[number];

/** Base names of the finger and thumb joints, in hand order. */
export const FINGER_JOINT_BASES: readonly string[] = DIGITS.flatMap((f) => [1, 2, 3].map((n) => `${f}${n}`));
/** Finger joints plus the wrist: everything a hand configuration covers. */
export const HAND_JOINT_BASES: readonly string[] = ['hand', ...FINGER_JOINT_BASES];

const r = ({ x = 0, y = 0, z = 0 }: Partial<JointRotation>): JointRotation => ({ x, y, z });

/** Puts a side-less shape on one side (`index1` → `index1.L`). */
export function shapeOnSide(shape: HandShape, side: Side): Pose {
  const out: Pose = {};
  for (const [k, v] of Object.entries(shape)) out[`${k}.${side}`] = { ...v };
  return out;
}

/** Reads the hand joints of one side as a side-less shape (`index1.L` → `index1`). */
export function shapeFromSide(pose: Pose, side: Side, bases: readonly string[] = HAND_JOINT_BASES): HandShape {
  const out: HandShape = {};
  for (const b of bases) {
    const v = pose[`${b}.${side}`];
    if (v) out[b] = { ...v };
  }
  return out;
}

/** Softly curled, natural resting hand. */
export const RELAXED_SHAPE: HandShape = (() => {
  const out: HandShape = {};
  FINGERS.forEach((f, i) => {
    out[`${f}1`] = r({ z: 12 + i * 4 });
    out[`${f}2`] = r({ z: 18 + i * 4 });
    out[`${f}3`] = r({ z: 10 });
  });
  // Thumb resting beside the index finger (not splayed out as in the rest pose).
  out.thumb1 = r({ y: -16, z: -22 });
  out.thumb2 = r({ z: 4 });
  out.thumb3 = r({ z: 6 });
  return out;
})();

/** Closed fist, thumb wrapped across the middle phalanges of index and middle fingers. */
export const FIST_SHAPE: HandShape = (() => {
  const out: HandShape = {};
  for (const f of FINGERS) {
    out[`${f}1`] = r({ z: 85 });
    out[`${f}2`] = r({ z: 100 });
    out[`${f}3`] = r({ z: 65 });
  }
  out.thumb1 = r({ x: -45, y: -40, z: 34 });
  out.thumb2 = r({ z: -30 });
  return out;
})();

/** Flat hand, fingers together (pataka-like flat palm). */
export const FLAT_SHAPE: HandShape = (() => {
  const out: HandShape = {};
  for (const f of FINGERS) out[`${f}1`] = r({ z: 2 });
  // Thumb along the edge of the index finger, in the plane of the palm.
  out.thumb1 = r({ x: -5, y: -14, z: -22 });
  out.thumb2 = r({ z: -15 });
  return out;
})();

/**
 * Clawed (Phase 15.9): the vanaras' "nails" (Yuddha Kanda 42.43). The fingers
 * spread and hooked, bent little at the knuckles and hard at the middle and
 * end joints, so the nails lead; the thumb out from the palm and hooked too.
 */
export const CLAW_SHAPE: HandShape = (() => {
  const out: HandShape = {};
  FINGERS.forEach((f, i) => {
    out[`${f}1`] = r({ y: [-14, -4, 6, 16][i], z: 22 + i * 3 });
    out[`${f}2`] = r({ z: 70 });
    out[`${f}3`] = r({ z: 52 });
  });
  out.thumb1 = r({ y: 26, z: -12 });
  out.thumb2 = r({ z: 30 });
  out.thumb3 = r({ z: 38 });
  return out;
})();

/**
 * Fingers wrapped round a shaft of about 28 mm (a trishul, gada or sword
 * handle). Solved per body against the skinned hand: the palm and every
 * phalanx touch a 14 mm-radius cylinder without entering it, the thumb tip
 * closing over the other side. The cylinder's axis is the body's grip point
 * (`HAND_POINTS` in the asset catalogue), where held items are placed.
 */
const gripShape = (fingers: [number, number, number][], thumb: [number, number, number, number, number]): HandShape => {
  const out: HandShape = {};
  FINGERS.forEach((f, i) => {
    const [a, b, c] = fingers[i]!;
    out[`${f}1`] = r({ z: a });
    out[`${f}2`] = r({ z: b });
    out[`${f}3`] = r({ z: c });
  });
  out.thumb1 = r({ x: thumb[0], y: thumb[1], z: thumb[2] });
  out.thumb2 = r({ z: thumb[3] });
  out.thumb3 = r({ z: thumb[4] });
  return out;
};

/** Grip on the default (masculine) body. */
export const GRIP_SHAPE: HandShape = gripShape([[64, 54, 59], [66, 73, 47], [57, 70, 55], [13, 77, 21]], [45, 47, -17, 7, 17]);

/** Grip per body (the feminine hand is smaller, so its fingers close further). */
export const GRIP_SHAPES: Partial<Record<string, HandShape>> = {
  'ubc-female': gripShape([[70, 63, 44], [76, 61, 68], [60, 83, 0], [31, 73, 51]], [45, 28, -6, 2, 18]),
};

export const gripShapeFor = (bodyModelId?: string): HandShape => (bodyModelId && GRIP_SHAPES[bodyModelId]) || GRIP_SHAPE;

/**
 * The bow hand (Phase 11): the grip, with the thumb wrapped low round the bow
 * over the middle finger, so the top of the index finger is free for the
 * arrow to rest on. Solved per body within the thumb's limits: the thumb
 * touches the bow's grip, its tip over the middle finger, and nothing of it
 * rises above the index finger beside the bow, where the arrow lies.
 */
export const BOW_GRIP_SHAPES: Record<string, HandShape> = {
  'ubc-male': { ...GRIP_SHAPE, thumb1: r({ x: -22, y: -60, z: -2 }), thumb2: r({ z: 41 }), thumb3: r({ z: -11 }) },
  'ubc-female': { ...GRIP_SHAPES['ubc-female']!, thumb1: r({ x: 45, y: -28, z: 12 }), thumb2: r({ z: -30 }), thumb3: r({ z: -30 }) },
};
export const bowGripFor = (bodyModelId?: string): HandShape => (bodyModelId && BOW_GRIP_SHAPES[bodyModelId]) || BOW_GRIP_SHAPES['ubc-male']!;

/** Where the arrow lies on the bow hand, in the bow's frame (from the grip point): beside the bow, on the index finger. */
export const ARROW_REST: [number, number] = [0.022, 0.05];

/**
 * The drawing hand (Phase 11): the string hooked in the first joints of the
 * index, middle and ring fingers, the little finger curled, the thumb tucked
 * across the palm, clear of the cheek and neck the hand comes back to.
 */
export const DRAW_SHAPE: HandShape = {
  index1: r({ z: 15 }),
  index2: r({ z: 80 }),
  index3: r({ z: 40 }),
  middle1: r({ z: 18 }),
  middle2: r({ z: 85 }),
  middle3: r({ z: 40 }),
  ring1: r({ z: 22 }),
  ring2: r({ z: 85 }),
  ring3: r({ z: 40 }),
  pinky1: r({ z: 55 }),
  pinky2: r({ z: 80 }),
  pinky3: r({ z: 45 }),
  thumb1: r({ x: -35, y: -45, z: 30 }),
  thumb2: r({ z: 35 }),
  thumb3: r({ z: 25 }),
};
/**
 * Where the string lies in the drawing hand: the crease of the hooked
 * fingers, 2 mm from the middle and end phalanges (left hand frame, metres;
 * mirrored for the right). Measured in the pose lab.
 */
export const DRAW_POINTS: Record<string, [number, number, number]> = {
  'ubc-male': [0.1313, -0.0418, 0.0155],
  'ubc-female': [0.1091, -0.0389, 0.0098],
};
export const drawHand = (side: Side): Pose => shapeOnSide(DRAW_SHAPE, side);

/** Open hand, palm slightly hollowed and fingers gently raised: cradles a bowl or pot on the palm. */
export const CUP_SHAPE: HandShape = (() => {
  const out: HandShape = {};
  FINGERS.forEach((f, i) => {
    out[`${f}1`] = r({ y: (i - 1.5) * 2, z: 18 });
    out[`${f}2`] = r({ z: 22 });
    out[`${f}3`] = r({ z: 12 });
  });
  out.thumb1 = r({ x: -5, y: -10, z: 5 });
  out.thumb2 = r({ z: 10 });
  return out;
})();

export const cuppedHand = (side: Side): Pose => shapeOnSide(CUP_SHAPE, side);
export const relaxedHand = (side: Side): Pose => shapeOnSide(RELAXED_SHAPE, side);
export const fist = (side: Side): Pose => shapeOnSide(FIST_SHAPE, side);
export const flatHand = (side: Side): Pose => shapeOnSide(FLAT_SHAPE, side);
export const clawHand = (side: Side): Pose => shapeOnSide(CLAW_SHAPE, side);
export const holdingHand = (side: Side, bodyModelId?: string): Pose => shapeOnSide(gripShapeFor(bodyModelId), side);
export const bowHand = (side: Side, bodyModelId?: string): Pose => shapeOnSide(bowGripFor(bodyModelId), side);

/**
 * How a hand takes an item (see `HoldStyle` in the asset catalogue). Phase 15.3 adds three, each
 * closing on a surface of its own: `log`, the palm under a great trunk, the fingers curled to it
 * (an uprooted tree held overhead); `clasp`, fingers round a ball (a stone to throw); `brace`, the
 * open hand pressed flat on a face (a boulder's, a slab's).
 */
export type HandHold = 'grip' | 'bow' | 'open' | 'point' | 'none' | SurfaceHold;
/** Holds whose fingers close round a shaft of the Grip's size (placed at the grip point). */
export const closesRound = (hold: HandHold | undefined): boolean => (hold ?? 'grip') === 'grip' || hold === 'bow';

/** Holds solved against a surface of their own (`holdShapes.generate.test.ts`). */
export type SurfaceHold = 'log' | 'clasp' | 'brace';
export const SURFACE_HOLDS: readonly SurfaceHold[] = ['log', 'clasp', 'brace'];
export const isSurfaceHold = (hold: HandHold | undefined): hold is SurfaceHold => SURFACE_HOLDS.includes(hold as SurfaceHold);

/**
 * The surface each hold closes on, in the left hand's frame: a shaft across the fist along Z (as
 * the Grip's), a ball, or a flat face, resting on the palm and the thumb's base (the palm faces the
 * frame's −Y). Where it lies on each body is solved with the hand's shape (`HOLD_POINT_DATA`, the
 * hand points `log`, `clasp` and `brace`): the shaft's axis, the ball's centre, the point on the
 * face under the palm. An item held so has its origin there, its geometry built round that
 * surface, so the fingers rest on it.
 */
export const HOLD_SURFACES: Record<SurfaceHold, { kind: 'cylinder' | 'sphere' | 'plane'; radius: number }> = {
  /** A trunk 40 cm thick, lying across the palm: a great tree torn up, held overhead like a pillar. */
  log: { kind: 'cylinder', radius: 0.2 },
  /** A stone 11 cm across, to throw. */
  clasp: { kind: 'sphere', radius: 0.055 },
  /** A rock's face. */
  brace: { kind: 'plane', radius: 0 },
};

/** A surface hold's hand shape on a body (the default body's where that body has none solved). */
export const surfaceHoldShape = (hold: SurfaceHold, bodyModelId?: string): HandShape =>
  (bodyModelId && HOLD_SHAPE_DATA[hold]?.[bodyModelId]) || HOLD_SHAPE_DATA[hold]?.['ubc-male'] || FLAT_SHAPE;
export const surfaceHoldHand = (hold: SurfaceHold, side: Side, bodyModelId?: string): Pose => shapeOnSide(surfaceHoldShape(hold, bodyModelId), side);

/** The index finger raised from a closed hand (as Suchi), for an item that sits on the fingertip. */
export const POINTING_SHAPE: HandShape = (() => {
  const out: HandShape = { ...FIST_SHAPE };
  for (const n of [1, 2, 3]) out[`index${n}`] = { x: 0, y: 0, z: 0 };
  return out;
})();
export const pointingHand = (side: Side): Pose => shapeOnSide(POINTING_SHAPE, side);

/** Ids of the finger joints of a hand. */
export function fingerJointIds(side: Side): string[] {
  return FINGER_JOINT_BASES.map((b) => `${b}.${side}`);
}
