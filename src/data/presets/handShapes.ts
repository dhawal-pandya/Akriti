import type { Pose } from '../../types/pose';

/**
 * Reusable hand shapes (finger curls). A starter set until the mudra system
 * (Phase 4) adds a full hand-pose library.
 */

const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;

/** Fingers wrapped around a shaft of a few centimetres (trishul, damaru waist, lotus stem). */
export function holdingHand(side: 'L' | 'R'): Pose {
  const out: Pose = {};
  FINGERS.forEach((f, i) => {
    out[`${f}1.${side}`] = { x: 0, y: 0, z: 70 + i * 3 };
    out[`${f}2.${side}`] = { x: 0, y: 0, z: 85 };
    out[`${f}3.${side}`] = { x: 0, y: 0, z: 50 };
  });
  out[`thumb1.${side}`] = { x: 25, y: 25, z: 30 };
  out[`thumb2.${side}`] = { x: 0, y: 0, z: 35 };
  out[`thumb3.${side}`] = { x: 0, y: 0, z: 30 };
  return out;
}

/** Ids of the finger joints of a hand. */
export function fingerJointIds(side: 'L' | 'R'): string[] {
  return [...FINGERS, 'thumb'].flatMap((f) => [1, 2, 3].map((n) => `${f}${n}.${side}`));
}
