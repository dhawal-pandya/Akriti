/**
 * Test helper (node only): rebuilds a bundled GLB's node hierarchy as three.js
 * Object3D/Bone instances — and, on request, its skinned meshes — without
 * WebGL or texture decoding, so rig logic can be tested against the real
 * skeleton and geometry.
 */
import { join, resolve } from 'node:path';
import { NodeIO, type Accessor, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Group,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  Skeleton,
  SkinnedMesh,
  Vector3,
} from 'three';

const PUBLIC_DIR = resolve(import.meta.dirname, '../../public');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

function toAttribute(acc: Accessor): BufferAttribute {
  const size = acc.getElementSize();
  const n = acc.getCount();
  const out = new Float32Array(n * size);
  const el: number[] = [];
  for (let i = 0; i < n; i++) {
    acc.getElement(i, el);
    for (let k = 0; k < size; k++) out[i * size + k] = el[k]!;
  }
  return new BufferAttribute(out, size);
}

export async function loadSkeletonFromGlb(path: string, options: { meshes?: boolean } = {}): Promise<Group> {
  const doc = await io.read(join(PUBLIC_DIR, path));
  const jointNodes = new Set<Node>(doc.getRoot().listSkins().flatMap((s) => s.listJoints()));
  const root = new Group();
  const objects = new Map<Node, Object3D>();
  const skinned: { node: Node; mesh: SkinnedMesh }[] = [];
  const build = (node: Node, parent: Object3D) => {
    const obj = jointNodes.has(node) ? new Bone() : new Object3D();
    obj.name = node.getName();
    obj.position.fromArray(node.getTranslation());
    obj.quaternion.fromArray(node.getRotation());
    obj.scale.fromArray(node.getScale());
    parent.add(obj);
    objects.set(node, obj);
    const prim = options.meshes && node.getSkin() ? node.getMesh()?.listPrimitives()[0] : undefined;
    if (prim) {
      const g = new BufferGeometry();
      const names: Record<string, string> = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', JOINTS_0: 'skinIndex', WEIGHTS_0: 'skinWeight' };
      for (const [semantic, name] of Object.entries(names)) {
        const acc = prim.getAttribute(semantic);
        if (acc) g.setAttribute(name, toAttribute(acc));
      }
      const idx = prim.getIndices();
      if (idx) g.setIndex(Array.from(idx.getArray()!));
      const mesh = new SkinnedMesh(g, new MeshBasicMaterial());
      mesh.name = node.getName();
      obj.add(mesh);
      skinned.push({ node, mesh });
    }
    for (const child of node.listChildren()) build(child, obj);
  };
  for (const scene of doc.getRoot().listScenes()) for (const n of scene.listChildren()) build(n, root);
  root.updateMatrixWorld(true);
  for (const { node, mesh } of skinned) {
    const skin = node.getSkin()!;
    const bones = skin.listJoints().map((j) => objects.get(j) as Bone);
    const ibm = skin.getInverseBindMatrices();
    const inverses = bones.map((_, i) => new Matrix4().fromArray(ibm ? ibm.getElement(i, []) : new Matrix4().elements));
    mesh.bind(new Skeleton(bones, inverses), mesh.matrixWorld);
  }
  return root;
}

export function worldPos(obj: Object3D): Vector3 {
  obj.updateWorldMatrix(true, false);
  return new Vector3().setFromMatrixPosition(obj.matrixWorld);
}

export function findSkinnedMeshes(root: Object3D): SkinnedMesh[] {
  const out: SkinnedMesh[] = [];
  root.traverse((o) => {
    if ((o as SkinnedMesh).isSkinnedMesh) out.push(o as SkinnedMesh);
  });
  return out;
}
