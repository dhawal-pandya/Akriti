import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { Vector3, type Material, type Mesh } from 'three';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { FigureParts } from './figureParts';
import { sceneObjectNodes } from './SceneObjects';

export interface AkritiE2EHooks {
  /** Client (CSS pixel) coordinates of a joint, or null if unknown/behind camera. */
  projectJoint: (id: string) => { x: number; y: number } | null;
  /** Client coordinates of a point a fraction of the way from joint `a` to joint `b`. */
  projectBetween: (a: string, b: string, t: number) => { x: number; y: number } | null;
  /** World position of a joint (`id` or `limbId/id`). */
  jointWorld: (id: string) => [number, number, number] | null;
  /** World position of an item's object (attached or free in the scene), or null when it is not in the scene. */
  attachmentWorld: (id: string) => [number, number, number] | null;
  /** Client coordinates of an attachment's object. */
  projectAttachment: (id: string) => { x: number; y: number } | null;
  /** Ids of the extra-arm rigs currently in the scene, and whether each is shown. */
  limbRigs: () => { id: string; visible: boolean }[];
  /** The body's skin material (colour as #rrggbb, sRGB) and whether every extra arm shows that same material. */
  skin: () => { hex: string; material: string; armsMatch: boolean } | null;
  /** Points the camera at a joint (moved by `shift`) from `offset` (world metres), for close-up audits. */
  lookAtJoint: (id: string, offset: [number, number, number], shift?: [number, number, number]) => boolean;
}

declare global {
  interface Window {
    __akritiE2E?: AkritiE2EHooks;
  }
}

const ENABLED = typeof location !== 'undefined' && new URLSearchParams(location.search).has('e2e');

/**
 * Read-only hooks for Playwright, installed only when the URL has `?e2e`.
 * They let tests tap real body parts on screen instead of guessing pixels.
 */
export function TestHooks({ parts, bodyMesh }: { parts: FigureParts; bodyMesh: Mesh | null }) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);

  useEffect(() => {
    if (!ENABLED) return;
    const toClient = (world: Vector3) => {
      const p = world.clone().project(camera);
      if (p.z > 1) return null;
      const rect = gl.domElement.getBoundingClientRect();
      return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
    };
    const pos = (key: string) => {
      const [limbId, jointId] = key.includes('/') ? key.split('/') : [undefined, key];
      return parts.resolve({ jointId: jointId!, limbId })?.bone.getWorldPosition(new Vector3()) ?? null;
    };
    const itemPos = (id: string) => {
      const item = parts.items.get(id);
      if (item?.anchor.parent) return item.object.getWorldPosition(new Vector3());
      const free = sceneObjectNodes.get(id);
      return free?.parent ? free.getWorldPosition(new Vector3()) : null;
    };
    window.__akritiE2E = {
      projectJoint: (id) => {
        const p = pos(id);
        return p ? toClient(p) : null;
      },
      projectBetween: (a, b, t) => {
        const pa = pos(a);
        const pb = pos(b);
        return pa && pb ? toClient(pa.lerp(pb, t)) : null;
      },
      jointWorld: (id) => (pos(id)?.toArray() as [number, number, number] | undefined) ?? null,
      attachmentWorld: (id) => (itemPos(id)?.toArray() as [number, number, number] | undefined) ?? null,
      projectAttachment: (id) => {
        const p = itemPos(id);
        return p ? toClient(p) : null;
      },
      limbRigs: () => [...parts.rigs].map(([id, rig]) => ({ id, visible: rig.socket.visible })),
      skin: () => {
        const m = bodyMesh?.material as (Material & { color?: { getHexString: () => string } }) | undefined;
        if (!m?.color) return null;
        return { hex: `#${m.color.getHexString()}`, material: m.name, armsMatch: [...parts.rigs.values()].every((r) => r.mesh.material === m) };
      },
      lookAtJoint: (id, offset, shift = [0, 0, 0]) => {
        const p = pos(id);
        if (!p) return false;
        const target = p.add(new Vector3(...shift)).toArray() as [number, number, number];
        useWorkspaceStore.getState().requestCamera({ target, position: [target[0] + offset[0], target[1] + offset[1], target[2] + offset[2]] });
        return true;
      },
    };
    return () => {
      delete window.__akritiE2E;
    };
  }, [parts, bodyMesh, camera, gl]);

  return null;
}
