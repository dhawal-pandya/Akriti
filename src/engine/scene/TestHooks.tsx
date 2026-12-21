import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { Vector3 } from 'three';
import type { RigBinding } from '../rigging/rigBinding';

export interface AkritiE2EHooks {
  /** Client (CSS pixel) coordinates of a joint, or null if unknown/behind camera. */
  projectJoint: (id: string) => { x: number; y: number } | null;
  /** Client coordinates of a point a fraction of the way from joint `a` to joint `b`. */
  projectBetween: (a: string, b: string, t: number) => { x: number; y: number } | null;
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
export function TestHooks({ binding }: { binding: RigBinding }) {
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
    const pos = (id: string) => binding.bones.get(id)?.getWorldPosition(new Vector3()) ?? null;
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
    };
    return () => {
      delete window.__akritiE2E;
    };
  }, [binding, camera, gl]);

  return null;
}
