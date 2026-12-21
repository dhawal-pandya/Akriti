// @vitest-environment node
import { Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadSkeletonFromGlb, worldPos } from '../../test/glbSkeleton';
import type { Pose } from '../../types/pose';
import { CANONICAL_JOINTS, mirrorJointId } from './canonicalRig';
import {
  clampRotation,
  getJointFrame,
  isSelectableJoint,
  jointRotationToQuaternion,
  quaternionToJointRotation,
} from './jointFrames';
import { applyPose, bindRig, type RigBinding } from './rigBinding';
import { UE_MANNEQUIN_MAPPING } from './rigMappings';

describe('joint frame definitions', () => {
  it('exist for every canonical joint with sane limits', () => {
    for (const j of CANONICAL_JOINTS) {
      const f = getJointFrame(j.id);
      for (const a of ['x', 'y', 'z'] as const) {
        expect(f[a].min, `${j.id}.${a}`).toBeLessThanOrEqual(0);
        expect(f[a].max, `${j.id}.${a}`).toBeGreaterThanOrEqual(0);
        expect(f[a].label.length).toBeGreaterThan(0);
      }
    }
  });

  it('exposes the Phase 1 major joints as selectable, and not root or fingers', () => {
    for (const id of ['pelvis', 'spine1', 'spine3', 'neck', 'head', 'clavicle.L', 'upperArm.R', 'forearm.L', 'hand.R', 'thigh.L', 'shin.R', 'foot.L']) {
      expect(isSelectableJoint(id), id).toBe(true);
    }
    for (const id of ['root', 'index2.L', 'thumb1.R', 'toes.L']) expect(isSelectableJoint(id), id).toBe(false);
  });

  it('lists each axis exactly once in display order, primary motion first', () => {
    for (const j of CANONICAL_JOINTS) expect([...getJointFrame(j.id).display].sort(), j.id).toEqual(['x', 'y', 'z']);
    expect(getJointFrame('forearm.L').display[0]).toBe('y'); // elbow: bend first
    expect(getJointFrame('upperArm.R').display[0]).toBe('z'); // shoulder: raise/lower first
  });

  it('clamps to limits', () => {
    expect(clampRotation('shin.L', { x: 200, y: -50, z: 3 })).toEqual({ x: 150, y: -20, z: 3 });
  });

  it('round-trips anatomical rotation ↔ quaternion on both sides', () => {
    for (const id of ['upperArm.L', 'upperArm.R', 'thigh.R', 'spine2', 'hand.L', 'foot.R']) {
      const r = { x: 12, y: -23, z: 34 };
      const back = quaternionToJointRotation(id, jointRotationToQuaternion(id, r));
      expect(back.x).toBeCloseTo(r.x, 1);
      expect(back.y).toBeCloseTo(r.y, 1);
      expect(back.z).toBeCloseTo(r.z, 1);
    }
  });

  it('maps the same anatomical value to mirrored rotations on L and R', () => {
    const r = { x: 10, y: 20, z: 30 };
    const l = jointRotationToQuaternion('upperArm.L', r);
    const rr = jointRotationToQuaternion('upperArm.R', r);
    // Reflection across the YZ plane: (x, y, z, w) → (x, -y, -z, w)
    expect(rr.angleTo(new Quaternion(l.x, -l.y, -l.z, l.w))).toBeLessThan(1e-6);
  });
});

/**
 * Anatomical behaviour on the REAL bundled rig. Figure space: +X = figure's
 * left, +Y = up, +Z = forward.
 */
describe.each(['models/ubc-male.glb', 'models/ubc-female.glb'])('anatomy on %s', (path) => {
  let binding: RigBinding;
  const pos = (id: string) => worldPos(binding.bones.get(id)!);
  const pose = (p: Pose) => {
    applyPose(binding, p);
    binding.root.updateMatrixWorld(true);
  };

  beforeAll(async () => {
    binding = bindRig(await loadSkeletonFromGlb(path), UE_MANNEQUIN_MAPPING);
  });

  it('rest pose is a symmetric T-pose facing +Z', () => {
    pose({});
    expect(pos('hand.L').x).toBeGreaterThan(0.5);
    expect(pos('hand.R').x).toBeLessThan(-0.5);
    expect(pos('toes.L').z).toBeGreaterThan(pos('foot.L').z);
  });

  it('shoulder "raise" +90 puts the hand above the shoulder; −85 lowers it to the side', () => {
    pose({ 'upperArm.L': { x: 0, y: 0, z: 90 } });
    expect(pos('hand.L').y - pos('upperArm.L').y).toBeGreaterThan(0.4);
    pose({ 'upperArm.L': { x: 0, y: 0, z: -85 }, 'upperArm.R': { x: 0, y: 0, z: -85 } });
    expect(pos('upperArm.L').y - pos('hand.L').y).toBeGreaterThan(0.4);
    expect(pos('upperArm.R').y - pos('hand.R').y).toBeGreaterThan(0.4);
  });

  it('shoulder "swing forward" moves the hand forward on both sides', () => {
    pose({ 'upperArm.L': { x: 0, y: 80, z: 0 }, 'upperArm.R': { x: 0, y: 80, z: 0 } });
    expect(pos('hand.L').z).toBeGreaterThan(0.3);
    expect(pos('hand.R').z).toBeGreaterThan(0.3);
  });

  it('elbow "bend" brings the hand forward of the elbow (arm at side)', () => {
    pose({ 'upperArm.L': { x: 0, y: 0, z: -85 }, 'forearm.L': { x: 0, y: 0, z: 0 } });
    const straight = pos('hand.L').z;
    pose({ 'upperArm.L': { x: 0, y: 0, z: -85 }, 'forearm.L': { x: 0, y: 90, z: 0 } });
    expect(pos('hand.L').z - straight).toBeGreaterThan(0.15);
  });

  it('hip "swing forward" moves the knee forward; knee "bend" moves the ankle back', () => {
    pose({ 'thigh.L': { x: 80, y: 0, z: 0 } });
    expect(pos('shin.L').z - pos('thigh.L').z).toBeGreaterThan(0.3);
    pose({ 'shin.R': { x: 90, y: 0, z: 0 } });
    expect(pos('foot.R').z - pos('shin.R').z).toBeLessThan(-0.3);
  });

  it('hip "out" abducts each leg away from the midline', () => {
    pose({ 'thigh.L': { x: 0, y: 0, z: 40 }, 'thigh.R': { x: 0, y: 0, z: 40 } });
    expect(pos('foot.L').x).toBeGreaterThan(0.3);
    expect(pos('foot.R').x).toBeLessThan(-0.3);
  });

  it('spine "bend forward" moves the head forward; head "turn left" turns the face to +X', () => {
    pose({});
    const headRest = pos('head');
    pose({ spine2: { x: 30, y: 0, z: 0 } });
    expect(pos('head').z - headRest.z).toBeGreaterThan(0.1);
    pose({});
    const head = binding.bones.get('head')!;
    const restQ = head.getWorldQuaternion(new Quaternion());
    pose({ head: { x: 0, y: 60, z: 0 } });
    const delta = head.getWorldQuaternion(new Quaternion()).multiply(restQ.invert());
    // The face's forward direction (+Z at rest) now points towards the figure's left (+X).
    const fwd = new Vector3(0, 0, 1).applyQuaternion(delta);
    expect(fwd.x).toBeCloseTo(Math.sin(Math.PI / 3), 2);
  });

  it('a child keeps its bend relative to a moving parent', () => {
    pose({ 'forearm.L': { x: 0, y: 90, z: 0 } });
    const elbowToHand = pos('hand.L').sub(pos('forearm.L'));
    const shoulderToElbow = pos('forearm.L').sub(pos('upperArm.L'));
    const angleRest = elbowToHand.angleTo(shoulderToElbow);
    pose({ 'upperArm.L': { x: 0, y: 0, z: 70 }, 'forearm.L': { x: 0, y: 90, z: 0 } });
    const angleRaised = pos('hand.L').sub(pos('forearm.L')).angleTo(pos('forearm.L').sub(pos('upperArm.L')));
    expect(angleRaised).toBeCloseTo(angleRest, 3);
  });

  it('mirrored poses produce mirror-image positions', () => {
    const r = { x: 15, y: 35, z: -40 };
    pose({ 'upperArm.L': r, 'forearm.L': { x: 0, y: 60, z: 0 } });
    const left = pos('hand.L');
    pose({ [mirrorJointId('upperArm.L')]: r, 'forearm.R': { x: 0, y: 60, z: 0 } });
    const right = pos('hand.R');
    expect(right.x).toBeCloseTo(-left.x, 2);
    expect(right.y).toBeCloseTo(left.y, 2);
    expect(right.z).toBeCloseTo(left.z, 2);
  });
});
