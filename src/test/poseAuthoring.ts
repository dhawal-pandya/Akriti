/**
 * Pose authoring from targets (Phase 6.5, node only): an arm is described by
 * where its wrist goes, which way its elbow points and which way the item it
 * holds (or its palm) faces; a second hand by the point of the held item it
 * grips. The solver finds joint values on the real skinned body, within the
 * anatomical limits. Output is plain joint data, stored and then checked by
 * tests, so the app never runs this.
 */
import { fitCollisionModel, overlaps, placeCapsules, type CollisionModel } from '../engine/posing/bodyCollision';
import { Vector3 } from 'three';
import { ASSET_MAP, defaultTransform, spunInHand } from '../data/assets/catalogue';
import { DRAW_POINTS } from '../data/presets/handShapes';
import { itemMatrix } from '../engine/posing/figureLinks';
import { minimise } from '../engine/posing/minimise';
import type { BodyProbe } from '../engine/rigging/bodyProbe';
import { getJointFrame } from '../engine/rigging/jointFrames';
import type { Attachment } from '../types/figure';
import type { Pose, Vec3 } from '../types/pose';

import type { ArmTarget, SecondHand, Side } from '../data/presets/actionPoses';
export type { ArmTarget, SecondHand, Side };

const v3 = (a: Vec3) => new Vector3(...a).normalize();

const held = (side: Side, assetId: string, body: string, spin = false): Attachment => {
  const asset = ASSET_MAP.get(assetId)!;
  const transform = defaultTransform(asset, `hand.${side}`, body);
  return { id: `held-${side}`, assetId, target: { jointId: `hand.${side}` }, transform: spin ? spunInHand(transform) : transform, visible: true };
};

/** An item held in each hand as the app attaches it (for measuring); `spin`: turned half round its handle. */
export function heldItems(holds: { side: Side; assetId: string; spin?: boolean }[], body: string): Attachment[] {
  return holds.map((h) => held(h.side, h.assetId, body, h.spin));
}

function armLength(probe: BodyProbe, side: Side): number {
  probe.set({}, [0, 0, 0]);
  return probe.pos(`upperArm.${side}`).distanceTo(probe.pos(`forearm.${side}`)) + probe.pos(`forearm.${side}`).distanceTo(probe.pos(`hand.${side}`));
}

const ARM_VARS = (s: Side) =>
  [
    [`upperArm.${s}`, 'x'],
    [`upperArm.${s}`, 'y'],
    [`upperArm.${s}`, 'z'],
    [`forearm.${s}`, 'x'],
    [`forearm.${s}`, 'y'],
    [`hand.${s}`, 'x'],
    [`hand.${s}`, 'y'],
    [`hand.${s}`, 'z'],
  ] as const;

function boundsOf(vars: readonly (readonly [string, 'x' | 'y' | 'z'])[]): [number, number][] {
  return vars.map(([id, axis]) => {
    const f = getJointFrame(id)[axis];
    return [f.min, f.max];
  });
}

function write(pose: Pose, vars: readonly (readonly [string, 'x' | 'y' | 'z'])[], x: number[]): void {
  vars.forEach(([id, axis], i) => {
    pose[id] = { ...(pose[id] ?? { x: 0, y: 0, z: 0 }), [axis]: x[i]! };
  });
}

/** Elbow direction: the elbow off the shoulder–wrist line, unit. */
function elbowDirection(probe: BodyProbe, side: Side): Vector3 {
  const s = probe.pos(`upperArm.${side}`);
  const e = probe.pos(`forearm.${side}`);
  const w = probe.pos(`hand.${side}`);
  const axis = w.clone().sub(s).normalize();
  const off = e.clone().sub(s);
  return off.sub(axis.multiplyScalar(off.dot(axis))).normalize();
}

/**
 * The grip axis and point of a hand: where an item held in it would sit, and its +Y. For a brace,
 * the point under the palm on the face it rests on, and the way into the face.
 */
function gripFrame(probe: BodyProbe, side: Side, body: string, hold?: SecondHand['hold']): { at: Vector3; axis: Vector3 } {
  const fist = held(side, hold === 'log' ? 'uprooted-tree' : hold === 'brace' ? 'boulder' : 'sword', body);
  if (hold === 'draw') {
    // The string in the hooked fingers' crease, running across them as a shaft runs through a fist.
    const [x, y, z] = DRAW_POINTS[body] ?? DRAW_POINTS['ubc-male']!;
    fist.transform = { ...fist.transform, position: [side === 'R' ? -x : x, y, z] };
  }
  const m = itemMatrix(probe, fist)!;
  return { at: new Vector3().setFromMatrixPosition(m), axis: new Vector3(0, 1, 0).transformDirection(m) };
}

/** Seeds for the arm search: a coarse grid over the shoulder and elbow. */
const SEEDS: number[][] = [];
for (const z of [-60, 0, 60]) for (const y of [-40, 40, 100]) for (const fy of [20, 90]) for (const x of [-60, 0, 60]) SEEDS.push([x, y, z, 0, fy, 0, 0, 0]);

/** A wider grid for hands that must meet a point with a set orientation (a second hand on a shaft). */
const WIDE_SEEDS: number[][] = [];
for (const z of [-60, -20, 20, 60]) for (const y of [-20, 30, 80, 120]) for (const fy of [10, 60, 110]) for (const x of [-80, -30, 30, 80]) WIDE_SEEDS.push([x, y, z, 0, fy, 0, 0, 0]);

function search(cost: (x: number[]) => number, bounds: [number, number][], start: number[], wide = false): number[] {
  const tried = [start, ...(wide ? WIDE_SEEDS : SEEDS)].map((s) => minimise(cost, s, bounds, 160, 1e-6));
  tried.sort((a, b) => cost(a) - cost(b));
  let best = tried[0]!;
  for (const c of tried.slice(0, 3)) {
    let x = minimise(cost, c, bounds, 900, 1e-8);
    x = minimise(cost, x, bounds, 600, 1e-9);
    if (cost(x) < cost(best)) best = x;
  }
  return best;
}

const round1 = (n: number) => Math.round(n * 10) / 10 + 0;

export interface ArmReport {
  side: Side;
  /** Wrist (or grip point) distance from its target, m. */
  position: number;
  /** Angle between the item / palm and its wanted direction, degrees. */
  angle: number;
  /** Angle of the elbow from its wanted direction, degrees. */
  elbow: number;
  /** A drawing hand: how far its palm is turned from the face, across the string, degrees. */
  face?: number;
}

/** `face`, where given, is part of the hand's orientation the item does not fix (a string can roll in the fingers). */
type Measure = () => { position: number; angle: number; elbow: number; face?: number };
const report = (side: Side, m: ReturnType<Measure>): ArmReport => ({
  side,
  position: m.position,
  angle: (m.angle * 180) / Math.PI,
  elbow: (m.elbow * 180) / Math.PI,
  ...(m.face === undefined ? {} : { face: (m.face * 180) / Math.PI }),
});

/** An arm's targets, fixed for `pose` (the torso as posed), and how far the arm is from them. */
function armProblem(probe: BodyProbe, pose: Pose, hips: Vec3, t: ArmTarget, items: Attachment[]): Measure {
  const len = armLength(probe, t.side);
  probe.set(pose, hips);
  const shoulder = probe.pos(`upperArm.${t.side}`);
  const target = shoulder.clone().add(v3(t.toward).multiplyScalar(t.reach * len));
  const item = items.find((a) => a.target.jointId === `hand.${t.side}`);
  return () => {
    const wrist = probe.pos(`hand.${t.side}`);
    let angle = 0;
    if (item && (t.item || t.itemFace)) {
      const m = itemMatrix(probe, item)!;
      if (t.item) angle = Math.max(angle, new Vector3(0, 1, 0).transformDirection(m).angleTo(v3(t.item)));
      if (t.itemFace) angle = Math.max(angle, new Vector3(0, 0, 1).transformDirection(m).angleTo(v3(t.itemFace)));
    } else if (t.palm) {
      const palm = probe.palm(t.side);
      angle = palm.normal.angleTo(v3(t.palm));
      if (t.fingers) angle = Math.max(angle, palm.fingers.angleTo(v3(t.fingers)));
    }
    const elbow = t.elbow ? elbowDirection(probe, t.side).angleTo(v3(t.elbow)) : 0;
    return { position: wrist.distanceTo(target), angle, elbow };
  };
}

/** A second hand's grip target on the other hand's item (as posed), and how far it is from it. */
function secondProblem(probe: BodyProbe, pose: Pose, hips: Vec3, t: SecondHand, items: Attachment[], body: string): Measure {
  const item = items.find((a) => a.target.jointId === `hand.${t.on.side}`)!;
  probe.set(pose, hips);
  const m = itemMatrix(probe, item)!;
  const target = new Vector3(...t.on.at).applyMatrix4(m);
  const axis = new Vector3(0, 1, 0).transformDirection(m);
  // A braced hand presses into the face: its palm's way in against the face's normal.
  const into = t.on.normal ? v3(t.on.normal).transformDirection(m).negate() : null;
  return () => {
    const g = gripFrame(probe, t.side, body, t.hold);
    const elbow = t.elbow ? elbowDirection(probe, t.side).angleTo(v3(t.elbow)) : 0;
    if (t.hold === 'brace') return { position: g.at.distanceTo(target), angle: g.axis.angleTo(into ?? axis), elbow };
    if (t.hold === 'log') {
      // Under the trunk, lying along it, the thumbs towards each other (as two hands hold a bar
      // overhead: turned the other way, the fingers would wrap the trunk's far side), and the palm
      // on the side the normal says.
      const along = g.axis.angleTo(axis.clone().negate());
      const palmInto = new Vector3(0, 0, 1).transformDirection(itemMatrix(probe, held(t.side, 'uprooted-tree', body))!);
      return { position: g.at.distanceTo(target), angle: Math.max(along, into ? palmInto.angleTo(into) : 0), elbow };
    }
    // The shaft (or string) runs through the fist either way.
    const out = { position: g.at.distanceTo(target), angle: Math.acos(Math.min(1, Math.abs(g.axis.dot(axis)))), elbow };
    if (t.hold !== 'draw') return out;
    // A string rolls freely in the hooked fingers, so the hand could hang palm out, the wrist bent back.
    // Drawn, the palm is turned to the face (across the string) and the back of the hand outward.
    const palm = probe.palm(t.side);
    const toFace = probe.pos('head').sub(palm.surface);
    toFace.sub(axis.clone().multiplyScalar(toFace.dot(axis))).normalize();
    const across = palm.normal.clone().sub(axis.clone().multiplyScalar(palm.normal.dot(axis))).normalize();
    return { ...out, face: across.angleTo(toFace) };
  };
}

/** How far a posed arm is from its targets. */
export function checkArm(probe: BodyProbe, pose: Pose, hips: Vec3, t: ArmTarget, items: Attachment[]): ArmReport {
  const measure = armProblem(probe, pose, hips, t, items);
  probe.set(pose, hips);
  return report(t.side, measure());
}

/** How far a posed second hand is from its grip. */
export function checkSecondHand(probe: BodyProbe, pose: Pose, hips: Vec3, t: SecondHand, items: Attachment[], body: string): ArmReport {
  const measure = secondProblem(probe, pose, hips, t, items, body);
  probe.set(pose, hips);
  return report(t.side, measure());
}

const collisionModels = new WeakMap<BodyProbe, CollisionModel>();
/** The probe's collision capsules (fitted once, at rest). */
function collisionModelOf(probe: BodyProbe): CollisionModel {
  let m = collisionModels.get(probe);
  if (!m) {
    probe.set({}, [0, 0, 0]);
    m = fitCollisionModel(probe);
    collisionModels.set(probe, m);
  }
  return m;
}

/** How far the arm being solved sinks into the body past resting contact (m, summed over parts). */
function armIntrusion(probe: BodyProbe, model: CollisionModel, side: Side): number {
  const mine = (key: string) => key.split('#')[0]!.split('|').some((p) => p.endsWith(`.${side}`) && /\/(upperArm|forearm|hand)\./.test(p));
  let sum = 0;
  for (const [key, depth] of overlaps(placeCapsules(model, (_g, id) => probe.boneMatrix(id)))) if (mine(key) && depth > INTRUSION_FREE) sum += depth - INTRUSION_FREE;
  return sum;
}
/** Overlap of the capsules' cores allowed while solving: resting contact, kept inside the checks' tolerance. */
const INTRUSION_FREE = 0.02;

function solveWith(probe: BodyProbe, pose: Pose, hips: Vec3, side: Side, measure: Measure, weights: { pos: number; angle: number; elbow: number }, wide = false, flex?: number): ArmReport {
  const vars = ARM_VARS(side);
  const model = collisionModelOf(probe);
  const trial = structuredClone(pose);
  const start = vars.map(([id, a]) => pose[id]?.[a] ?? 0);
  const cost = (x: number[]) => {
    write(trial, vars, x);
    probe.set(trial, hips);
    const m = measure();
    // Wrist and forearm twist near neutral unless needed.
    // A wrist flex asked for is held (the arm solves around it).
    const wrist = flex === undefined ? (x[7]! / 50) ** 2 : 40 * ((x[7]! - flex) / 50) ** 2;
    const rest = (x[5]! / 40) ** 2 + (x[6]! / 30) ** 2 + wrist + (x[3]! / 120) ** 2;
    // Never through the body: a hand into the neck, a forearm through the chest.
    const intrusion = armIntrusion(probe, model, side) / 0.003;
    const face = m.face === undefined ? 0 : 80 * (1 - Math.cos(m.face));
    return (m.position / weights.pos) ** 2 + weights.angle * (1 - Math.cos(m.angle)) + weights.elbow * (1 - Math.cos(m.elbow)) + face + 0.5 * rest + intrusion * intrusion;
  };
  const best = search(cost, boundsOf(vars), start, wide);
  write(pose, vars, best.map(round1));
  probe.set(pose, hips);
  return report(side, measure());
}

/** Solves one arm to its targets (the rest of `pose` stays). */
export function solveArm(probe: BodyProbe, pose: Pose, hips: Vec3, t: ArmTarget, items: Attachment[]): ArmReport {
  return solveWith(probe, pose, hips, t.side, armProblem(probe, pose, hips, t, items), { pos: 0.01, angle: 400, elbow: 60 }, false, t.flex);
}

/** Solves a second hand onto the item held in the other hand. */
export function solveSecondHand(probe: BodyProbe, pose: Pose, hips: Vec3, t: SecondHand, items: Attachment[], body: string): ArmReport {
  return solveWith(probe, pose, hips, t.side, secondProblem(probe, pose, hips, t, items, body), { pos: 0.006, angle: 300, elbow: 40 }, true);
}

/** The hips height that rests the lowest skin point on the floor (keeping the hips' X/Z). */
export function groundedHipsY(probe: BodyProbe, pose: Pose, hips: Vec3): number {
  probe.set(pose, [hips[0], 0, hips[2]]);
  return -probe.lowest();
}
