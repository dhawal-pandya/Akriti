import { Bone, Euler, MathUtils, Quaternion, Skeleton, SkinnedMesh, BufferGeometry, Group } from 'three';
import { describe, expect, it } from 'vitest';
import { applyPose, bindRig } from './rigBinding';
import { UE_MANNEQUIN_MAPPING } from './rigMappings';

/** Builds a minimal UE-named skeleton: root → pelvis → spine_01 → … with an arm and a leg. */
function buildSkeleton(names: string[]) {
  const group = new Group();
  const bones = names.map((n) => {
    const b = new Bone();
    b.name = n;
    b.quaternion.setFromEuler(new Euler(0.1, 0.2, 0.3));
    return b;
  });
  bones.reduce<Bone | Group>((parent, b) => (parent.add(b), b), group);
  const mesh = new SkinnedMesh(new BufferGeometry());
  mesh.bind(new Skeleton(bones));
  group.add(mesh);
  return { group, bones };
}

const CHAIN = ['root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'index_04_leaf_l'];

describe('bindRig', () => {
  it('maps source bones to canonical IDs and reports gaps', () => {
    const { group } = buildSkeleton(CHAIN);
    const { bones, report } = bindRig(group, UE_MANNEQUIN_MAPPING);
    expect(bones.get('upperArm.L')?.name).toBe('upperarm_l');
    expect(report.totalBones).toBe(CHAIN.length);
    expect(report.mapped).toHaveLength(CHAIN.length - 1);
    expect(report.unmappedSourceBones).toEqual(['index_04_leaf_l']);
    expect(report.missingRequired).toContain('head');
    expect(report.missingRequired).toContain('thigh.R');
    expect(report.supported).toBe(false);
  });

  it('records rest orientations as independent copies', () => {
    const { group, bones: srcBones } = buildSkeleton(CHAIN);
    const binding = bindRig(group, UE_MANNEQUIN_MAPPING);
    const restBefore = binding.rest.get('pelvis')!.clone();
    srcBones[1]!.quaternion.set(0, 0, 0, 1);
    expect(binding.rest.get('pelvis')!.equals(restBefore)).toBe(true);
  });
});

describe('applyPose', () => {
  it('applies offsets relative to rest orientation', () => {
    const { group } = buildSkeleton(CHAIN);
    const binding = bindRig(group, UE_MANNEQUIN_MAPPING);
    const rest = binding.rest.get('forearm.L')!.clone();

    applyPose(binding, { 'forearm.L': { x: 90, y: 0, z: 0 } });

    const expected = rest.clone().multiply(new Quaternion().setFromEuler(new Euler(MathUtils.degToRad(90), 0, 0)));
    expect(binding.bones.get('forearm.L')!.quaternion.angleTo(expected)).toBeLessThan(1e-6);
  });

  it('is idempotent — applying the same pose twice gives the same result', () => {
    const { group } = buildSkeleton(CHAIN);
    const binding = bindRig(group, UE_MANNEQUIN_MAPPING);
    const pose = { 'upperArm.L': { x: 10, y: 20, z: 30 } };
    applyPose(binding, pose);
    const first = binding.bones.get('upperArm.L')!.quaternion.clone();
    applyPose(binding, pose);
    expect(binding.bones.get('upperArm.L')!.quaternion.angleTo(first)).toBeLessThan(1e-6);
  });

  it('returns joints missing from the pose to rest', () => {
    const { group } = buildSkeleton(CHAIN);
    const binding = bindRig(group, UE_MANNEQUIN_MAPPING);
    applyPose(binding, { 'hand.L': { x: 45, y: 0, z: 0 } });
    applyPose(binding, {});
    expect(binding.bones.get('hand.L')!.quaternion.angleTo(binding.rest.get('hand.L')!)).toBeLessThan(1e-6);
  });

  it('ignores pose entries for joints the model lacks, and never touches unmapped bones', () => {
    const { group, bones } = buildSkeleton(CHAIN);
    const binding = bindRig(group, UE_MANNEQUIN_MAPPING);
    const leaf = bones[bones.length - 1]!;
    const leafBefore = leaf.quaternion.clone();
    const written = applyPose(binding, { head: { x: 30, y: 0, z: 0 } });
    expect(written).toBe(binding.bones.size);
    expect(leaf.quaternion.equals(leafBefore)).toBe(true);
  });
});
