// @vitest-environment node
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SCENE_TEMPLATE_MAP } from '../../data/scenes/sceneTemplates';
import { sceneDocument } from '../../features/scenes/sceneDocument';
import { plainPose } from '../../features/posing/poseOps';
import { buildShapedLab, loadLab, type Lab } from '../../test/rigLab';
import type { Attachment } from '../../types/figure';
import type { Pose } from '../../types/pose';
import { itemMatrix, itemPoint, LINK_TOLERANCE, solveLink } from './figureLinks';

/** The trishul held in both hands (Trident ready), on the body the scene uses. */
async function twoHanded() {
  const f = sceneDocument(SCENE_TEMPLATE_MAP.get('single.trishul')!).figures[0]!;
  const lab: Lab = f.shape ? await buildShapedLab(f.bodyModelId).then((s) => s.reshape(f.shape!.values)) : await loadLab(f.bodyModelId);
  const joints = plainPose(f.pose.joints);
  const item = f.attachments.find((a) => a.assetId === 'trishul')! as Attachment;
  return { lab, joints, hips: f.pose.hips, attachments: f.attachments as Attachment[], item };
}

/** The left palm in the trishul's own frame. */
function palmOnItem(lab: Lab, item: Attachment) {
  return lab.palm('L').surface.clone().applyMatrix4(itemMatrix(lab, item)!.invert());
}

describe('two-handed weapons in contacts (post-roadmap review #11)', () => {
  it('when a contact moves the arm that holds the trishul, the other hand grips it again', { timeout: 120_000 }, async () => {
    const { lab, joints, hips, attachments, item } = await twoHanded();
    expect(item.target.jointId).toBe('hand.R');
    lab.set(joints, hips);
    const before = palmOnItem(lab, item);
    expect(Math.hypot(before.x, before.z)).toBeLessThan(0.09); // the scene's left hand is on the shaft
    // A contact: the trishul's tip 20 cm further forward and 10 cm higher.
    const tip = itemPoint(lab, attachments, 'R', 'tip')!.at;
    const goal = { point: tip.clone().add(new Vector3(0, 0.1, 0.2)), normal: null, radius: 0 };
    const r = solveLink(lab, joints, hips, attachments, { kind: 'item', side: 'R', point: 'tip' }, goal, { limits: true });
    expect(r.changed).toBe(true);
    expect(r.error).toBeLessThanOrEqual(LINK_TOLERANCE);
    // The left arm moved with it, and its palm is back on the shaft: where it was, or slid a little along it.
    expect(r.joints['upperArm.L']).not.toEqual(joints['upperArm.L']);
    lab.set(r.joints, hips);
    const after = palmOnItem(lab, item);
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.03);
    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(0.27);
    lab.set({}, 'ground');
  });

  it('a hand that was not on the item is left where it was', { timeout: 120_000 }, async () => {
    const { lab, joints, hips, attachments } = await twoHanded();
    // The left arm hangs by the side, off the shaft.
    const apart: Pose = { ...joints, 'upperArm.L': { x: 0, y: 0, z: -70 }, 'forearm.L': { x: 0, y: 0, z: 0 } };
    const tip = (lab.set(apart, hips), itemPoint(lab, attachments, 'R', 'tip')!.at);
    const goal = { point: tip.clone().add(new Vector3(0, 0.1, 0.2)), normal: null, radius: 0 };
    const r = solveLink(lab, apart, hips, attachments, { kind: 'item', side: 'R', point: 'tip' }, goal, { limits: true });
    expect(r.changed).toBe(true);
    for (const id of ['upperArm.L', 'forearm.L', 'hand.L']) expect(r.joints[id]).toEqual(apart[id]);
    lab.set({}, 'ground');
  });
});
