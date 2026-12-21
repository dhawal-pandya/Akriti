import type { Bone, BufferGeometry, Skeleton } from 'three';
import type { CanonicalJointId } from '../rigging/canonicalRig';

/**
 * Resolves a hit on a skinned mesh to the canonical joint the user meant.
 *
 * Sums the skin weights of the hit triangle's three vertices per bone and
 * picks the heaviest bone. If that bone is unmapped or not selectable (e.g.
 * a finger-tip bone in Phase 1), walks up its ancestors until a selectable
 * joint is found.
 */
export function pickJointFromFace(
  geometry: BufferGeometry,
  skeleton: Skeleton,
  face: { a: number; b: number; c: number },
  jointOfBone: ReadonlyMap<Bone, CanonicalJointId>,
  isSelectable: (id: CanonicalJointId) => boolean,
): CanonicalJointId | null {
  const skinIndex = geometry.getAttribute('skinIndex');
  const skinWeight = geometry.getAttribute('skinWeight');
  if (!skinIndex || !skinWeight) return null;

  const totals = new Map<number, number>();
  for (const v of [face.a, face.b, face.c]) {
    for (let k = 0; k < skinIndex.itemSize; k++) {
      const w = skinWeight.getComponent(v, k);
      if (w <= 0) continue;
      const bi = skinIndex.getComponent(v, k);
      totals.set(bi, (totals.get(bi) ?? 0) + w);
    }
  }

  let best = -1;
  let bestWeight = 0;
  for (const [bi, w] of totals) {
    if (w > bestWeight) {
      best = bi;
      bestWeight = w;
    }
  }
  if (best < 0) return null;

  for (let o: Bone | null = skeleton.bones[best] ?? null; o; o = (o.parent as Bone | null) ?? null) {
    if (!(o as Bone).isBone) break;
    const id = jointOfBone.get(o);
    if (id && isSelectable(id)) return id;
  }
  return null;
}
