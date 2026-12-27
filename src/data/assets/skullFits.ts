import { DEFAULT_BODY_MODEL_ID } from '../models/bodyModels';
import { SKULL_FITS } from './skullFits.data';
import { baseBodyId, measuredFits } from './measuredFits';

/**
 * Skull shape of each body (Phase 5), so hair can be built to fit the head
 * rather than as a generic dome. Measured from the body's rest mesh in the
 * pose lab (`fits.generate.test.ts`): the skin's distance from a centre
 * inside the head, sampled on a grid of directions. Stored in the head joint's
 * frame: +X the figure's left, +Y up, +Z front, metres.
 *
 * Directions: polar angle θ from +Y (the crown), every `SKULL_STEP` degrees
 * from 0 to `SKULL_MAX_POLAR`; azimuth φ from +Z (the face) towards +X, every
 * `SKULL_STEP` degrees round the head.
 */
export const SKULL_STEP = 5;
export const SKULL_MAX_POLAR = 130;
export const SKULL_ROWS = SKULL_MAX_POLAR / SKULL_STEP + 1;
export const SKULL_COLS = 360 / SKULL_STEP;
/** The neck's rings: a radius every this many degrees from the front round to the back (one side; the neck is symmetric). */
export const NECK_STEP = 10;
export const NECK_BINS = 180 / NECK_STEP + 1;
/** The rings' heights: from NECK_TOP down, every NECK_ROW (head units, the head joint's frame). */
export const NECK_TOP = 0.05;
export const NECK_ROW = 0.01;
export const NECK_ROWS = 12;

export interface SkullFit {
  centre: [number, number, number];
  /** Row-major: SKULL_ROWS polar rows × SKULL_COLS azimuth columns. */
  radii: number[];
  /**
   * The neck (Phase 13.5), for a head built in place of the body's (a
   * vanara's), which is closed by a collar on the body's own neck. The
   * neck's axis (its x and z; y the hide line's mean), the skin's distance
   * from the axis on level rings, and the hide line: the height round the
   * neck where the skin is half on the head bone (the body's head is hidden
   * above it). `front` and `back`: the hide line at the throat and the nape.
   */
  neck: {
    centre: [number, number, number];
    front: number;
    back: number;
    /** Row-major: NECK_ROWS rings (from NECK_TOP down) × NECK_BINS angles (from the front round the left to the back). */
    rings: number[];
    /** The hide line's height at each of the NECK_BINS angles. */
    hide: number[];
  };
}

export function skullFit(bodyModelId: string | undefined): SkullFit {
  return measuredFits(bodyModelId)?.skull ?? SKULL_FITS[bodyModelId ?? ''] ?? SKULL_FITS[baseBodyId(bodyModelId)] ?? SKULL_FITS[DEFAULT_BODY_MODEL_ID]!;
}

/** Unit direction for polar θ and azimuth φ (degrees). */
export function skullDirection(theta: number, phi: number): [number, number, number] {
  const t = (theta * Math.PI) / 180;
  const p = (phi * Math.PI) / 180;
  return [Math.sin(t) * Math.sin(p), Math.cos(t), Math.sin(t) * Math.cos(p)];
}

/** Skin distance from the centre in a direction (bilinear between samples). */
export function skullRadius(fit: SkullFit, theta: number, phi: number): number {
  const r = Math.min(Math.max(theta, 0), SKULL_MAX_POLAR) / SKULL_STEP;
  const c = ((((phi % 360) + 360) % 360) / SKULL_STEP) % SKULL_COLS;
  const r0 = Math.min(Math.floor(r), SKULL_ROWS - 2);
  const c0 = Math.floor(c);
  const fr = r - r0;
  const fc = c - c0;
  const at = (i: number, j: number) => fit.radii[i * SKULL_COLS + (j % SKULL_COLS)]!;
  const top = at(r0, c0) * (1 - fc) + at(r0, c0 + 1) * fc;
  const bottom = at(r0 + 1, c0) * (1 - fc) + at(r0 + 1, c0 + 1) * fc;
  return top * (1 - fr) + bottom * fr;
}

/** Point on the skin (plus `lift` metres outwards) in a direction. */
export function skullPoint(fit: SkullFit, theta: number, phi: number, lift = 0): [number, number, number] {
  const d = skullDirection(theta, phi);
  const r = skullRadius(fit, theta, phi) + lift;
  return [fit.centre[0] + d[0] * r, fit.centre[1] + d[1] * r, fit.centre[2] + d[2] * r];
}

/**
 * Natural hairline: the polar angle where hair ends, by azimuth (degrees,
 * symmetric): high on the forehead, down in front of the ears as sideburns,
 * above the ears, and low at the nape. `extra` lowers it all (fuller styles).
 */
const HAIRLINE: [number, number][] = [
  [0, 53],
  [35, 60],
  [60, 72],
  [72, 98],
  [80, 84],
  [92, 74],
  [108, 80],
  [122, 104],
  [150, 114],
  [180, 118],
];

/** Linear interpolation in an azimuth table (degrees from the face, symmetric). */
function byAzimuth(table: [number, number][], phi: number): number {
  // Angular distance from the face: 0 = face, 180 = nape.
  const a = Math.abs((((phi % 360) + 540) % 360) - 180);
  for (let i = 1; i < table.length; i++) {
    const [p1, t1] = table[i]!;
    if (a <= p1) {
      const [p0, t0] = table[i - 1]!;
      return t0 + ((t1 - t0) * (a - p0)) / (p1 - p0);
    }
  }
  return table.at(-1)![1];
}

export function hairline(phi: number, extra = 0): number {
  return Math.min(SKULL_MAX_POLAR, byAzimuth(HAIRLINE, phi) + extra);
}

/**
 * Depth of the hair layer at a direction: thickest at the crown, thinning to
 * `edge` at the hairline, none below it.
 */
export function hairDepth(theta: number, phi: number, { crown = 0.012, edge = 0.0015, extra = 0 } = {}): number {
  const limit = hairline(phi, extra);
  if (theta > limit) return 0;
  return edge + (crown - edge) * (1 - (theta / limit) ** 3);
}

/**
 * Where a band or crown sits on the head (polar angle by azimuth): across the
 * forehead a little above the brows, above the ears, and low on the occiput.
 */
const BAND: [number, number][] = [
  [0, 66],
  [60, 70],
  [90, 72],
  [130, 90],
  [180, 100],
];

export function bandLine(phi: number): number {
  return byAzimuth(BAND, phi);
}
