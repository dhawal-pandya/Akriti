import { Matrix4, Vector3, type Object3D, type SkinnedMesh } from 'three';

const _v = new Vector3();
const _toRoot = new Matrix4();

/**
 * Lowest point of the posed, skinned figure in figure space (metres, Y up),
 * computed on the CPU from the actual deformed vertices. Bone matrices must
 * reflect the pose to measure, so the root's world matrices are refreshed here.
 */
export function lowestSkinnedPoint(root: Object3D, meshes: readonly SkinnedMesh[]): number {
  root.updateMatrixWorld(true);
  const rootInv = _toRoot.copy(root.matrixWorld).invert();
  let minY = Infinity;
  for (const mesh of meshes) {
    const count = mesh.geometry.getAttribute('position')?.count ?? 0;
    for (let i = 0; i < count; i++) {
      mesh.getVertexPosition(i, _v); // skinned, in mesh-local space
      _v.applyMatrix4(mesh.matrixWorld).applyMatrix4(rootInv);
      if (_v.y < minY) minY = _v.y;
    }
  }
  return minY;
}
