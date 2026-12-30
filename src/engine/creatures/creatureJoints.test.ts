import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { getJointFrame, hasJointFrame, isSelectableJoint, jointRotationToQuaternion, quaternionToJointRotation } from '../rigging/jointFrames';
import { mirrorPose } from '../../features/posing/poseOps';
import { limbJointIds } from '../../features/posing/poseOps';
import { jointRefLabel } from '../../features/figures/labels';
import { CREATURE_POSES } from '../../data/presets/creaturePoses';
import { buildBones, type CreatureBoneDef } from './creatureRig';
import { CREATURE_JOINT_MAP, getCreatureBody, jointSpecies } from './creatureJoints';
import { HORSE_BONES } from './horseRig';
import type { Pose } from '../../types/pose';

/** The horse's bones posed through the joint frames: where a bone's head (or a bone's tail) ends up. */
function posed(pose: Pose) {
  const { bones, byId } = buildBones(HORSE_BONES);
  for (const [id, bone] of byId) {
    const r = pose[`horse.${id}`];
    if (r) jointRotationToQuaternion(`horse.${id}`, r, bone.quaternion);
  }
  bones[0]!.updateMatrixWorld(true);
  const at = (id: string) => byId.get(id)!.getWorldPosition(new Vector3());
  const tip = (id: string) => {
    const def = HORSE_BONES.find((b) => b.id === id) as CreatureBoneDef;
    const t = def.tail!;
    return byId.get(id)!.localToWorld(new Vector3(t[0] - def.head[0], t[1] - def.head[1], t[2] - def.head[2]));
  };
  return { at, tip };
}

const x = (v: number) => ({ x: v, y: 0, z: 0 });
const y = (v: number) => ({ x: 0, y: v, z: 0 });
const z = (v: number) => ({ x: 0, y: 0, z: v });

describe('creature joints (Phase 14)', () => {
  it('names every horse bone but the root, with a frame, a label and its species', () => {
    const horse = getCreatureBody('horse')!;
    expect(horse.bones).toBe(HORSE_BONES);
    for (const b of HORSE_BONES) {
      const id = `horse.${b.id}`;
      if (b.id === 'root') {
        expect(CREATURE_JOINT_MAP.has(id)).toBe(false);
        continue;
      }
      expect(CREATURE_JOINT_MAP.get(id)?.label).toBe(b.label);
      expect(hasJointFrame(id)).toBe(true);
      expect(isSelectableJoint(id)).toBe(true);
      expect(jointSpecies(id)).toBe('horse');
    }
    // Every joint in the list once, and nothing else.
    const listed = horse.regions.flatMap((r) => r.joints);
    expect(new Set(listed).size).toBe(listed.length);
    expect(listed.sort()).toEqual([...CREATURE_JOINT_MAP.keys()].filter((id) => id.startsWith('horse.')).sort());
    // Never a human joint's name.
    expect(jointSpecies('upperArm.L')).toBeNull();
    expect(jointRefLabel({ jointId: 'horse.hindCannon.L' }, [])).toBe('Left hock');
  });

  it('turns each joint the way its label says (positive is the first word)', () => {
    const rest = posed({});
    const check = (joint: string, value: { x: number; y: number; z: number }, point: (p: ReturnType<typeof posed>) => Vector3, expected: (before: Vector3, after: Vector3) => boolean) => {
      const before = point(rest);
      const after = point(posed({ [`horse.${joint}`]: value }));
      expect(expected(before, after), `${joint} ${JSON.stringify(value)}: ${before.toArray().map((n) => n.toFixed(3))} → ${after.toArray().map((n) => n.toFixed(3))}`).toBe(true);
    };
    const fwd = (a: Vector3, b: Vector3) => b.z > a.z + 0.02;
    const back = (a: Vector3, b: Vector3) => b.z < a.z - 0.02;
    const up = (a: Vector3, b: Vector3) => b.y > a.y + 0.02;
    const down = (a: Vector3, b: Vector3) => b.y < a.y - 0.02;
    const left = (a: Vector3, b: Vector3) => b.x > a.x + 0.01;
    const right = (a: Vector3, b: Vector3) => b.x < a.x - 0.01;
    // The hindquarters rear the front up.
    check('pelvis', x(30), (p) => p.at('neck1'), up);
    check('pelvis', y(20), (p) => p.at('neck1'), left);
    // The neck lowers, turns and the head tucks in.
    check('neck1', x(30), (p) => p.at('head'), down);
    check('neck1', y(30), (p) => p.at('head'), left);
    check('head', x(30), (p) => p.tip('head'), back);
    // The back rounds (the front of it lowers).
    check('spine2', x(10), (p) => p.at('neck1'), down);
    // The tail lifts and swishes to the left.
    check('tail1', x(30), (p) => p.tip('tail3'), up);
    check('tail1', y(30), (p) => p.tip('tail3'), left);
    // An ear pricks forward.
    check('ear.L', x(30), (p) => p.tip('ear.L'), fwd);
    // The fore: the shoulder reaches forward, the elbow bends (the forearm forward), the knee and fetlock fold back.
    check('upperArm.L', x(30), (p) => p.at('cannon.L'), fwd);
    check('forearm.L', x(30), (p) => p.at('pastern.L'), fwd);
    check('cannon.L', x(60), (p) => p.at('hoof.L'), back);
    check('cannon.L', x(60), (p) => p.at('hoof.L'), up);
    check('pastern.L', x(60), (p) => p.tip('hoof.L'), back);
    // The hind: the hip reaches forward, the stifle folds back, the hock forward.
    check('thigh.L', x(30), (p) => p.at('hindCannon.L'), fwd);
    check('shin.L', x(30), (p) => p.at('hindPastern.L'), back);
    check('hindCannon.L', x(30), (p) => p.at('hindHoof.L'), fwd);
    // Out is away from the body on either side.
    check('upperArm.L', z(20), (p) => p.at('cannon.L'), left);
    check('upperArm.R', z(20), (p) => p.at('cannon.R'), right);
  });

  it('round-trips through the gizmo and mirrors as a key swap', () => {
    const r = { x: 40, y: -12, z: 8 };
    for (const id of ['horse.upperArm.R', 'horse.neck1', 'horse.tail2', 'horse.hindCannon.L']) {
      const back = quaternionToJointRotation(id, jointRotationToQuaternion(id, r));
      expect(back.x).toBeCloseTo(r.x, 1);
      expect(back.y).toBeCloseTo(r.y, 1);
      expect(back.z).toBeCloseTo(r.z, 1);
    }
    // A mirrored pose puts the same leg pose on the other side, and a centre joint's turn the other way.
    const pose = { 'horse.cannon.L': x(60), 'horse.neck1': { x: 10, y: 25, z: 0 } };
    expect(mirrorPose(pose)).toEqual({ 'horse.cannon.R': x(60), 'horse.neck1': { x: 10, y: -25, z: 0 } });
    const a = posed(pose);
    const b = posed(mirrorPose(pose));
    const hoofL = a.at('hoof.L');
    const hoofR = b.at('hoof.R');
    expect(hoofR.x).toBeCloseTo(-hoofL.x, 4);
    expect(hoofR.y).toBeCloseTo(hoofL.y, 4);
    expect(hoofR.z).toBeCloseTo(hoofL.z, 4);
    // Reset limb from the knee takes the knee, fetlock and hoof.
    expect(limbJointIds('horse.cannon.L')).toEqual(['horse.cannon.L', 'horse.pastern.L', 'horse.hoof.L']);
  });

  it("keeps every preset within the horse's joint limits", () => {
    for (const p of CREATURE_POSES) {
      for (const [id, r] of Object.entries(p.pose.joints)) {
        expect(jointSpecies(id), `${p.id}: ${id}`).toBe(p.body);
        const f = getJointFrame(id);
        for (const a of ['x', 'y', 'z'] as const) {
          expect(r![a], `${p.id}: ${id}.${a}`).toBeGreaterThanOrEqual(f[a].min);
          expect(r![a], `${p.id}: ${id}.${a}`).toBeLessThanOrEqual(f[a].max);
        }
      }
    }
  });
});
