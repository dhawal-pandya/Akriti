import { Vector3, type Box3 } from 'three';
import type { CameraState } from '../../store/workspaceStore';

export interface FramingInput {
  /** Bounding height of the subject (m). */
  height: number;
  /** Bounding width of the subject (m) — e.g. T-pose arm span. */
  width: number;
  /** Height of the subject's base above the floor (m). */
  baseY?: number;
  /** Depth of the subject along the view (m): its near side is this much less than half of it nearer the camera. */
  depth?: number;
  /** Viewport width / height. */
  aspect: number;
  /** Vertical field of view (degrees). */
  fovDeg: number;
  /** Viewing direction from target towards camera; need not be normalised. */
  direction: [number, number, number];
  /** Extra breathing room (1 = tight fit). */
  margin?: number;
  /** The share of the view's height covered at the bottom (the viewport's buttons): the subject is fitted above it. */
  reserveBottom?: number;
}

/**
 * Computes a camera position that fits a subject's height AND width into a
 * perspective view of the given aspect ratio. Portrait phones are limited by
 * width, landscape desktops by height; using only height crops T-pose arms on
 * mobile.
 */
export function frameSubject({ height, width, baseY = 0, depth = 0, aspect, fovDeg, direction, margin = 1.15, reserveBottom = 0 }: FramingInput): CameraState {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const tanHalfV = Math.tan((fovDeg * Math.PI) / 360);
  const tanHalfH = tanHalfV * safeAspect;
  const reserve = Math.min(0.4, Math.max(0, reserveBottom));
  // Backed off by half the depth, so the subject's near side fits too (an elephant seen head-on is five metres deep).
  const distance = Math.max(height / 2 / (tanHalfV * (1 - reserve)), width / 2 / tanHalfH) * margin + depth / 2;

  const [dx, dy, dz] = direction;
  const len = Math.hypot(dx, dy, dz) || 1;
  const target: [number, number, number] = [0, baseY + height / 2, 0];
  // Centred in the part above the reserved band: the view looks a little lower, along the screen's up.
  const up = [-(dx / len) * (dy / len), 1 - (dy / len) ** 2, -(dz / len) * (dy / len)];
  const upLen = Math.hypot(up[0]!, up[1]!, up[2]!);
  if (reserve > 0 && upLen > 0.2) {
    const drop = reserve * tanHalfV * distance;
    for (let i = 0; i < 3; i++) target[i] = target[i]! - (up[i]! / upLen) * drop;
  }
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

/**
 * The vertical field of view that keeps the scale on screen (pixels per metre)
 * when a sheet takes some of the viewport's height (post-roadmap review #1):
 * the view is cropped round its centre instead of the whole picture shrinking.
 * `fullHeight` is the height with no sheet open; a taller canvas keeps `baseDeg`.
 */
export function sheetFov(baseDeg: number, canvasHeight: number, fullHeight: number): number {
  if (!(canvasHeight > 0) || !(fullHeight > 0) || canvasHeight >= fullHeight) return baseDeg;
  const half = Math.atan(Math.tan((baseDeg * Math.PI) / 360) * (canvasHeight / fullHeight));
  return (half * 360) / Math.PI;
}

/**
 * What a view along `direction` has to fit, from the box of what is drawn
 * (post-roadmap review #4): its centre on the floor, its base and height, and
 * its width across the view (the box's extent along the view's right-hand
 * axis), so a raised sword or a child on the shoulders is never cut and a
 * figure standing relaxed is not framed for a T-pose's arm span.
 */
export function boundsAlong(box: Box3, direction: readonly [number, number, number]): { cx: number; cz: number; baseY: number; height: number; width: number; depth: number } {
  const right = new Vector3(direction[2], 0, -direction[0]);
  if (right.lengthSq() < 1e-9) right.set(1, 0, 0);
  right.normalize();
  const along = new Vector3(direction[0], 0, direction[2]);
  if (along.lengthSq() > 1e-9) along.normalize();
  let lo = Infinity;
  let hi = -Infinity;
  let near = Infinity;
  let far = -Infinity;
  for (const x of [box.min.x, box.max.x])
    for (const z of [box.min.z, box.max.z]) {
      const d = x * right.x + z * right.z;
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
      const e = x * along.x + z * along.z;
      near = Math.min(near, e);
      far = Math.max(far, e);
    }
  return {
    cx: (box.min.x + box.max.x) / 2,
    cz: (box.min.z + box.max.z) / 2,
    baseY: box.min.y,
    height: box.max.y - box.min.y,
    width: hi - lo,
    depth: Number.isFinite(far - near) ? far - near : 0,
  };
}
