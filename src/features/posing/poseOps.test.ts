// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { CANONICAL_JOINTS, mirrorJointId } from '../../engine/rigging/canonicalRig';
import { applyPose, bindRig, type RigBinding } from '../../engine/rigging/rigBinding';
import { UE_MANNEQUIN_MAPPING } from '../../engine/rigging/rigMappings';
import { loadSkeletonFromGlb, worldPos } from '../../test/glbSkeleton';
import type { Pose, PoseData } from '../../types/pose';
import { copyLimbToOtherSide, limbJointIds, mirrorPose, mirrorPoseData, plainPose, posesEqual } from './poseOps';

const ASYMMETRIC: PoseData = {
  joints: {
    pelvis: { x: 8, y: 20, z: -10 },
    spine2: { x: 15, y: -12, z: 9 },
    head: { x: -5, y: 30, z: 6 },
    'upperArm.L': { x: 20, y: 40, z: -30 },
    'forearm.L': { x: -10, y: 70, z: 5 },
    'thigh.R': { x: 60, y: 15, z: 20 },
    'shin.R': { x: 80, y: 0, z: 0 },
    'index2.L': { x: 0, y: 5, z: 60 },
  },
  hips: [0.07, -0.2, 0.05],
};

describe('mirrorPose (pure)', () => {
  it('swaps side joints and keeps their side-symmetric values', () => {
    const m = mirrorPose(ASYMMETRIC.joints);
    expect(m['upperArm.R']).toEqual(ASYMMETRIC.joints['upperArm.L']);
    expect(m['upperArm.L']).toBeUndefined();
    expect(m['thigh.L']).toEqual(ASYMMETRIC.joints['thigh.R']);
  });

  it('reflects centre joints: X kept, Y and Z negated', () => {
    expect(mirrorPose(ASYMMETRIC.joints).pelvis).toEqual({ x: 8, y: -20, z: 10 });
  });

  it('flips the hips sideways only', () => {
    expect(mirrorPoseData(ASYMMETRIC).hips).toEqual([-0.07, -0.2, 0.05]);
  });

  it('is an involution and never mutates its input', () => {
    const before = structuredClone(ASYMMETRIC);
    expect(mirrorPoseData(mirrorPoseData(ASYMMETRIC))).toEqual(ASYMMETRIC);
    expect(ASYMMETRIC).toEqual(before);
  });

  it('never produces negative zero (stable JSON / equality)', () => {
    const m = mirrorPose({ spine1: { x: 10, y: 0, z: 0 } });
    expect(Object.is(m.spine1!.y, -0)).toBe(false);
  });
});

describe('limb helpers', () => {
  it('limbJointIds covers the joint and all descendants', () => {
    const ids = limbJointIds('upperArm.L');
    expect(ids).toContain('forearm.L');
    expect(ids).toContain('index3.L');
    expect(ids).not.toContain('upperArm.R');
    expect(ids).not.toContain('clavicle.L');
  });

  it('copyLimbToOtherSide copies the limb mirrored, clears posed joints missing on the source, keeps the rest', () => {
    const pose: Pose = {
      'upperArm.L': { x: 1, y: 2, z: 3 },
      'forearm.R': { x: 0, y: 90, z: 0 }, // will be cleared: source forearm.L is at rest
      head: { x: 5, y: 0, z: 0 },
    };
    const out = copyLimbToOtherSide(pose, 'upperArm.L');
    expect(out['upperArm.R']).toEqual({ x: 1, y: 2, z: 3 });
    expect(out['forearm.R']).toBeUndefined();
    expect(out['upperArm.L']).toEqual({ x: 1, y: 2, z: 3 });
    expect(out.head).toEqual({ x: 5, y: 0, z: 0 });
    expect(copyLimbToOtherSide(pose, 'head')).toBe(pose);
  });

  it('posesEqual treats missing joints as rest', () => {
    expect(posesEqual({ head: { x: 0, y: 0, z: 0 } }, {})).toBe(true);
    expect(posesEqual({ head: { x: 1, y: 0, z: 0 } }, {})).toBe(false);
  });

  it('plainPose drops undefined entries and copies values', () => {
    const src: Pose = { head: { x: 1, y: 2, z: 3 }, neck: undefined };
    const out = plainPose(src);
    expect(out).toEqual({ head: { x: 1, y: 2, z: 3 } });
    expect(out.head).not.toBe(src.head);
  });
});

describe('mirroring on the real rig', () => {
  let binding: RigBinding;
  beforeAll(async () => {
    binding = bindRig(await loadSkeletonFromGlb('models/ubc-male.glb'), UE_MANNEQUIN_MAPPING);
  });

  const positions = (data: PoseData) => {
    applyPose(binding, data.joints, data.hips);
    binding.root.updateMatrixWorld(true);
    const out = new Map<string, ReturnType<typeof worldPos>>();
    for (const j of CANONICAL_JOINTS) {
      const bone = binding.bones.get(j.id);
      if (bone) out.set(j.id, worldPos(bone));
    }
    return out;
  };

  it('a mirrored pose (incl. centre twists and hips offset) is the exact reflection of the original', () => {
    const original = positions(ASYMMETRIC);
    const mirrored = positions(mirrorPoseData(ASYMMETRIC));
    for (const [id, p] of original) {
      const q = mirrored.get(mirrorJointId(id))!;
      expect(q.x).toBeCloseTo(-p.x, 2);
      expect(q.y).toBeCloseTo(p.y, 2);
      expect(q.z).toBeCloseTo(p.z, 2);
    }
  });

  it('the hips offset moves the whole body in figure space', () => {
    const rest = positions({ joints: {}, hips: [0, 0, 0] });
    const moved = positions({ joints: {}, hips: [0.1, -0.3, 0.2] });
    for (const id of ['head', 'hand.L', 'foot.R']) {
      expect(moved.get(id)!.x - rest.get(id)!.x).toBeCloseTo(0.1, 4);
      expect(moved.get(id)!.y - rest.get(id)!.y).toBeCloseTo(-0.3, 4);
      expect(moved.get(id)!.z - rest.get(id)!.z).toBeCloseTo(0.2, 4);
    }
  });
});
