import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import type { Camera, Scene, WebGLRenderer } from 'three';

/** What an export needs from the live viewport. */
export interface ViewportHandle {
  gl: WebGLRenderer;
  scene: Scene;
  camera: Camera;
  /** The viewport's size on screen in drawing pixels (CSS pixels × the renderer's pixel ratio). */
  size: { width: number; height: number };
}

let current: (() => ViewportHandle) | null = null;

/** The live viewport, or null when there is no working 3D view. */
export function viewportHandle(): ViewportHandle | null {
  return current ? current() : null;
}

/** Registers the viewport for exports (rendered inside the Canvas). */
export function ExportBridge() {
  const get = useThree((s) => s.get);
  useEffect(() => {
    const read = () => {
      const s = get();
      const ratio = s.gl.getPixelRatio();
      return { gl: s.gl, scene: s.scene, camera: s.camera, size: { width: Math.round(s.size.width * ratio), height: Math.round(s.size.height * ratio) } };
    };
    current = read;
    return () => {
      if (current === read) current = null;
    };
  }, [get]);
  return null;
}
