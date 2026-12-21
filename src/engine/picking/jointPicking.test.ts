import { Bone, BufferGeometry, Float32BufferAttribute, Skeleton, Uint16BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { pickJointFromFace } from './jointPicking';

function setup() {
  const hand = new Bone();
  const finger = new Bone();
  const tip = new Bone();
  const forearm = new Bone();
  forearm.add(hand);
  hand.add(finger);
  finger.add(tip);
  const skeleton = new Skeleton([forearm, hand, finger, tip]);
  const jointOfBone = new Map<Bone, string>([
    [forearm, 'forearm.L'],
    [hand, 'hand.L'],
    [finger, 'index1.L'],
  ]);
  const geometry = new BufferGeometry();
  // 3 vertices; weights given per test.
  geometry.setAttribute('position', new Float32BufferAttribute(new Array(9).fill(0), 3));
  return { skeleton, jointOfBone, geometry };
}

function setWeights(geometry: BufferGeometry, idx: number[][], w: number[][]) {
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(idx.flat(), 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(w.flat(), 4));
}

const selectable = (id: string) => !id.startsWith('index');
const face = { a: 0, b: 1, c: 2 };

describe('pickJointFromFace', () => {
  it('picks the bone with the largest summed weight across the triangle', () => {
    const { skeleton, jointOfBone, geometry } = setup();
    setWeights(
      geometry,
      [[0, 1, 0, 0], [0, 1, 0, 0], [0, 1, 0, 0]],
      [[0.7, 0.3, 0, 0], [0.2, 0.8, 0, 0], [0.1, 0.9, 0, 0]],
    );
    expect(pickJointFromFace(geometry, skeleton, face, jointOfBone, selectable)).toBe('hand.L');
  });

  it('walks up from unselectable or unmapped bones to the nearest selectable joint', () => {
    const { skeleton, jointOfBone, geometry } = setup();
    setWeights(geometry, [[3, 0, 0, 0], [3, 0, 0, 0], [2, 0, 0, 0]], [[1, 0, 0, 0], [1, 0, 0, 0], [1, 0, 0, 0]]);
    expect(pickJointFromFace(geometry, skeleton, face, jointOfBone, selectable)).toBe('hand.L');
  });

  it('returns null without skinning data', () => {
    const { skeleton, jointOfBone, geometry } = setup();
    expect(pickJointFromFace(geometry, skeleton, face, jointOfBone, selectable)).toBeNull();
  });
});
