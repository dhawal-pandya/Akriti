import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import { Group, type Object3D } from 'three';
import { ASSET_MAP } from '../../data/assets/catalogue';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { instantiateAsset, setItemMetal } from '../attachments/proceduralAssets';

/** Rendered nodes of scene objects by id (read by the item gizmo and e2e hooks). */
export const sceneObjectNodes = new Map<string, Object3D>();

const DEG = Math.PI / 180;

/**
 * Items standing in the scene on their own (detached from the body). Built
 * from store data; selecting one selects the item like an attachment.
 */
export function SceneObjects() {
  const objects = useFigureStore((s) => s.sceneObjects);
  const bodyModelId = useFigureStore((s) => s.bodyModelId);
  const select = useWorkspaceStore((s) => s.pick);
  const invalidate = useThree((s) => s.invalidate);
  const root = useMemo(() => {
    const g = new Group();
    g.name = 'scene-objects';
    return g;
  }, []);

  useLayoutEffect(() => {
    const live = new Set(objects.map((o) => o.id));
    for (const [id, node] of sceneObjectNodes) {
      const o = objects.find((x) => x.id === id);
      if (!live.has(id) || node.userData.assetId !== o?.assetId || node.userData.bodyModelId !== bodyModelId || node.userData.metal !== (o?.metal ?? null)) {
        node.removeFromParent();
        sceneObjectNodes.delete(id);
      }
    }
    for (const o of objects) {
      let node = sceneObjectNodes.get(o.id);
      if (!node) {
        node = instantiateAsset(ASSET_MAP.get(o.assetId)?.source, bodyModelId).object;
        setItemMetal(node, o.metal);
        node.name = `scene-object:${o.id}`;
        node.userData = { attachmentId: o.id, assetId: o.assetId, bodyModelId, metal: o.metal ?? null };
        sceneObjectNodes.set(o.id, node);
        root.add(node);
      }
      const { position, rotation, scale } = o.transform;
      node.position.set(...position);
      node.rotation.set(rotation[0] * DEG, rotation[1] * DEG, rotation[2] * DEG, 'XYZ');
      node.scale.setScalar(scale);
      node.visible = o.visible;
    }
    invalidate();
  }, [objects, bodyModelId, root, invalidate]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    for (let o: Object3D | null = e.object; o; o = o.parent) {
      const id = o.userData.attachmentId as string | undefined;
      if (id) {
        e.stopPropagation();
        select({ kind: 'attachment', id });
        return;
      }
    }
  };

  return <primitive object={root} onClick={handleClick} />;
}
