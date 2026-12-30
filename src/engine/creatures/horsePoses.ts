import type { CreaturePose } from './creatureRig';

/**
 * The horse spike's poses (Phase 14, task 1), to see how the skin bends.
 * Angles are about the horse's own axes: +x turns a limb hanging down
 * backwards, and a neck or head forwards and down.
 */
export const HORSE_STUDY_POSES: Record<string, CreaturePose> = {
  stand: {},
  graze: {
    // The neck lowered from its base, the face kept near upright, the muzzle to the grass.
    // The neck reaching forward and down (about 55° below level), the face near upright.
    spine3: { x: 6, y: 0, z: 0 },
    neck1: { x: 98, y: 0, z: 0 },
    neck2: { x: 12, y: 0, z: 0 },
    head: { x: -62, y: 0, z: 0 },
    // One fore forward, one back, to reach the grass.
    'upperArm.L': { x: -14, y: 0, z: 0 },
    'cannon.L': { x: 4, y: 0, z: 0 },
    'upperArm.R': { x: 8, y: 0, z: 0 },
  },
  walk: {
    // The near fore lifted and swinging through, its knee bent; the off hind reaching under.
    'upperArm.L': { x: -24, y: 0, z: 0 },
    'forearm.L': { x: -14, y: 0, z: 0 },
    'cannon.L': { x: 62, y: 0, z: 0 },
    'pastern.L': { x: 28, y: 0, z: 0 },
    'upperArm.R': { x: 8, y: 0, z: 0 },
    'thigh.R': { x: -14, y: 0, z: 0 },
    'shin.R': { x: 10, y: 0, z: 0 },
    'thigh.L': { x: 10, y: 0, z: 0 },
    'hindCannon.L': { x: 6, y: 0, z: 0 },
    'hindPastern.L': { x: -18, y: 0, z: 0 },
    neck1: { x: 8, y: 0, z: 0 },
    head: { x: 6, y: 0, z: 0 },
    tail1: { x: -10, y: 0, z: 0 },
  },
  rear: {
    pelvis: { x: -40, y: 0, z: 0 },
    'thigh.L': { x: 58, y: 0, z: 0 },
    'thigh.R': { x: 54, y: 0, z: 0 },
    'shin.L': { x: -22, y: 0, z: 0 },
    'shin.R': { x: -20, y: 0, z: 0 },
    'hindCannon.L': { x: 6, y: 0, z: 0 },
    'hindCannon.R': { x: 8, y: 0, z: 0 },
    'upperArm.L': { x: -70, y: 0, z: 0 },
    'upperArm.R': { x: -58, y: 0, z: 0 },
    'forearm.L': { x: 10, y: 0, z: 0 },
    'forearm.R': { x: 20, y: 0, z: 0 },
    'cannon.L': { x: 105, y: 0, z: 0 },
    'cannon.R': { x: 95, y: 0, z: 0 },
    'pastern.L': { x: 35, y: 0, z: 0 },
    'pastern.R': { x: 30, y: 0, z: 0 },
    neck1: { x: -6, y: 0, z: 0 },
    neck2: { x: 6, y: 0, z: 0 },
    head: { x: 24, y: 0, z: 0 },
    tail1: { x: 25, y: 0, z: 0 },
  },
};
