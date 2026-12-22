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

/** Where one figure stands, for framing a composition. */
export interface FigureFootprint {
  x: number;
  z: number;
  /** Lowest point above the floor (m). */
  baseY: number;
  /** Standing height (m), size included. */
  height: number;
}

/**
 * The box several figures occupy, for `frameSubject` (Phase 6). Each figure is
 * taken as a T-pose-wide column; the width is the larger of the X and Z spans,
 * so a composition stays in view from any side. One figure gives exactly the
 * single-figure framing (width = 1.05 × height).
 */
export function compositionBounds(figures: readonly FigureFootprint[]): { cx: number; cz: number; baseY: number; height: number; width: number } {
  if (!figures.length) return { cx: 0, cz: 0, baseY: 0, height: 1.8, width: 1.89 };
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, low = Infinity, high = -Infinity;
  for (const f of figures) {
    const half = (f.height * 1.05) / 2;
    minX = Math.min(minX, f.x - half);
    maxX = Math.max(maxX, f.x + half);
    minZ = Math.min(minZ, f.z - half);
    maxZ = Math.max(maxZ, f.z + half);
    low = Math.min(low, f.baseY);
    high = Math.max(high, f.baseY + f.height);
  }
  return { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, baseY: low, height: high - low, width: Math.max(maxX - minX, maxZ - minZ) };
}

/** Orthographic zoom (pixels per metre) showing what a perspective camera at `distance` shows. */
export function orthoZoomFor(distance: number, viewportHeightPx: number, fovDeg: number): number {
  return viewportHeightPx / (2 * Math.max(0.01, distance) * Math.tan((fovDeg * Math.PI) / 360));
}

/** The perspective distance matching an orthographic zoom (inverse of `orthoZoomFor`). */
export function distanceForZoom(zoom: number, viewportHeightPx: number, fovDeg: number): number {
  return viewportHeightPx / (2 * Math.max(1e-3, zoom) * Math.tan((fovDeg * Math.PI) / 360));
}
