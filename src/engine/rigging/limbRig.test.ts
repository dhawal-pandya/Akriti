// @vitest-environment node
import { MeshBasicMaterial, Vector3, type SkinnedMesh } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { findSkinnedMeshes, loadSkeletonFromGlb, worldPos } from '../../test/glbSkeleton';
import type { LimbAttach } from '../../types/figure';
import type { Pose } from '../../types/pose';
import { armChainIds } from './canonicalRig';
import { ARM_WEIGHT_THRESHOLD, buildArmTemplate, LimbRig, type ArmTemplate } from './limbRig';
import { applyPose, bindRig, type RigBinding } from './rigBinding';
import { UE_MANNEQUIN_MAPPING } from './rigMappings';

const DEFAULT: LimbAttach = { parentJoint: 'spine3', offset: [0, 0, 0], rotation: [0, 0, 0], scale: 1 };
const material = new MeshBasicMaterial();

let binding: RigBinding;
let body: SkinnedMesh;
let templates: Record<'L' | 'R', ArmTemplate>;

beforeAll(async () => {
  const root = await loadSkeletonFromGlb('models/ubc-male.glb', { meshes: true });
  binding = bindRig(root, UE_MANNEQUIN_MAPPING);
  body = findSkinnedMeshes(root).sort((a, b) => b.geometry.getAttribute('position').count - a.geometry.getAttribute('position').count)[0]!;
  templates = { L: buildArmTemplate(binding, body, 'L')!, R: buildArmTemplate(binding, body, 'R')! };
});

function makeLimb(side: 'L' | 'R', attach: LimbAttach = DEFAULT, pose: Pose = {}) {
  const limb = new LimbRig(templates[side], material, `t-${side}`);
  limb.mount(binding.bones.get(attach.parentJoint)!, binding.restInRoot.get(attach.parentJoint)!);
  limb.setAttach(attach);
  limb.applyPose(pose);
  binding.root.updateMatrixWorld(true);
  return limb;
}

function skinnedWorld(mesh: SkinnedMesh, v: number) {
  mesh.updateMatrixWorld(true);
  mesh.skeleton.update();
  return mesh.getVertexPosition(v, new Vector3()).applyMatrix4(mesh.matrixWorld);
}

const close = (a: Vector3, b: Vector3, eps = 1e-4) => expect(a.distanceTo(b)).toBeLessThan(eps);

describe('arm template', () => {
  it('is cut from the real body mesh for both sides', () => {
    for (const side of ['L', 'R'] as const) {
      const t = templates[side];
      expect(t.geometry.index!.count / 3).toBeGreaterThan(1000);
      expect(t.bones[0]!.id).toBe(`upperArm.${side}`);
      expect(t.bones.map((b) => b.id).filter(Boolean)).toEqual(expect.arrayContaining(armChainIds(side)));
      expect(t.cap?.radius).toBeGreaterThan(0.02);
      expect(t.cap!.radius).toBeLessThan(0.12);
    }
  });

  it('keeps only vertices that are mostly arm, with normalised chain weights', () => {
    const w = templates.L.geometry.getAttribute('skinWeight');
    const idx = templates.L.geometry.getAttribute('skinIndex');
    for (let v = 0; v < w.count; v++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        sum += w.getComponent(v, k);
        expect(idx.getComponent(v, k)).toBeLessThan(templates.L.bones.length);
      }
      expect(sum).toBeCloseTo(1, 4);
    }
    expect(ARM_WEIGHT_THRESHOLD).toBeGreaterThan(0);
  });
});

describe('LimbRig', () => {
  it('with the default attachment, coincides with the real arm — bones and skin', () => {
    applyPose(binding, { spine3: { x: 20, y: 10, z: -5 }, pelvis: { x: 0, y: 30, z: 0 } });
    const limb = makeLimb('L');
    for (const id of ['upperArm.L', 'forearm.L', 'hand.L', 'index3.L']) close(worldPos(limb.byId.get(id)!), worldPos(binding.bones.get(id)!));
    const t = templates.L;
    for (const i of [0, 123, 777, Math.floor(t.sourceIndex.length / 2), t.sourceIndex.length - 1]) {
      close(skinnedWorld(limb.mesh, i), skinnedWorld(body, t.sourceIndex[i]!), 1e-3);
    }
    limb.dispose();
  });

  it('pose values mean the same on an extra arm as on the base arm', () => {
    const arm: Pose = { 'upperArm.L': { x: 20, y: 40, z: -30 }, 'forearm.L': { x: 10, y: 90, z: 0 }, 'hand.L': { x: 0, y: 10, z: 30 } };
    applyPose(binding, arm);
    const limb = makeLimb('L', DEFAULT, arm);
    for (const id of ['forearm.L', 'hand.L', 'middle3.L']) close(worldPos(limb.byId.get(id)!), worldPos(binding.bones.get(id)!));
    limb.dispose();
  });

  it('mount angles act like a shoulder pose, and the elbow still hinges in the mounted frame', () => {
    applyPose(binding, { 'upperArm.L': { x: 15, y: 30, z: 40 }, 'forearm.L': { x: 0, y: 80, z: 0 } });
    const limb = makeLimb('L', { ...DEFAULT, rotation: [15, 30, 40] }, { 'forearm.L': { x: 0, y: 80, z: 0 } });
    close(worldPos(limb.byId.get('hand.L')!), worldPos(binding.bones.get('hand.L')!));
    limb.dispose();
  });

  it('offset moves the whole arm; scale lengthens it about the shoulder', () => {
    applyPose(binding, {});
    const limb = makeLimb('L', { ...DEFAULT, offset: [0.02, -0.1, -0.05], scale: 1.2 });
    const shoulder = worldPos(limb.byId.get('upperArm.L')!);
    close(shoulder, worldPos(binding.bones.get('upperArm.L')!).add(new Vector3(0.02, -0.1, -0.05)));
    const reach = worldPos(limb.byId.get('hand.L')!).distanceTo(shoulder);
    const baseReach = worldPos(binding.bones.get('hand.L')!).distanceTo(worldPos(binding.bones.get('upperArm.L')!));
    expect(reach / baseReach).toBeCloseTo(1.2, 4);
    limb.dispose();
  });

  it('a right arm with the same values is the mirror image of the left one', () => {
    applyPose(binding, {});
    const attach: LimbAttach = { ...DEFAULT, offset: [0.03, -0.12, -0.06], rotation: [10, 25, -20], scale: 0.9 };
    const l = makeLimb('L', attach, { 'forearm.L': { x: -10, y: 70, z: 0 }, 'index2.L': { x: 0, y: 0, z: 60 } });
    const r = makeLimb('R', attach, { 'forearm.R': { x: -10, y: 70, z: 0 }, 'index2.R': { x: 0, y: 0, z: 60 } });
    for (const base of ['forearm', 'hand', 'index3']) {
      const pl = worldPos(l.byId.get(`${base}.L`)!);
      const pr = worldPos(r.byId.get(`${base}.R`)!);
      close(pr, new Vector3(-pl.x, pl.y, pl.z), 2e-3); // body is only near-symmetric
    }
    l.dispose();
    r.dispose();
  });

  it('follows the torso joint it hangs from', () => {
    applyPose(binding, {});
    const limb = makeLimb('L', { ...DEFAULT, offset: [0, -0.1, -0.05] });
    const before = worldPos(limb.byId.get('hand.L')!);
    applyPose(binding, { spine3: { x: 30, y: 0, z: 0 } });
    binding.root.updateMatrixWorld(true);
    expect(worldPos(limb.byId.get('hand.L')!).distanceTo(before)).toBeGreaterThan(0.05);
    limb.dispose();
  });
});
