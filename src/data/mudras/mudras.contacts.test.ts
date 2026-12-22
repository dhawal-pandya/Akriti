// @vitest-environment node
/**
 * Mudra accuracy on the real meshes (Phase 4): on every bundled body, each
 * mudra makes the contact and the orientation that define it. The thumb and
 * index tips meet; palms face out, up or down as described; Anjali's palms
 * touch; Dhyana's hands rest on each other in the lap. Checked on both hands:
 * values are side-symmetric, so the right hand mirrors the left.
 */
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BODY_MODELS } from '../models/bodyModels';
import { shapeOnSide, type Side } from '../presets/handShapes';
import { POSE_PRESET_MAP, presetPoseData } from '../presets/poses';
import { loadLab, type Lab } from '../../test/rigLab';
import type { Pose } from '../../types/pose';
import { MUDRA_MAP, MUDRAS, mudraVariant } from './mudras';

const BODIES = BODY_MODELS.map((m) => m.id);
const CM = 0.01;
const SIDES: Side[] = ['L', 'R'];
const up = new Vector3(0, 1, 0);
const front = new Vector3(0, 0, 1);

/** Fingertip estimate: past the last joint by most of the last phalanx. */
function tip(lab: Lab, digit: string, side: Side): Vector3 {
  const a = lab.pos(`${digit}2.${side}`);
  const b = lab.pos(`${digit}3.${side}`);
  return b.clone().add(b.clone().sub(a).multiplyScalar(digit === 'thumb' ? 0.85 : 0.9));
}

/** Pose with a mudra applied the way `applyMudra` does: base pose, fingers replaced, arm placed. */
function withMudra(base: Pose, id: string, body: string, sides: Side[]): Pose {
  const v = mudraVariant(MUDRA_MAP.get(id)!, body);
  const out: Pose = Object.fromEntries(Object.entries(base).filter(([k]) => !sides.some((s) => k.endsWith(`.${s}`) && /^(thumb|index|middle|ring|pinky)\d/.test(k))));
  for (const s of sides) {
    const arm = s === 'R' && v.armRight ? v.armRight : v.arm;
    Object.assign(out, shapeOnSide(s === 'R' && v.shapeRight ? v.shapeRight : v.shape, s));
    if (arm) Object.assign(out, shapeOnSide({ upperArm: arm.upperArm, forearm: arm.forearm, hand: arm.hand }, s));
  }
  return out;
}

/**
 * How deep Dhyana's hands go into something, in metres: the right hand into
 * the left hand or forearm below it, either hand behind the front of the
 * belly, or below the top of the legs. Each is a height field over 1.2 cm bins.
 */
function dhyanaPenetration(lab: Lab): number {
  const BIN = 0.012;
  const idx = (joints: string[], step: number) => joints.flatMap((j) => lab.vertexIndices(j, 0.3)).filter((_, i) => i % step === 0);
  const hand = (s: Side) => ['hand', ...['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap((d) => [1, 2, 3].map((n) => `${d}${n}`))].map((j) => `${j}.${s}`);
  const field = (pts: Vector3[], a: 'x' | 'y' | 'z', b: 'x' | 'y' | 'z', h: 'x' | 'y' | 'z') => {
    const m = new Map<string, number>();
    for (const p of pts) {
      const k = `${Math.floor(p[a] / BIN)},${Math.floor(p[b] / BIN)}`;
      m.set(k, Math.max(m.get(k) ?? -Infinity, p[h]));
    }
    return (x: number, y: number) => m.get(`${Math.floor(x / BIN)},${Math.floor(y / BIN)}`) ?? -Infinity;
  };
  const left = field(lab.vertices(idx([...hand('L'), 'forearm.L'], 1)), 'x', 'z', 'y');
  const belly = field(lab.vertices(idx(['pelvis', 'spine1', 'spine2'], 2)), 'x', 'y', 'z');
  const legs = field(lab.vertices(idx(['thigh.L', 'thigh.R', 'shin.L', 'shin.R', 'foot.L', 'foot.R'], 2)), 'x', 'z', 'y');
  const right = lab.vertices(idx(hand('R'), 3));
  const both = [...lab.vertices(idx(hand('L'), 3)), ...right];
  let depth = 0;
  for (const p of right) depth = Math.max(depth, left(p.x, p.z) - p.y);
  for (const p of both) depth = Math.max(depth, belly(p.x, p.y) - p.z, legs(p.x, p.z) - p.y);
  return depth;
}

const seat = (body: string) => presetPoseData(POSE_PRESET_MAP.get('yoga.easy-seat')!, body).joints;

describe('mudra library', () => {
  it('has the starter mudras, each with a description and a source', () => {
    for (const id of ['abhaya', 'varada', 'anjali', 'chin', 'jnana', 'dhyana', 'vitarka']) {
      const m = MUDRA_MAP.get(id);
      expect(m, id).toBeDefined();
      expect(m!.description.length).toBeGreaterThan(40);
      expect(m!.sources.length).toBeGreaterThan(0);
    }
    expect(new Set(MUDRAS.map((m) => m.id)).size).toBe(MUDRAS.length);
  });
});

describe.each(BODIES)('mudras on %s', (body) => {
  it.each(SIDES)('Chin, Jnana and Vitarka join the thumb and index tips (%s hand)', async (side) => {
    const lab = await loadLab(body);
    for (const id of ['chin', 'jnana', 'vitarka']) {
      lab.set(withMudra({}, id, body, [side]), [0, 0, 0]);
      expect.soft(tip(lab, 'index', side).distanceTo(tip(lab, 'thumb', side)), id).toBeLessThan(0.6 * CM);
    }
  });

  it.each(SIDES)('Abhaya: raised to shoulder height, palm out, fingers up (%s hand)', async (side) => {
    const lab = await loadLab(body);
    lab.set(withMudra({}, 'abhaya', body, [side]), [0, 0, 0]);
    const p = lab.palm(side);
    expect(p.normal.dot(front)).toBeGreaterThan(0.9);
    expect(p.fingers.dot(up)).toBeGreaterThan(0.9);
    expect(Math.abs(lab.pos(`hand.${side}`).y - lab.pos(`upperArm.${side}`).y)).toBeLessThan(8 * CM);
  });

  it.each(SIDES)('Varada: lowered, palm out, fingers down (%s hand)', async (side) => {
    const lab = await loadLab(body);
    lab.set(withMudra({}, 'varada', body, [side]), [0, 0, 0]);
    const p = lab.palm(side);
    expect(p.normal.dot(front)).toBeGreaterThan(0.85);
    expect(p.fingers.dot(up)).toBeLessThan(-0.85);
    expect(lab.pos(`hand.${side}`).y).toBeLessThan(lab.pos('pelvis').y + 0.15);
  });

  it.each(SIDES)('Vitarka: hand at chest height, palm out (%s hand)', async (side) => {
    const lab = await loadLab(body);
    lab.set(withMudra({}, 'vitarka', body, [side]), [0, 0, 0]);
    expect(lab.palm(side).normal.dot(front)).toBeGreaterThan(0.75);
    expect(Math.abs(lab.pos(`hand.${side}`).y - lab.pos('spine3').y)).toBeLessThan(8 * CM);
  });

  it.each(SIDES)('Chin palm faces up, Jnana palm faces down, both resting on the knee (%s hand)', async (side) => {
    const lab = await loadLab(body);
    for (const [id, dir] of [['chin', 1], ['jnana', -1]] as const) {
      lab.set(withMudra(seat(body), id, body, [side]), 'ground');
      expect.soft(lab.palm(side).normal.dot(up) * dir, id).toBeGreaterThan(0.9);
      const centre = lab.pos(`hand.${side}`).lerp(lab.pos(`middle1.${side}`), 0.5);
      const knee = lab.pos(`shin.${side}`);
      expect.soft(Math.hypot(centre.x - knee.x, centre.z - knee.z), `${id} over the knee`).toBeLessThan(5 * CM);
    }
  });

  it('Anjali presses the palms together (either hand applies both)', async () => {
    const lab = await loadLab(body);
    lab.set(withMudra({}, 'anjali', body, SIDES), [0, 0, 0]);
    expect(lab.palm('L').surface.distanceTo(lab.palm('R').surface)).toBeLessThan(2.5 * CM);
    expect(lab.palm('L').normal.dot(lab.palm('R').normal)).toBeLessThan(-0.9);
  });

  it.each(['seated', 'standing'])('Dhyana rests both hands palm up, right on left, clear of the body and of each other (%s)', async (posture) => {
    const lab = await loadLab(body);
    const joints = withMudra(posture === 'seated' ? seat(body) : {}, 'dhyana', body, SIDES);
    lab.set(joints, 'ground');
    const [l, r] = [lab.palm('L'), lab.palm('R')];
    expect(l.normal.dot(up)).toBeGreaterThan(0.85);
    expect(r.normal.dot(up)).toBeGreaterThan(0.85);
    expect(r.surface.y).toBeGreaterThan(l.surface.y);
    expect(r.surface.y - l.surface.y).toBeLessThan(5 * CM);
    expect(Math.hypot(r.surface.x - l.surface.x, r.surface.z - l.surface.z)).toBeLessThan(7 * CM);
    expect(dhyanaPenetration(lab)).toBeLessThan(0.5 * CM);
  });
});
