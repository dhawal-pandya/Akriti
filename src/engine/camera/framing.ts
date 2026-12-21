import type { CameraState } from '../../store/workspaceStore';

export interface FramingInput {
  /** Bounding height of the subject (m). */
  height: number;
  /** Bounding width of the subject (m) — e.g. T-pose arm span. */
  width: number;
  /** Height of the subject's base above the floor (m). */
  baseY?: number;
  /** Viewport width / height. */
  aspect: number;
  /** Vertical field of view (degrees). */
  fovDeg: number;
  /** Viewing direction from target towards camera; need not be normalised. */
  direction: [number, number, number];
  /** Extra breathing room (1 = tight fit). */
  margin?: number;
}

/**
 * Computes a camera position that fits a subject's height AND width into a
 * perspective view of the given aspect ratio. Portrait phones are limited by
 * width, landscape desktops by height; using only height crops T-pose arms on
 * mobile.
 */
export function frameSubject({ height, width, baseY = 0, aspect, fovDeg, direction, margin = 1.15 }: FramingInput): CameraState {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const tanHalfV = Math.tan((fovDeg * Math.PI) / 360);
  const tanHalfH = tanHalfV * safeAspect;
  const distance = Math.max(height / 2 / tanHalfV, width / 2 / tanHalfH) * margin;

  const [dx, dy, dz] = direction;
  const len = Math.hypot(dx, dy, dz) || 1;
  const target: [number, number, number] = [0, baseY + height / 2, 0];
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return {
    target,
    position: [r(target[0] + (dx / len) * distance), r(target[1] + (dy / len) * distance), r(target[2] + (dz / len) * distance)],
  };
}
