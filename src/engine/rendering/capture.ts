import { Camera, Color, Mesh, OrthographicCamera, PerspectiveCamera, ShadowMaterial, Vector2, type Material, type Scene, type WebGLRenderer } from 'three';

/**
 * Renders the scene once more at an export size (Phase 7): the same renderer,
 * lights, tone mapping and colour handling as the screen, so the image matches
 * what is shown. The canvas is resized for one frame, copied, and restored
 * within the same task, so the screen never shows the export frame.
 */

export interface CaptureOptions {
  width: number;
  height: number;
  /** Clear to transparent instead of the scene's background colour. */
  transparent: boolean;
  /** With a transparent background: keep shadows on the floor (the floor itself is not drawn). */
  shadows: boolean;
}

/** The floor mesh (Viewport.tsx). */
export const FLOOR_NAME = 'akriti-floor';
/** A set's sky, ground and backdrop (Phase 15): left out of a see-through picture. */
export const SET_GROUP = 'akriti-set';

/**
 * The vertical field of view (degrees) that shows at least everything a
 * camera with `fov` shows at `screenAspect`, at a new `aspect`. A narrower
 * picture widens the view, so nothing on screen is cut off; a wider one keeps
 * the height and shows more at the sides.
 */
export function containedFov(fov: number, screenAspect: number, aspect: number): number {
  if (aspect >= screenAspect) return fov;
  const half = (fov * Math.PI) / 360;
  return (Math.atan((Math.tan(half) * screenAspect) / aspect) * 360) / Math.PI;
}

/** The same for an orthographic camera: half-width and half-height of the view. */
export function containedOrtho(halfW: number, halfH: number, aspect: number): { halfW: number; halfH: number } {
  const screenAspect = halfW / halfH;
  return aspect >= screenAspect ? { halfW: halfH * aspect, halfH } : { halfW, halfH: halfW / aspect };
}

/** Renders one export frame and returns it as a 2D canvas. */
export function captureFrame(gl: WebGLRenderer, scene: Scene, camera: Camera, options: CaptureOptions): HTMLCanvasElement {
  const { width, height } = options;
  const size = gl.getSize(new Vector2());
  const ratio = gl.getPixelRatio();
  const clearColour = gl.getClearColor(new Color());
  const clearAlpha = gl.getClearAlpha();
  const background = scene.background;
  const fog = scene.fog;
  const set = scene.getObjectByName(SET_GROUP);
  const setVisible = set?.visible ?? false;
  const floor = scene.getObjectByName(FLOOR_NAME) as Mesh | undefined;
  const floorState = floor ? { visible: floor.visible, material: floor.material } : null;
  let shadowMaterial: ShadowMaterial | null = null;

  const restoreCamera = frameCamera(camera, size.x / Math.max(1, size.y), width / height);
  try {
    if (options.transparent) {
      scene.background = null;
      scene.fog = null;
      if (set) set.visible = false;
      gl.setClearColor(0x000000, 0);
      if (floor) {
        if (options.shadows) {
          const current = floor.material as Material;
          // A solid floor becomes a shadow catcher; a shadow floor stays as it is.
          if (!(current instanceof ShadowMaterial)) {
            shadowMaterial = new ShadowMaterial({ opacity: 0.25, transparent: true, depthWrite: false });
            floor.material = shadowMaterial;
          }
        } else floor.visible = false;
      }
    }
    gl.setPixelRatio(1);
    gl.setSize(width, height, false);
    gl.render(scene, camera);
    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    const ctx = out.getContext('2d');
    if (!ctx) throw new Error('This browser cannot copy the image.');
    // Same task as the render: the drawing buffer is still there to copy.
    ctx.drawImage(gl.domElement, 0, 0);
    return out;
  } finally {
    scene.background = background;
    scene.fog = fog;
    if (set) set.visible = setVisible;
    gl.setClearColor(clearColour, clearAlpha);
    if (floor && floorState) {
      floor.visible = floorState.visible;
      floor.material = floorState.material;
    }
    shadowMaterial?.dispose();
    restoreCamera();
    gl.setPixelRatio(ratio);
    gl.setSize(size.x, size.y, false);
    gl.render(scene, camera);
  }
}

/** Adjusts the camera to the export's proportions (keeping all of the screen's view) and returns how to undo it. */
function frameCamera(camera: Camera, screenAspect: number, aspect: number): () => void {
  if (camera instanceof PerspectiveCamera) {
    const { fov, aspect: was } = camera;
    camera.fov = containedFov(fov, screenAspect, aspect);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    return () => {
      camera.fov = fov;
      camera.aspect = was;
      camera.updateProjectionMatrix();
    };
  }
  if (camera instanceof OrthographicCamera) {
    const { left, right, top, bottom } = camera;
    const cx = (left + right) / 2;
    const cy = (top + bottom) / 2;
    const fit = containedOrtho((right - left) / 2, (top - bottom) / 2, aspect);
    camera.left = cx - fit.halfW;
    camera.right = cx + fit.halfW;
    camera.top = cy + fit.halfH;
    camera.bottom = cy - fit.halfH;
    camera.updateProjectionMatrix();
    return () => {
      Object.assign(camera, { left, right, top, bottom });
      camera.updateProjectionMatrix();
    };
  }
  return () => {};
}

/** A canvas as a PNG file. */
export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The image could not be encoded.'))), 'image/png'));
}
