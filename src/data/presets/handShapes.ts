import type { JointRotation, Pose } from '../../types/pose';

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
export const holdingHand = (side: Side, bodyModelId?: string): Pose => shapeOnSide(gripShapeFor(bodyModelId), side);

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
