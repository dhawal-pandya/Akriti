/**
 * Test helper (node only): rebuilds a bundled GLB's node hierarchy as three.js
 * Object3D/Bone instances, without WebGL or texture decoding, so rig logic can
 * be tested against the real skeleton.
 */
import { join, resolve } from 'node:path';
import { NodeIO, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { Bone, Group, Object3D, Vector3 } from 'three';

const PUBLIC_DIR = resolve(import.meta.dirname, '../../public');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

export async function loadSkeletonFromGlb(path: string): Promise<Group> {
  const doc = await io.read(join(PUBLIC_DIR, path));
  const jointNodes = new Set<Node>(doc.getRoot().listSkins().flatMap((s) => s.listJoints()));
  const root = new Group();
  const build = (node: Node, parent: Object3D) => {
    const obj = jointNodes.has(node) ? new Bone() : new Object3D();
    obj.name = node.getName();
    obj.position.fromArray(node.getTranslation());
    obj.quaternion.fromArray(node.getRotation());
    obj.scale.fromArray(node.getScale());
    parent.add(obj);
    for (const child of node.listChildren()) build(child, obj);
  };
  for (const scene of doc.getRoot().listScenes()) for (const n of scene.listChildren()) build(n, root);
  root.updateMatrixWorld(true);
  return root;
}

export function worldPos(obj: Object3D): Vector3 {
  obj.updateWorldMatrix(true, false);
  return new Vector3().setFromMatrixPosition(obj.matrixWorld);
}
