import { DEFAULT_BODY_MODEL_ID } from '../models/bodyModels';
import { baseBodyId, measuredFits } from './measuredFits';
import { TORSO_FITS } from './torsoFits.data';

/**
 * The torso of each body (Roadmap 2, Phase 11), for marks painted on the
 * skin (sandal paste, ash) and scars: the skin's distance from a vertical
 * axis through the chest, in rows of height from the waist to the base of
 * the neck and every TORSO_STEP degrees round (0 the front, 90 the figure's
 * left). Measured on the rest mesh by casting a ray out from the axis and
 * keeping the nearest skin of the torso (the arms are not part of it). In
 * spine3's frame (figure axes, origin at spine3), chest units.
 */
export const TORSO_STEP = 5;
export const TORSO_COLS = 360 / TORSO_STEP;

type V3 = [number, number, number];

export interface TorsoFit {
  /** z of the vertical axis. */
  axisZ: number;
  /** Height of the first row, and between rows. */
  bottom: number;
  rowStep: number;
  rows: number;
  /** Row-major: rows (bottom up) × TORSO_COLS. */
  radii: number[];
}

export function torsoFit(bodyKey: string | undefined): TorsoFit {
  return measuredFits(bodyKey)?.torso ?? TORSO_FITS[bodyKey ?? ''] ?? TORSO_FITS[baseBodyId(bodyKey)] ?? TORSO_FITS[DEFAULT_BODY_MODEL_ID]!;
}

/** The skin's distance from the axis at a height and azimuth (bilinear; clamped to the measured rows). */
export function torsoRadius(fit: TorsoFit, y: number, azimuth: number): number {
  const r = Math.min(Math.max((y - fit.bottom) / fit.rowStep, 0), fit.rows - 1);
  const c = ((((azimuth % 360) + 360) % 360) / TORSO_STEP) % TORSO_COLS;
  const r0 = Math.min(Math.floor(r), fit.rows - 2);
  const c0 = Math.floor(c);
  const fr = r - r0;
  const fc = c - c0;
  const at = (i: number, j: number) => fit.radii[i * TORSO_COLS + (j % TORSO_COLS)]!;
  return (at(r0, c0) * (1 - fc) + at(r0, c0 + 1) * fc) * (1 - fr) + (at(r0 + 1, c0) * (1 - fc) + at(r0 + 1, c0 + 1) * fc) * fr;
}

/** A point on the torso's skin at a height and azimuth, `lift` out from it. */
export function torsoPoint(fit: TorsoFit, y: number, azimuth: number, lift = 0): V3 {
  const a = (azimuth * Math.PI) / 180;
  const r = torsoRadius(fit, y, azimuth) + lift;
  return [Math.sin(a) * r, y, fit.axisZ + Math.cos(a) * r];
}

/** The skin's outward normal there (from the neighbouring points). */
export function torsoNormal(fit: TorsoFit, y: number, azimuth: number): V3 {
  const up = torsoPoint(fit, y + 0.006, azimuth);
  const down = torsoPoint(fit, y - 0.006, azimuth);
  const left = torsoPoint(fit, y, azimuth + 3);
  const right = torsoPoint(fit, y, azimuth - 3);
  const u: V3 = [up[0] - down[0], up[1] - down[1], up[2] - down[2]];
  const v: V3 = [left[0] - right[0], left[1] - right[1], left[2] - right[2]];
  const n: V3 = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]];
  const l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}

/** The top of the measured rows (the base of the neck). */
export const torsoTop = (fit: TorsoFit) => fit.bottom + fit.rowStep * (fit.rows - 1);
