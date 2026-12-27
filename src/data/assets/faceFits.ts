import { DEFAULT_BODY_MODEL_ID } from '../models/bodyModels';
import { FACE_FITS } from './faceFits.data';
import { baseBodyId, measuredFits } from './measuredFits';

/**
 * The lower face of each body (Roadmap 2, Phase 11), so moustaches and beards
 * grow from the skin of that face. The skin's distance from a centre inside
 * the head at the mouth's height, on a grid of directions: elevation from
 * FACE_TOP (up: the cheekbones and temples) down to FACE_BOTTOM (under the
 * chin and down the throat), azimuth from the figure's right (−FACE_SIDE)
 * through the face (0) to its left (+FACE_SIDE). Measured on the rest mesh by
 * casting a ray from the centre in each direction and keeping the nearest
 * skin, so the ears and the nose above the lip do not stand in for the skin
 * under them. Head joint frame (+X the figure's left, +Y up, +Z front), head
 * units (metres on a stock body).
 *
 * With it, the profile down the middle of the face, as elevations on the
 * grid: the base of the nose, the lips, the chin and its underside.
 */
export const FACE_STEP = 3;
export const FACE_TOP = 72;
export const FACE_BOTTOM = -72;
export const FACE_SIDE = 108;
export const FACE_ROWS = (FACE_TOP - FACE_BOTTOM) / FACE_STEP + 1;
export const FACE_COLS = (2 * FACE_SIDE) / FACE_STEP + 1;

type V3 = [number, number, number];

export interface FaceProfile {
  /** The brow ridge between the eyebrows (glabella): forehead marks start above it. */
  glabella: number;
  /** The bridge of the nose between the eyes (nasion). */
  nasion: number;
  /** The base of the nose (where the upper lip starts). */
  noseBase: number;
  /** The most forward point of the upper lip. */
  upperLip: number;
  /** The line between the lips. */
  mouth: number;
  lowerLip: number;
  /** The fold between the lower lip and the chin. */
  fold: number;
  /** The chin's most forward point. */
  chin: number;
  /** Where the chin's underside turns into the throat. */
  underChin: number;
}

export interface FaceFit {
  centre: V3;
  /** Row-major: FACE_ROWS rows from FACE_TOP down × FACE_COLS columns from −FACE_SIDE. */
  radii: number[];
  /** Elevations (degrees) of the profile's landmarks, on the middle of the face. */
  profile: FaceProfile;
  /** The mouth's left corner, [elevation, azimuth] (degrees); the right one is its mirror. */
  corner: [number, number];
  /**
   * The left eye's opening (Phase 13.5), where the lids part round the
   * eyeball: its centre [elevation, azimuth] and its half-height and
   * half-width (degrees); and the eyeball's centre (head frame) and radius.
   * The right one is its mirror.
   */
  eye: { at: [number, number]; half: [number, number]; centre: V3; radius: number };
}

export function faceFit(bodyKey: string | undefined): FaceFit {
  return measuredFits(bodyKey)?.face ?? FACE_FITS[bodyKey ?? ''] ?? FACE_FITS[baseBodyId(bodyKey)] ?? FACE_FITS[DEFAULT_BODY_MODEL_ID]!;
}

const RAD = Math.PI / 180;

/** Unit direction for an elevation and azimuth (degrees). */
export function faceDirection(elevation: number, azimuth: number): V3 {
  const e = elevation * RAD;
  const a = azimuth * RAD;
  return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
}

/** Grid row and column of an elevation and azimuth (fractional; clamped to the grid). */
const cell = (elevation: number, azimuth: number) => {
  const r = Math.min(Math.max((FACE_TOP - elevation) / FACE_STEP, 0), FACE_ROWS - 1);
  const c = Math.min(Math.max((azimuth + FACE_SIDE) / FACE_STEP, 0), FACE_COLS - 1);
  return { r, c };
};

/** The skin's distance from the centre in a direction (bilinear between samples; the grid's edge beyond it). */
export function faceRadius(fit: FaceFit, elevation: number, azimuth: number): number {
  const { r, c } = cell(elevation, azimuth);
  const r0 = Math.min(Math.floor(r), FACE_ROWS - 2);
  const c0 = Math.min(Math.floor(c), FACE_COLS - 2);
  const fr = r - r0;
  const fc = c - c0;
  const at = (i: number, j: number) => fit.radii[i * FACE_COLS + j]!;
  const top = at(r0, c0) * (1 - fc) + at(r0, c0 + 1) * fc;
  const bottom = at(r0 + 1, c0) * (1 - fc) + at(r0 + 1, c0 + 1) * fc;
  return top * (1 - fr) + bottom * fr;
}

/** A point on the skin, `lift` out along the direction from the centre. */
export function facePoint(fit: FaceFit, elevation: number, azimuth: number, lift = 0): V3 {
  const d = faceDirection(elevation, azimuth);
  const r = faceRadius(fit, elevation, azimuth) + lift;
  return [fit.centre[0] + d[0] * r, fit.centre[1] + d[1] * r, fit.centre[2] + d[2] * r];
}

/** The skin's outward normal at a direction (from the neighbouring points). */
export function faceNormal(fit: FaceFit, elevation: number, azimuth: number): V3 {
  const h = 1.5;
  const a = facePoint(fit, elevation + h, azimuth);
  const b = facePoint(fit, elevation - h, azimuth);
  const c = facePoint(fit, elevation, azimuth + h);
  const d = facePoint(fit, elevation, azimuth - h);
  const u: V3 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const v: V3 = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
  // u runs up, v towards the figure's left: v × u points out of the face.
  const n: V3 = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]];
  const l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}

/** A point's direction from the centre (elevation, azimuth in degrees) and distance. */
export function faceAngles(fit: FaceFit, p: ArrayLike<number>): { elevation: number; azimuth: number; r: number } {
  const x = p[0]! - fit.centre[0];
  const y = p[1]! - fit.centre[1];
  const z = p[2]! - fit.centre[2];
  const r = Math.hypot(x, y, z) || 1e-9;
  return { elevation: Math.asin(Math.max(-1, Math.min(1, y / r))) / RAD, azimuth: Math.atan2(x, z) / RAD, r };
}

/** Whether a direction lies on the measured grid. */
export const onFaceGrid = (elevation: number, azimuth: number) => elevation <= FACE_TOP && elevation >= FACE_BOTTOM && Math.abs(azimuth) <= FACE_SIDE;
