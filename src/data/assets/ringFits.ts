import { DEFAULT_BODY_MODEL_ID } from '../models/bodyModels';
import { baseBodyId, measuredFits } from './measuredFits';
import { EAR_FITS, RING_FITS } from './ringFits.data';

/**
 * Rings round the body for jewellery that closes round a limb (Roadmap 2,
 * Phase 11): the armlet (keyura), bracelets (kankana), anklets (nupura), the
 * belly band (udarabandha) and the collar (kantha). Each is the skin's
 * cross-section at a station along a bone, measured on the rest mesh (the
 * pose lab stores them for the stock bodies; the browser measures a reshaped
 * body), so the ornament follows that body's muscle and weight.
 *
 * A ring is stored in its joint's frame (the figure's axes carried by the
 * joint, origin at the joint, in the joint's units): the station's middle,
 * the bone's direction, a reference direction across it, and the skin's
 * distance from the middle every `RING_STEP` degrees round it. Measured on
 * the left side; an ornament on the right is drawn mirrored.
 */
export const RING_STATIONS = {
  /** On the upper arm, below the deltoid. */
  upperArm: { joint: 'upperArm.L', child: 'forearm.L', t: 0.45, parts: ['upperArm.L'] },
  /** Above the wrist. */
  wrist: { joint: 'forearm.L', child: 'hand.L', t: 0.86, parts: ['forearm.L', 'hand.L'] },
  /** Above the ankle bones. */
  ankle: { joint: 'shin.L', child: 'foot.L', t: 0.88, parts: ['shin.L', 'foot.L'] },
  /** Round the belly, above the navel. */
  waist: { joint: 'spine1', child: 'spine2', t: 0.55, parts: ['pelvis', 'spine1', 'spine2'] },
  /** Round the neck below the jaw (a choker, a collar's band), square to the neck. */
  neck: { joint: 'neck', child: 'head', t: 0.4, parts: ['neck', 'head'] },
  /**
   * Across the torso from the left shoulder to the right hip, as the sacred
   * thread lies (a quiver's strap is its mirror image): the plane through the
   * middle of the chest, tilted `tilt` degrees from level.
   */
  sash: { joint: 'spine3', child: 'spine2', t: 0.5, parts: ['pelvis', 'spine1', 'spine2', 'spine3', 'clavicle.L', 'clavicle.R'], tilt: 59 },
} as const satisfies Record<string, RingStationSpec>;

export interface RingStationSpec {
  joint: string;
  child: string;
  t: number;
  parts: readonly string[];
  /** Square to the figure's up instead of the bone. */
  level?: boolean;
  /** Tilted from level by this many degrees, high on the figure's left. */
  tilt?: number;
}
export type RingStation = keyof typeof RING_STATIONS;
export const RING_STATION_IDS = Object.keys(RING_STATIONS) as RingStation[];

export const RING_STEP = 5;
export const RING_COUNT = 360 / RING_STEP;

type V3 = [number, number, number];

export interface RingFit {
  centre: V3;
  axis: V3;
  /** Across the bone, where the angle starts (the front of a limb, or towards the face). */
  ref: V3;
  /** Skin distance from `centre`, every RING_STEP degrees from `ref` towards axis × ref. */
  radii: number[];
}

/** Where the ear lobes are, in the head joint's frame (head units): the lowest point of each ear. */
export interface EarFit {
  L: V3;
  R: V3;
}

export function ringFit(bodyKey: string | undefined, station: RingStation): RingFit {
  return measuredFits(bodyKey)?.rings?.[station] ?? RING_FITS[bodyKey ?? '']?.[station] ?? RING_FITS[baseBodyId(bodyKey)]?.[station] ?? RING_FITS[DEFAULT_BODY_MODEL_ID]![station]!;
}

export function earFit(bodyKey: string | undefined): EarFit {
  return measuredFits(bodyKey)?.ears ?? EAR_FITS[bodyKey ?? ''] ?? EAR_FITS[baseBodyId(bodyKey)] ?? EAR_FITS[DEFAULT_BODY_MODEL_ID]!;
}

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The skin's distance at an angle (degrees, linear between samples). */
export function ringRadius(fit: RingFit, angle: number): number {
  const a = ((((angle % 360) + 360) % 360) / RING_STEP) % RING_COUNT;
  const i = Math.floor(a);
  const f = a - i;
  return fit.radii[i]! * (1 - f) + fit.radii[(i + 1) % RING_COUNT]! * f;
}

/** A point on the ring at an angle, `lift` metres out from the skin and `along` metres along the bone. */
export function ringPoint(fit: RingFit, angle: number, lift = 0, along = 0): V3 {
  const a = (angle * Math.PI) / 180;
  const side = cross(fit.axis, fit.ref);
  const r = ringRadius(fit, angle) + lift;
  const c = Math.cos(a) * r;
  const s = Math.sin(a) * r;
  return [0, 1, 2].map((k) => fit.centre[k]! + fit.ref[k]! * c + side[k]! * s + fit.axis[k]! * along) as V3;
}

/** The outward direction at an angle. */
export function ringNormal(fit: RingFit, angle: number): V3 {
  const a = (angle * Math.PI) / 180;
  const side = cross(fit.axis, fit.ref);
  return [0, 1, 2].map((k) => fit.ref[k]! * Math.cos(a) + side[k]! * Math.sin(a)) as V3;
}
