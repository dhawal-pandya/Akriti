import { describe, expect, it } from 'vitest';
import { Bone, PerspectiveCamera } from 'three';
import { nearestBone, type PickBone } from './nearPick';

// A T-posed left arm seen from the front on a 400 × 800 phone canvas: shoulder → elbow → wrist.
function arm() {
  const shoulder = new Bone();
  shoulder.position.set(0.2, 1.45, 0);
  const elbow = new Bone();
  elbow.position.set(0.3, 0, 0);
  const wrist = new Bone();
  wrist.position.set(0.3, 0, 0);
  shoulder.add(elbow);
  elbow.add(wrist);
  shoulder.updateMatrixWorld(true);
  const bones: PickBone[] = [
    { jointId: 'upperArm.L', bone: shoulder, ends: [elbow] },
    { jointId: 'forearm.L', bone: elbow, ends: [wrist] },
    { jointId: 'hand.L', limbId: 'limb-1', bone: wrist, ends: [] },
  ];
  const camera = new PerspectiveCamera(35, 400 / 800, 0.05, 100);
  camera.position.set(0.4, 1.45, 4);
  camera.lookAt(0.4, 1.45, 0);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  const screen = (x: number, y: number) => {
    const v = { x, y };
    const p = new Bone().position.set(x, y, 0).clone().project(camera);
    return { x: ((p.x + 1) / 2) * 400, y: ((1 - p.y) / 2) * 800, v };
  };
  return { bones, camera, screen };
}

describe('picking the nearest bone after a missed tap (post-roadmap review #2)', () => {
  it('a tap just beside a thin upper arm picks the shoulder; beside the forearm, the elbow', () => {
    const { bones, camera, screen } = arm();
    const upper = screen(0.35, 1.45);
    expect(nearestBone(bones, upper.x, upper.y + 15, camera, 400, 800, 24)?.jointId).toBe('upperArm.L');
    const fore = screen(0.65, 1.45);
    expect(nearestBone(bones, fore.x, fore.y - 15, camera, 400, 800, 24)?.jointId).toBe('forearm.L');
  });

  it('an end joint (no child) is a point, and keeps the extra limb it belongs to', () => {
    const { bones, camera, screen } = arm();
    const hand = screen(0.8, 1.45);
    const near = nearestBone(bones, hand.x + 10, hand.y + 5, camera, 400, 800, 24);
    expect(near?.jointId).toBe('hand.L');
    expect(near?.limbId).toBe('limb-1');
  });

  it('a tap further than a fingertip from every bone picks nothing (it deselects, as before)', () => {
    const { bones, camera, screen } = arm();
    const upper = screen(0.35, 1.45);
    expect(nearestBone(bones, upper.x, upper.y + 40, camera, 400, 800, 24)).toBeNull();
    expect(nearestBone(bones, upper.x, upper.y + 15, camera, 400, 800, 12)).toBeNull();
  });

  it('bones behind the camera are never picked', () => {
    const { bones, camera } = arm();
    camera.position.set(0.4, 1.45, -4);
    camera.lookAt(0.4, 1.45, -10);
    camera.updateMatrixWorld(true);
    expect(nearestBone(bones, 200, 400, camera, 400, 800, 400)).toBeNull();
  });
});
