import { Matrix4, Quaternion, Vector3 } from 'three';

/**
 * Frames the drape needs, read off a posed skeleton (Phase 5.8): capsules
 * and joints' anchor frames (figure axes carried by the joint,
 * as items are attached), all in figure space.
 */

const restRotation = new Map<Matrix4, Quaternion>();

/** A joint's anchor frame in figure space, from its bone matrix (figure space) and rest matrix (root space). */
export function anchorMatrix(bone: Matrix4, restInRoot: Matrix4, out = new Matrix4()): Matrix4 {
  let q = restRotation.get(restInRoot);
  if (!q) {
    q = new Quaternion();
    restInRoot.decompose(new Vector3(), q, new Vector3());
    restRotation.set(restInRoot, q);
  }
  return out.multiplyMatrices(bone, new Matrix4().makeRotationFromQuaternion(q.clone().invert()));
}

/** Posed capsules (the body's collision model) as flat data for the drape: a, b, r, rb per capsule. */
export function capsuleData(capsules: readonly { a: Vector3; b: Vector3; r: number; rb: number }[]): Float32Array {
  const out = new Float32Array(capsules.length * 8);
  capsules.forEach((c, i) => out.set([c.a.x, c.a.y, c.a.z, c.b.x, c.b.y, c.b.z, c.r, c.rb], i * 8));
  return out;
}

/** Joints soft items can pin to (the other hand of a held garland). */
export const PIN_JOINTS = ['hand.L', 'hand.R'] as const;
