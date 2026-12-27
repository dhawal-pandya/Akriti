import { Vector3 } from 'three';
import { captureFrame, canvasToPng } from '../../engine/rendering/capture';
import { viewportHandle } from '../../engine/scene/ExportBridge';
import { downloadBlob, fileStem } from '../../export/download';
import { bakeScene, rigScene, toGlb } from '../../export/modelExport';
import { useCompositionStore } from '../../store/compositionStore';
import { showNotice, useProjectStore } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { imageDimensions, useExportSettings, type ImageDimensions } from './exportSettings';

/**
 * Image and 3D model export (Phase 7). Both hide the grid, guides, gizmos and
 * selection marks for the capture (`capturing`), work from the live viewport,
 * and save a file without any server.
 */

let busy = false;

/** Two animation frames: React has committed and the viewport re-rendered without the marks. */
const settle = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

/** The largest image edge this device's GPU can draw. */
function maxSide(): number {
  const handle = viewportHandle();
  if (!handle) return 4096;
  const ctx = handle.gl.getContext();
  const renderbuffer = ctx.getParameter(ctx.MAX_RENDERBUFFER_SIZE) as number;
  const viewport = ctx.getParameter(ctx.MAX_VIEWPORT_DIMS) as Int32Array;
  return Math.min(handle.gl.capabilities.maxTextureSize, renderbuffer, viewport[0]!, viewport[1]!);
}

/** The image size the current settings give on this screen and device. */
export function currentImageDimensions(): ImageDimensions | null {
  const handle = viewportHandle();
  if (!handle) return null;
  return imageDimensions(useExportSettings.getState().settings, handle.size, maxSide());
}

async function withCapture<T>(work: () => T | Promise<T>): Promise<T> {
  const w = useWorkspaceStore.getState();
  w.setCapturing(true);
  try {
    await settle();
    return await work();
  } finally {
    useWorkspaceStore.getState().setCapturing(false);
  }
}

const projectStem = () => fileStem(useProjectStore.getState().name);

/** Saves the view as a PNG at the chosen size, shape and background. */
export async function exportImage(): Promise<boolean> {
  const handle = viewportHandle();
  if (!handle) {
    showNotice('error', 'The 3D view is not available, so there is nothing to save as an image.');
    return false;
  }
  if (busy) return false;
  busy = true;
  try {
    const settings = useExportSettings.getState().settings;
    const dims = imageDimensions(settings, handle.size, maxSide());
    const canvas = await withCapture(() => {
      const { gl, scene, camera } = viewportHandle() ?? handle;
      return captureFrame(gl, scene, camera, { width: dims.width, height: dims.height, transparent: settings.background === 'transparent', shadows: settings.shadows });
    });
    const blob = await canvasToPng(canvas);
    downloadBlob(`${projectStem()}.png`, blob);
    showNotice('info', `Saved a ${dims.width} × ${dims.height} image${dims.reduced ? ' (made smaller to fit this device)' : ''}.`);
    return true;
  } catch (e) {
    showNotice('error', `Couldn't save the image. ${e instanceof Error ? e.message : String(e)}`);
    return false;
  } finally {
    busy = false;
  }
}

/**
 * Saves the composition as a GLB: figures posed, extra arms, hair and items,
 * as static meshes; or, rigged (Settings → Export), each figure with its
 * skeleton, to pose again in Blender.
 */
export async function exportModel(): Promise<boolean> {
  const handle = viewportHandle();
  if (!handle) {
    showNotice('error', 'The 3D view is not available, so there is no model to save.');
    return false;
  }
  if (busy) return false;
  busy = true;
  try {
    const names = new Map(useCompositionStore.getState().figures.map((f) => [f.id, f.name]));
    const rigged = useExportSettings.getState().settings.model === 'rigged';
    const baked = await withCapture(() => {
      const { scene, camera } = viewportHandle() ?? handle;
      return (rigged ? rigScene : bakeScene)(scene, { viewFrom: camera.getWorldPosition(new Vector3()), figureName: (id) => names.get(id) });
    });
    if (baked.meshes === 0) {
      showNotice('error', 'There is nothing in the scene to save as a model yet.');
      return false;
    }
    const glb = await toGlb(baked.root);
    downloadBlob(`${projectStem()}${rigged ? '-rigged' : ''}.glb`, new Blob([glb], { type: 'model/gltf-binary' }));
    showNotice('info', `Saved the ${rigged ? 'rigged ' : ''}3D model (${baked.meshes} parts).`);
    return true;
  } catch (e) {
    showNotice('error', `Couldn't save the 3D model. ${e instanceof Error ? e.message : String(e)}`);
    return false;
  } finally {
    busy = false;
  }
}
