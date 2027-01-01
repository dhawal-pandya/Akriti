import { Group, InstancedBufferAttribute, InstancedMesh, Matrix4, type BufferGeometry, type Material, type Object3D } from 'three';

/** The group holding a scene's crowds (Phase 15.9): its meshes are instances of light copies. */
export const CROWD_NAME = 'akriti-crowd';

/** True for anything inside the crowds' group. */
export function inCrowd(o: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (p.name === CROWD_NAME) return true;
  return false;
}

function shown(o: Object3D | null): boolean {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

/**
 * The crowds for a 3D download: each light copy's mesh once, with where each
 * copy of it stands, its turn, size and shade (glTF instancing), so a host
 * costs about as much as one copy of each fighter.
 */
export function bakeCrowd(scene: Object3D): { root: Group; meshes: number; vertices: number } | null {
  const crowd = scene.getObjectByName(CROWD_NAME);
  if (!crowd || !shown(crowd)) return null;
  crowd.updateMatrixWorld(true);
  const root = new Group();
  root.name = 'Crowd';
  const looks = new Map<Material, Material>();
  const geometries = new Map<BufferGeometry, BufferGeometry>();
  const m = new Matrix4();
  let meshes = 0;
  let vertices = 0;
  crowd.traverse((o) => {
    if (!(o instanceof InstancedMesh) || !o.visible || o.count === 0) return;
    const source = o.material as Material;
    let look = looks.get(source);
    if (!look) {
      look = source.clone();
      looks.set(source, look);
    }
    const geometry = geometries.get(o.geometry) ?? o.geometry.clone();
    geometries.set(o.geometry, geometry);
    const copy = new InstancedMesh(geometry, look, o.count);
    copy.name = o.name;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m);
      copy.setMatrixAt(i, m.premultiply(o.matrixWorld));
    }
    if (o.instanceColor) copy.instanceColor = new InstancedBufferAttribute(Float32Array.from(o.instanceColor.array as ArrayLike<number>), 3);
    root.add(copy);
    meshes++;
    vertices += geometry.getAttribute('position').count;
  });
  return meshes ? { root, meshes, vertices } : null;
}
