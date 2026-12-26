// @vitest-environment node
import { Matrix4, MeshBasicMaterial, Quaternion, Vector3, type SkinnedMesh } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { findSkinnedMeshes, loadSkeletonFromGlb, worldPos } from '../../test/glbSkeleton';
import type { LimbAttach } from '../../types/figure';
import type { Pose } from '../../types/pose';
import { armChainIds } from './canonicalRig';
import { ARM_WEIGHT_THRESHOLD, buildArmTemplate, buildHeadTemplate, LimbRig, type ArmTemplate } from './limbRig';
import { addFaceMorphs } from './faceExpressions';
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

describe('head template and extra heads (Roadmap 2, Phase 11)', () => {
  let hb: RigBinding;
  let hbody: SkinnedMesh;
  let head: ArmTemplate;
  const HEAD_DEFAULT: LimbAttach = { parentJoint: 'spine3', offset: [0, 0, 0], rotation: [0, 0, 0], scale: 1 };

  beforeAll(async () => {
    const root = await loadSkeletonFromGlb('models/ubc-male.glb', { meshes: true });
    hb = bindRig(root, UE_MANNEQUIN_MAPPING);
    const meshes = findSkinnedMeshes(root).sort((a, b) => b.geometry.getAttribute('position').count - a.geometry.getAttribute('position').count);
    hbody = meshes[0]!;
    const toFigure = new Matrix4();
    const eyes = meshes.find((m) => /eye/i.test(m.name) && !/brow/i.test(m.name)) ?? null;
    const brows = meshes.find((m) => /brow/i.test(m.name)) ?? null;
    addFaceMorphs(hbody, brows, eyes, hb, toFigure);
    head = buildHeadTemplate(hb, hbody, meshes.slice(1))!;
  });

  function makeHead(side: 'L' | 'R', attach: LimbAttach = HEAD_DEFAULT, pose: Pose = {}) {
    const limb = new LimbRig(head, material, `h-${side}`, side);
    limb.mount(hb.bones.get(attach.parentJoint)!, hb.restInRoot.get(attach.parentJoint)!);
    limb.setAttach(attach);
    limb.applyPose(pose);
    hb.root.updateMatrixWorld(true);
    return limb;
  }

  it('is the head and the whole neck, with the eyes and brows, and the face morphs', () => {
    expect(head.kind).toBe('head');
    expect(head.bones.map((b) => b.id)).toEqual(['neck', 'head']);
    expect(head.pieces).toHaveLength(2);
    const names = Object.keys(head.geometry.morphAttributes.position ?? []).length;
    expect(names).toBeGreaterThan(0);
    expect((head.geometry.morphAttributes.position ?? []).some((a) => a.name.startsWith('akriti:face-'))).toBe(true);
    // A whole neck is grown down from the cut under the jaw, closed at the bottom, and skinned to the neck.
    const neckY = new Vector3().setFromMatrixPosition(hb.restInRoot.get('neck')!).y;
    const pos = head.geometry.getAttribute('position');
    let minY = Infinity;
    for (let i = 0; i < pos.count; i++) minY = Math.min(minY, pos.getY(i));
    expect(neckY - minY).toBeGreaterThan(0.04);
    expect(neckY - minY).toBeLessThan(0.15);
    expect(head.cap).toBeNull();
    const w = head.geometry.getAttribute('skinWeight');
    const idx = head.geometry.getAttribute('skinIndex');
    expect(idx.getX(pos.count - 1)).toBe(0);
    expect(w.getX(pos.count - 1)).toBe(1);
    expect(head.sourceIndex.length).toBe(pos.count);
  });

  it('with the default placement, coincides with the body’s own head and follows the chest', () => {
    applyPose(hb, { spine3: { x: 20, y: 10, z: -5 }, pelvis: { x: 0, y: 30, z: 0 } });
    const limb = makeHead('L');
    close(worldPos(limb.byId.get('head')!), worldPos(hb.bones.get('head')!));
    for (const i of [0, 101, 500, 900]) close(skinnedWorld(limb.mesh, i), skinnedWorld(hbody, head.sourceIndex[i]!), 1e-3);
    limb.dispose();
  });

  it('a right head with the same placement is the mirror image of the left one; turn and tilt go outward', () => {
    applyPose(hb, {});
    const attach: LimbAttach = { ...HEAD_DEFAULT, offset: [0.12, -0.02, -0.03], rotation: [5, 20, 8] };
    const l = makeHead('L', attach);
    const r = makeHead('R', attach);
    const pl = worldPos(l.byId.get('head')!);
    const pr = worldPos(r.byId.get('head')!);
    close(pr, new Vector3(-pl.x, pl.y, pl.z), 2e-3);
    // Turned out: the left head's face points to the figure's left (+X), the right one's to −X.
    const facing = (limb: LimbRig) => new Vector3(0, 0, 1).applyQuaternion(limb.byId.get('head')!.getWorldQuaternion(new Quaternion()).multiply(hb.bones.get('head')!.getWorldQuaternion(new Quaternion()).invert()));
    expect(facing(l).x).toBeGreaterThan(0.2);
    expect(facing(r).x).toBeLessThan(-0.2);
    // Tilted out: the top of the left head leans to +X.
    const up = (limb: LimbRig) => new Vector3(0, 1, 0).applyQuaternion(limb.byId.get('neck')!.getWorldQuaternion(new Quaternion()).multiply(hb.bones.get('neck')!.getWorldQuaternion(new Quaternion()).invert()));
    expect(up(l).x).toBeGreaterThan(0.05);
    expect(up(r).x).toBeLessThan(-0.05);
    l.dispose();
    r.dispose();
  });

  it('takes the expression, the head size and the neck length', () => {
    applyPose(hb, {});
    const limb = makeHead('L');
    limb.setFace('fierce', 0.6);
    const inf = (m: SkinnedMesh) => (m.morphTargetInfluences ?? []).reduce((s, v) => s + v, 0);
    expect(inf(limb.mesh)).toBeGreaterThan(1);
    const brows = limb.pieces.find((p) => Object.keys(p.morphTargetDictionary ?? {}).length);
    if (brows) expect(inf(brows)).toBeGreaterThan(0.5);
    const before = worldPos(limb.byId.get('head')!);
    limb.setShape({ armLength: 1, handSize: 1, headSize: 1.2, neckLength: 1.3 }, {});
    hb.root.updateMatrixWorld(true);
    expect(limb.byId.get('head')!.scale.x).toBeCloseTo(1.2, 5);
    expect(worldPos(limb.byId.get('head')!).y).toBeGreaterThan(before.y + 0.01);
    // Mass morphs never wipe the expression.
    limb.setShape({ armLength: 1, handSize: 1, headSize: 1, neckLength: 1 }, { weight: 0.5 });
    expect(inf(limb.mesh)).toBeGreaterThan(1);
    limb.dispose();
  });
});
