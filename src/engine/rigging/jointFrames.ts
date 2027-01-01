import { Euler, MathUtils, Quaternion, type EulerOrder } from 'three';
import type { JointRotation } from '../../types/pose';
import { type CanonicalJointId } from './canonicalRig';
import { creatureFrame } from '../creatures/creatureJoints';

/**
 * Joint frames — how stored pose values become rotations (ADR 0005).
 *
 * Every joint rotates about the FIGURE's axes as they were in the rest pose,
 * carried along by the parent's motion (so a raised arm's elbow still bends
 * "forward" relative to the upper arm). Figure axes: +X = figure's left,
 * +Y = up, +Z = facing direction. Bone-local axes of the source file are
 * never exposed.
 *
 * Stored values are ANATOMICAL and side-symmetric: `{ z: 30 }` on either
 * shoulder means "raised 30°". For right-side joints the engine mirrors Y/Z
 * (reflection across the figure's mid-plane), which also makes mirroring a
 * pose a pure L↔R key swap.
 */

export type Axis = 'x' | 'y' | 'z';

export interface AxisDef {
  /** User-facing name; positive direction first, e.g. "Raise / lower". */
  label: string;
  /** Anatomical limits in degrees (applied when constraints are on). */
  min: number;
  max: number;
  /** Maps the anatomical value to a rotation about the figure axis: ±1. */
  sign: 1 | -1;
  /**
   * An axis that does not turn the bone but squashes it towards its head: at
   * `max` the bone is this fraction of its size along `squashAlong` (its own X
   * unless given), at 0 `squashAt0` of it (whole unless given). A cobra's hood
   * folds so as its ribs lie back (X, 1 → 0.3); a tongue is drawn in so (Z,
   * 0.02 → 1). Its value is not part of the joint's rotation.
   */
  squash?: number;
  squashAt0?: number;
  squashAlong?: Axis;
  /** The value's unit in the inspector (degrees if none). */
  unit?: string;
}

export interface JointFrameDef {
  /** Euler order for composing the three axis rotations (twist applied first). */
  order: EulerOrder;
  x: AxisDef;
  y: AxisDef;
  z: AxisDef;
  /** Whether users can pick this joint directly in Phase 1 (fingers: Phase 4). */
  selectable: boolean;
  /** Axes in UI order, primary motion first. */
  display: Axis[];
}

const ax = (label: string, min: number, max: number, sign: 1 | -1 = 1): AxisDef => ({ label, min, max, sign });

// Upright segments (bones along +Y): twist about Y first, then side-bend, then bend.
const spine = (bend: [number, number], turn: number, tilt: number): JointFrameDef => ({
  order: 'XZY',
  x: ax('Bend forward / back', bend[0], bend[1]),
  y: ax('Turn left / right', -turn, turn),
  z: ax('Tilt left / right', -tilt, tilt, -1),
  selectable: true,
  display: ['x', 'y', 'z'],
});

const finger = (curlMax: number): JointFrameDef => ({
  order: 'YZX',
  x: ax('Twist', -15, 15),
  y: ax('Towards thumb / little finger', -25, 25),
  z: ax('Curl / extend', -20, curlMax, -1),
  selectable: false,
  display: ['z', 'y', 'x'],
});

const thumb: JointFrameDef = {
  order: 'YZX',
  x: ax('Twist', -45, 45),
  y: ax('Across palm / out', -60, 60, -1),
  z: ax('Curl / extend', -30, 90, -1),
  selectable: false,
  display: ['z', 'y', 'x'],
};

/** Frames keyed by the side-less base name (`upperArm`, `index2`, `spine3`, …). */
const BASE_FRAMES: Record<string, JointFrameDef> = {
  root: {
    order: 'XYZ',
    x: ax('X', -180, 180),
    y: ax('Y', -180, 180),
    z: ax('Z', -180, 180),
    selectable: false,
    display: ['x', 'y', 'z'],
  },
  pelvis: {
    order: 'YXZ',
    x: ax('Tilt forward / back', -180, 180),
    y: ax('Turn left / right', -180, 180),
    z: ax('Lean left / right', -180, 180, -1),
    selectable: true,
    display: ['y', 'x', 'z'],
  },
  spine1: spine([-25, 40], 30, 25),
  spine2: spine([-25, 40], 30, 25),
  spine3: spine([-25, 35], 30, 25),
  neck: spine([-40, 50], 60, 35),
  head: spine([-35, 35], 50, 30),

  // Arms lie along ±X in the rest T-pose: twist about X first.
  clavicle: {
    order: 'YZX',
    x: ax('Twist', -10, 10),
    y: ax('Forward / back', -20, 25, -1),
    z: ax('Shrug up / down', -15, 30),
    selectable: true,
    display: ['z', 'y', 'x'],
  },
  upperArm: {
    order: 'YZX',
    x: ax('Twist', -90, 90),
    // Back limit −90 (not −45): with the arm lowered, a pure backward swing
    // (running, walking) needs y = −90; −45 only suits the raised T-pose arm.
    y: ax('Swing forward / back', -90, 130, -1),
    z: ax('Raise / lower', -100, 110),
    selectable: true,
    display: ['z', 'y', 'x'],
  },
  forearm: {
    order: 'YZX',
    x: ax('Twist', -90, 90),
    y: ax('Bend / straighten', -10, 150, -1),
    z: ax('Side bend', -15, 15),
    selectable: true,
    display: ['y', 'x', 'z'],
  },
  hand: {
    order: 'YZX',
    x: ax('Twist', -45, 45),
    y: ax('Tilt towards thumb / little finger', -30, 35, -1),
    z: ax('Flex / extend', -70, 80, -1),
    selectable: true,
    display: ['z', 'y', 'x'],
  },

  // Legs hang along −Y.
  thigh: {
    order: 'XZY',
    x: ax('Swing forward / back', -30, 125, -1),
    // External rotation (+) to 60°: a flexed hip turns out that far, which
    // cross-legged and lotus-type seats need; internal rotation stays 45°.
    y: ax('Twist', -45, 60),
    z: ax('Out / in', -30, 70),
    selectable: true,
    display: ['x', 'z', 'y'],
  },
  shin: {
    order: 'XZY',
    x: ax('Bend / straighten', -5, 150),
    y: ax('Twist', -20, 20),
    z: ax('Side bend', -10, 10),
    selectable: true,
    display: ['x', 'y', 'z'],
  },
  // Foot points along +Z: roll about Z first.
  foot: {
    order: 'YXZ',
    x: ax('Point / flex', -30, 55),
    y: ax('Turn out / in', -30, 30),
    z: ax('Roll', -30, 30),
    selectable: true,
    display: ['x', 'y', 'z'],
  },
  toes: {
    order: 'YXZ',
    x: ax('Curl / lift', -45, 40),
    y: ax('Turn', -10, 10),
    z: ax('Roll', -10, 10),
    selectable: false,
    display: ['x', 'y', 'z'],
  },

  thumb1: thumb,
  thumb2: { ...thumb, y: ax('Across palm / out', -20, 20, -1) },
  thumb3: { ...thumb, y: ax('Across palm / out', -15, 15, -1) },
  index1: finger(90),
  index2: finger(110),
  index3: finger(80),
  middle1: finger(90),
  middle2: finger(110),
  middle3: finger(80),
  ring1: finger(90),
  ring2: finger(110),
  ring3: finger(80),
  pinky1: finger(90),
  pinky2: finger(110),
  pinky3: finger(80),
};

export function baseJointName(id: CanonicalJointId): string {
  return id.replace(/\.(L|R)$/, '');
}

/** A joint's frame: the human rig's, or a creature's (`horse.cannon.L`, Phase 14). */
export function getJointFrame(id: CanonicalJointId): JointFrameDef {
  const base = baseJointName(id);
  const frame = BASE_FRAMES[base] ?? creatureFrame(base);
  if (!frame) throw new Error(`No joint frame for "${id}"`);
  return frame;
}

export function hasJointFrame(id: CanonicalJointId): boolean {
  const base = baseJointName(id);
  return base in BASE_FRAMES || creatureFrame(base) !== undefined;
}

export function isSelectableJoint(id: CanonicalJointId): boolean {
  return hasJointFrame(id) && getJointFrame(id).selectable;
}

const AXES: Axis[] = ['x', 'y', 'z'];

/** Clamps an anatomical rotation to the joint's limits. */
export function clampRotation(id: CanonicalJointId, r: JointRotation): JointRotation {
  const f = getJointFrame(id);
  const out = { ...r };
  for (const a of AXES) out[a] = MathUtils.clamp(r[a], f[a].min, f[a].max);
  return out;
}

/** Per-axis factor turning an anatomical value into a figure-axis angle. */
function axisFactor(id: CanonicalJointId, axis: Axis): number {
  // Right-side joints (`….R`, the human rig's and the creatures') mirror Y and Z.
  const mirror = id.endsWith('.R') && axis !== 'x' ? -1 : 1;
  return getJointFrame(id)[axis].sign * mirror;
}

const _euler = new Euler();

/** Anatomical rotation → quaternion about the (rest) figure axes. */
export function jointRotationToQuaternion(id: CanonicalJointId, r: JointRotation, target = new Quaternion()): Quaternion {
  const f = getJointFrame(id);
  _euler.set(
    f.x.squash ? 0 : MathUtils.degToRad(r.x * axisFactor(id, 'x')),
    f.y.squash ? 0 : MathUtils.degToRad(r.y * axisFactor(id, 'y')),
    f.z.squash ? 0 : MathUtils.degToRad(r.z * axisFactor(id, 'z')),
    f.order,
  );
  return target.setFromEuler(_euler);
}

const round = (n: number) => Math.round(n * 100) / 100 + 0; // +0 normalises -0

/** Inverse of `jointRotationToQuaternion` (used by the gizmo); a squashing axis keeps its value from `keep`. */
export function quaternionToJointRotation(id: CanonicalJointId, q: Quaternion, keep?: JointRotation): JointRotation {
  const f = getJointFrame(id);
  _euler.setFromQuaternion(q, f.order);
  return {
    x: f.x.squash ? (keep?.x ?? 0) : round(MathUtils.radToDeg(_euler.x) * axisFactor(id, 'x')),
    y: f.y.squash ? (keep?.y ?? 0) : round(MathUtils.radToDeg(_euler.y) * axisFactor(id, 'y')),
    z: f.z.squash ? (keep?.z ?? 0) : round(MathUtils.radToDeg(_euler.z) * axisFactor(id, 'z')),
  };
}

/** How a joint's squashing axes size its bone: the factors along its own X, Y and Z (1 where none). */
export function jointScale(id: CanonicalJointId, r: JointRotation): [number, number, number] {
  const f = getJointFrame(id);
  const s: [number, number, number] = [1, 1, 1];
  for (const a of ['x', 'y', 'z'] as const) {
    const q = f[a].squash;
    if (q === undefined) continue;
    const at0 = f[a].squashAt0 ?? 1;
    const k = ({ x: 0, y: 1, z: 2 } as const)[f[a].squashAlong ?? 'x'];
    s[k] *= at0 + (q - at0) * MathUtils.clamp(r[a] / f[a].max, 0, 1);
  }
  return s;
}
