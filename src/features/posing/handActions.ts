import type { Contact } from '../../types/contact';
import { solveOnFigure } from './contactActions';
import { MUDRA_MAP, mudraVariant, type ArmPlacement, type MudraDefinition } from '../../data/mudras/mudras';
import {
  FINGER_JOINT_BASES,
  HAND_JOINT_BASES,
  shapeFromSide,
  type Digit,
  type HandShape,
  type Side,
} from '../../data/presets/handShapes';
import { clampRotation } from '../../engine/rigging/jointFrames';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep } from '../../store/historyStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { JointRef, LimbInstance } from '../../types/figure';
import { isZeroRotation, ZERO_ROTATION, type JointRotation, type Pose } from '../../types/pose';

/**
 * Hand editing (Phase 4): apply shapes and mudras, copy a hand to another
 * hand, reset a hand, and per-finger curl / spread shortcuts.
 *
 * A *hand* is the wrist of the base rig (`hand.L`, `hand.R`) or of an
 * additional arm. All operations write the same pose data as the joint
 * sliders and gizmo, through one store update per call, as one undo step.
 */

export interface HandRef {
  side: Side;
  /** Additional arm id; absent for the base rig's hands. */
  limbId?: string;
}

const FINGER_BASE_RE = /^(thumb|index|middle|ring|pinky)[123]$/;

/** The hand a selected joint belongs to, when it is a wrist or a finger joint. */
export function handOfJoint(ref: JointRef): HandRef | null {
  const [base, side] = ref.jointId.split('.') as [string, Side | undefined];
  if (side !== 'L' && side !== 'R') return null;
  if (base !== 'hand' && !FINGER_BASE_RE.test(base)) return null;
  return { side, limbId: ref.limbId };
}

export function sameHand(a: HandRef, b: HandRef): boolean {
  return a.side === b.side && (a.limbId ?? '') === (b.limbId ?? '');
}

/** Every hand of the figure: the two natural hands, then each additional arm's. */
export function allHands(limbs: readonly LimbInstance[]): HandRef[] {
  return [{ side: 'L' }, { side: 'R' }, ...limbs.filter((l) => l.template === 'arm').map((l) => ({ side: l.side, limbId: l.id }))];
}

function poseOf(hand: HandRef): Pose | undefined {
  const s = useFigureStore.getState();
  return hand.limbId ? s.limbs.find((l) => l.id === hand.limbId)?.pose : s.pose;
}

/** The hand's current configuration (wrist + fingers), side-less. */
export function readHand(hand: HandRef, bases: readonly string[] = HAND_JOINT_BASES): HandShape {
  return shapeFromSide(poseOf(hand) ?? {}, hand.side, bases);
}

const limited = (id: string, r: JointRotation) => (useWorkspaceStore.getState().limitsEnabled ? clampRotation(id, r) : r);

/**
 * Writes side-less joint values onto a hand's side. `replace` lists base
 * joints that are cleared first (back to rest) so the result is exactly the
 * given configuration, not a blend with the previous one.
 */
function writeJoints(pose: Pose, side: Side, values: HandShape, replace: readonly string[] = []): Pose {
  const next = { ...pose };
  for (const b of replace) delete next[`${b}.${side}`];
  for (const [b, v] of Object.entries(values)) {
    const id = `${b}.${side}`;
    const r = limited(id, v);
    if (isZeroRotation(r)) delete next[id];
    else next[id] = { x: r.x, y: r.y, z: r.z };
  }
  return next;
}

/** Applies several hand writes in one store update. Unknown arms are ignored. */
function commit(writes: { hand: HandRef; values: HandShape; replace?: readonly string[] }[], finish?: (pose: Pose) => Pose): void {
  const s = useFigureStore.getState();
  let pose = s.pose;
  let limbs = s.limbs;
  for (const w of writes) {
    if (w.hand.limbId) {
      limbs = limbs.map((l) => (l.id === w.hand.limbId ? { ...l, pose: writeJoints(l.pose, l.side, w.values, w.replace) } : l));
    } else {
      pose = writeJoints(pose, w.hand.side, w.values, w.replace);
    }
  }
  if (finish) pose = finish(pose);
  asHistoryStep(() => useFigureStore.setState({ pose, limbs }));
}

const armValues = (a: ArmPlacement | undefined): HandShape => (a ? { upperArm: a.upperArm, forearm: a.forearm, hand: a.hand } : {});

/**
 * Gives a hand a shape: every finger joint is replaced, so joints the shape
 * leaves out return to rest. With `wrist`, the wrist is set too (to rest if
 * the shape has none).
 */
export function applyHandShape(hand: HandRef, shape: HandShape, options: { wrist?: boolean } = {}): void {
  const replace = options.wrist ? HAND_JOINT_BASES : FINGER_JOINT_BASES;
  const values = Object.fromEntries(Object.entries(shape).filter(([b]) => replace.includes(b)));
  commit([{ hand, values, replace }]);
}

/**
 * Applies a mudra to a hand. The finger shape always applies; with
 * `placeArm`, the customary shoulder / elbow / wrist placement does too.
 * Two-handed mudras (Anjali, Dhyana) set both natural hands when applied to
 * either of them; on an additional arm's hand they set that hand alone.
 */
export function applyMudra(hand: HandRef, mudra: MudraDefinition | string, options: { placeArm?: boolean } = {}): boolean {
  const m = typeof mudra === 'string' ? MUDRA_MAP.get(mudra) : mudra;
  if (!m) return false;
  const v = mudraVariant(m, useFigureStore.getState().bodyModelId);
  const placeArm = options.placeArm ?? true;
  const shapeFor = (side: Side) => (side === 'R' && v.shapeRight ? v.shapeRight : v.shape);
  const armFor = (side: Side) => (placeArm ? armValues(side === 'R' && v.armRight ? v.armRight : v.arm) : {});
  const write = (h: HandRef) => ({ hand: h, values: { ...shapeFor(h.side), ...armFor(h.side) }, replace: FINGER_JOINT_BASES });
  const sides: Side[] = m.hands === 'both' && !hand.limbId ? ['L', 'R'] : [hand.side];
  // Contacts (fingertips meeting, palms pressed) are re-established on this body. Natural hands only.
  const contacts: Contact[] = hand.limbId
    ? []
    : (m.contacts ?? []).flatMap((c): Contact[] => (c.kind === 'palms' ? [{ kind: 'palms' }] : sides.map((side) => ({ kind: 'tips', side, a: c.a, b: c.b }))));
  const finish = contacts.length ? (pose: Pose) => solveOnFigure(pose, useFigureStore.getState().hips, contacts) : undefined;
  if (m.hands === 'both' && !hand.limbId) commit([write({ side: 'L' }), write({ side: 'R' })], finish);
  else commit([write(hand)], finish);
  return true;
}

/**
 * Copies one hand's configuration (fingers, and the wrist unless `wrist` is
 * false) onto another hand. Values are side-symmetric, so copying to the
 * opposite side mirrors the gesture.
 */
export function copyHand(from: HandRef, to: HandRef, options: { wrist?: boolean } = {}): void {
  if (sameHand(from, to)) return;
  const bases = options.wrist === false ? FINGER_JOINT_BASES : HAND_JOINT_BASES;
  commit([{ hand: to, values: readHand(from, bases), replace: bases }]);
}

/** Fingers (and, with `wrist`, the wrist) back to rest. */
export function resetHand(hand: HandRef, options: { wrist?: boolean } = { wrist: true }): void {
  commit([{ hand, values: {}, replace: options.wrist ? HAND_JOINT_BASES : FINGER_JOINT_BASES }]);
}

// ---- per-finger shortcuts --------------------------------------------------

/**
 * Curl of each joint at 100 %: a closed fist for the fingers; for the thumb,
 * the two outer joints bent fully across the palm.
 */
const FULL_CURL: Record<Digit, [number, number, number]> = {
  thumb: [0, 60, 70],
  index: [85, 100, 65],
  middle: [85, 100, 65],
  ring: [85, 100, 65],
  pinky: [85, 100, 65],
};

/** How curled a finger is, 0–100 % (the mean over its joints that curl). */
export function fingerCurl(hand: HandRef, digit: Digit): number {
  const shape = readHand(hand, [1, 2, 3].map((n) => `${digit}${n}`));
  const parts = FULL_CURL[digit]
    .map((full, i) => (full ? (shape[`${digit}${i + 1}`]?.z ?? 0) / full : null))
    .filter((v): v is number => v !== null);
  return Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100);
}

/** Curls a finger's joints together to `percent` of a full curl (other axes kept). */
export function setFingerCurl(hand: HandRef, digit: Digit, percent: number): void {
  if (!Number.isFinite(percent)) return;
  const current = readHand(hand, [1, 2, 3].map((n) => `${digit}${n}`));
  const values: HandShape = {};
  FULL_CURL[digit].forEach((full, i) => {
    if (!full) return;
    const b = `${digit}${i + 1}`;
    values[b] = { ...(current[b] ?? ZERO_ROTATION), z: Math.round((full * percent) / 100) };
  });
  commit([{ hand, values }]);
}

/** Fan of the four fingers at spread 1: index towards the thumb, little finger away. */
const SPREAD_FAN: Record<Exclude<Digit, 'thumb'>, number> = { index: -1, middle: -0.2, ring: 0.45, pinky: 1 };
export const SPREAD_MAX = 20;

/** Spreads (positive) or closes (negative) the fingers, in degrees at the little finger. */
export function setFingerSpread(hand: HandRef, degrees: number): void {
  if (!Number.isFinite(degrees)) return;
  const current = readHand(hand, ['index1', 'middle1', 'ring1', 'pinky1']);
  const values: HandShape = {};
  for (const [f, k] of Object.entries(SPREAD_FAN)) {
    values[`${f}1`] = { ...(current[`${f}1`] ?? ZERO_ROTATION), y: Math.round(degrees * k) };
  }
  commit([{ hand, values }]);
}

/** One axis of one finger joint (side-less base, e.g. `index2`), in degrees: the Fingers panel's per-joint sliders. */
export function setHandJoint(hand: HandRef, base: string, axis: 'x' | 'y' | 'z', degrees: number): void {
  if (!Number.isFinite(degrees)) return;
  const current = readHand(hand, [base])[base] ?? ZERO_ROTATION;
  commit([{ hand, values: { [base]: { ...current, [axis]: Math.round(degrees) } } }]);
}

export function handJoint(hand: HandRef, base: string): JointRotation {
  return readHand(hand, [base])[base] ?? ZERO_ROTATION;
}

export function fingerSpread(hand: HandRef): number {
  return readHand(hand, ['pinky1']).pinky1?.y ?? 0;
}

/** Whether a hand has any finger posed (used to label "posed" hands). */
export function handIsPosed(hand: HandRef): boolean {
  return Object.keys(readHand(hand, FINGER_JOINT_BASES)).length > 0;
}

