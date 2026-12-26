import type { FittedSpec, Level, Spot } from '../../engine/garments/fitted';
import type { TextileLook } from '../../engine/garments/textiles';

/**
 * The garment catalogue (Roadmap 2, Phase 10). A garment is data: where it
 * is cut from the body, how loose it hangs, its hanging parts and its
 * cloth. The engine builds it on any body; a new garment is a new entry.
 */

type P3 = readonly [number, number, number];

interface HangingBase {
  /** Spacing of the cloth's points (m). */
  spacing: number;
  /** 0 (limp) … 1 (crisp, holds its creases). */
  bend: number;
}

/** A fan of pleats hanging from the garment's top edge (the dhoti's or the saree's). */
export interface PleatsSpec extends HangingBase {
  kind: 'pleats';
  /** Number of folds. */
  pleats: number;
  /** Width gathered at the top, and opened at the bottom (m). */
  widthTop: number;
  widthBottom: number;
  /** Depth of each fold where it opens (m). */
  depth: number;
  /** Where the fan ends (a height at rest). */
  bottom: Level;
  /** Where round the body it hangs (degrees: 0 the front, 90 the figure's left, 180 the back). */
  angle?: number;
  /** How far the folds' ends differ in length (m), so the hem falls in steps. */
  stagger?: number;
  /** How far the middle folds stand forward of the outer ones (m): a rounded fan, not a flat board. */
  bow?: number;
}

/**
 * A strip of cloth hanging from the garment: an end (a sash's, a scarf's),
 * or, with `to`, a loop pinned at both ends (a girdle's festoon).
 */
export interface StripSpec extends HangingBase {
  kind: 'strip';
  /** Where its top edge is pinned (the nearest point of the garment to this place at rest). */
  from: Spot;
  /** The other end, for a loop. */
  to?: Spot;
  /** The way its width runs at rest (figure axes). */
  across: P3;
  width: number;
  /** Its length (m): straight down for an end; along the loop for a loop. */
  length: number;
  /** The joint that carries it (default the hips). */
  bone?: string;
  /** Width at the far end, if it differs (a tapering end). */
  widthEnd?: number;
}

export type HangingSpec = PleatsSpec | StripSpec;

export interface GarmentDef {
  id: string;
  name: string;
  /** What it is and how it is worn, in a line. */
  note: string;
  /** 0 next to the skin; a garment sits over every garment of a lower layer. */
  layer: number;
  fitted: FittedSpec;
  hanging: HangingSpec[];
  look: TextileLook;
}

export const GARMENTS: readonly GarmentDef[] = [
  {
    id: 'dhoti-kaccha',
    name: 'Dhoti, kaccha',
    note: 'An unstitched cloth wrapped round the waist, passed between the legs and tucked at the back (kaccha), with a fan of pleats in front. Orange, with a gold border.',
    layer: 0,
    fitted: {
      // Just under the navel at the front, a little higher at the back.
      top: { from: 'thigh.L', to: 'spine2', t: 0.6, frontDrop: 0.025 },
      bottom: { from: 'shin.L', to: 'foot.L', t: 0.28, outerRise: 0.06 },
      // Snug at the waist, loosening down the thighs, loose at the hem.
      ease: [
        [0, 0.034],
        [0.35, 0.018],
        [0.7, 0.009],
        [1, 0.005],
      ],
      folds: { count: 6, depth: 0.014, lean: 1.5 },
      // The end passed between the legs comes up the back, gathered, into the tuck at the spine.
      gather: { count: 5, depth: 0.012, width: 0.12 },
      // Bridges the hollows between muscles, as cloth does, instead of following each one.
      drape: 40,
      minEase: 0.005,
      detail: 2,
      // The waistband rolled over; the hems turned.
      rolls: { top: 0.011, edge: 0.0025 },
    },
    hanging: [
      {
        kind: 'pleats',
        pleats: 7,
        widthTop: 0.08,
        widthBottom: 0.17,
        depth: 0.034,
        bottom: { from: 'shin.L', to: 'foot.L', t: 0.6 },
        spacing: 0.024,
        bend: 0.7,
        stagger: 0.03,
        bow: 0.025,
      },
    ],
    look: { base: '#e06a17', border: '#d8a23c', line: '#9e1f1a', hemBorder: 0.04, topBorder: 0.022, silk: 0.45 },
  },
  {
    id: 'dhoti-silk',
    name: 'Dhoti, kaccha, yellow silk',
    note: 'The kaccha dhoti in yellow silk with a broad gold border and a red line: the "gold-coloured and yellow garments" Valmiki gives Ravana (Sundara Kanda 10, 49).',
    layer: 0,
    fitted: {
      top: { from: 'thigh.L', to: 'spine2', t: 0.62, frontDrop: 0.025 },
      // Longer than the cotton one: to the middle of the calf.
      bottom: { from: 'shin.L', to: 'foot.L', t: 0.42, outerRise: 0.05 },
      ease: [
        [0, 0.04],
        [0.35, 0.02],
        [0.7, 0.009],
        [1, 0.005],
      ],
      folds: { count: 7, depth: 0.016, lean: 1.2 },
      gather: { count: 5, depth: 0.012, width: 0.12 },
      drape: 40,
      minEase: 0.005,
      detail: 2,
      rolls: { top: 0.012, edge: 0.0025 },
    },
    hanging: [
      {
        kind: 'pleats',
        pleats: 8,
        widthTop: 0.09,
        widthBottom: 0.19,
        depth: 0.024,
        bottom: { from: 'shin.L', to: 'foot.L', t: 0.72 },
        spacing: 0.024,
        bend: 0.75,
        stagger: 0.03,
        bow: 0.01,
      },
    ],
    look: { base: '#e2a72c', border: '#f0c45a', line: '#a3161c', hemBorder: 0.07, topBorder: 0.022, silk: 0.9, buti: { spacing: 0.06, size: 0.016, colour: '#a3161c' } },
  },
  {
    id: 'sash-hips',
    name: 'Sash at the hips',
    note: 'A cloth tied round the hips over the dhoti, its two ends hanging at the left hip. White silk by default (Valmiki gives Ravana white silk as well as yellow).',
    layer: 1,
    fitted: {
      top: { from: 'thigh.L', to: 'spine2', t: 0.42, frontDrop: 0.03 },
      bottom: { from: 'thigh.L', to: 'spine2', t: 0, frontDrop: 0.03 },
      ease: [
        [0, 0.006],
        [1, 0.005],
      ],
      drape: 30,
      minEase: 0.004,
      detail: 2,
      rolls: { top: 0.003, edge: 0.003 },
    },
    hanging: [
      { kind: 'strip', from: { joint: 'thigh.L', offset: [0.05, 0.07, 0.03] }, across: [0, -0.2, 1], width: 0.075, widthEnd: 0.09, length: 0.42, spacing: 0.02, bend: 0.3 },
      { kind: 'strip', from: { joint: 'thigh.L', offset: [0.06, 0.06, -0.02] }, across: [0, -0.2, 1], width: 0.07, widthEnd: 0.085, length: 0.32, spacing: 0.02, bend: 0.3 },
    ],
    look: { base: '#efe9dc', border: '#d8a23c', line: '#9e1f1a', hemBorder: 0.03, topBorder: 0.012, silk: 0.85, buti: { spacing: 0.035, size: 0.008 } },
  },
  {
    id: 'uttariya',
    name: 'Uttariya',
    note: 'An upper cloth worn over the left shoulder, across the chest and back to the right hip, knotted there with its end hanging. Yellow, with a gold border.',
    layer: 1,
    fitted: {
      band: { from: { joint: 'upperArm.L', offset: [-0.035, 0.075, 0] }, to: { joint: 'thigh.R', offset: [-0.07, 0.11, 0] }, width: 0.13 },
      region: ['pelvis', 'spine1', 'spine2', 'spine3', 'clavicle.L', 'clavicle.R'],
      ease: [
        [0, 0.007],
        [1, 0.006],
      ],
      drape: 30,
      minEase: 0.004,
      detail: 2,
      rolls: { top: 0.003, edge: 0.003 },
    },
    hanging: [
      { kind: 'strip', from: { joint: 'thigh.R', offset: [-0.1, 0.1, 0.02] }, across: [0, -0.3, 1], width: 0.1, widthEnd: 0.13, length: 0.45, spacing: 0.02, bend: 0.3 },
    ],
    look: { base: '#efb72e', border: '#d8a23c', line: '#9e1f1a', hemBorder: 0.025, topBorder: 0.025, silk: 0.7 },
  },
  {
    id: 'kati-bandha',
    name: 'Girdle (kati-bandha)',
    note: 'A cloth girdle on the hips over the dhoti, dipping low in front, with a loop of cloth hanging on each thigh, as on Chola bronzes. Red silk with gold.',
    layer: 1,
    fitted: {
      // On the hips at the back, dipping low in front.
      top: { from: 'thigh.L', to: 'spine2', t: 0.3, frontDrop: 0.09 },
      bottom: { from: 'thigh.L', to: 'spine2', t: 0.06, frontDrop: 0.09 },
      ease: [
        [0, 0.006],
        [1, 0.005],
      ],
      drape: 30,
      minEase: 0.004,
      detail: 2,
      rolls: { top: 0.003, edge: 0.003 },
    },
    hanging: [
      { kind: 'strip', from: { joint: 'thigh.L', offset: [0, -0.05, 0.1] }, to: { joint: 'thigh.L', offset: [0.09, 0.01, 0] }, across: [0, 1, 0], width: 0.04, length: 0.26, spacing: 0.02, bend: 0.4 },
      { kind: 'strip', from: { joint: 'thigh.R', offset: [0, -0.05, 0.1] }, to: { joint: 'thigh.R', offset: [-0.09, 0.01, 0] }, across: [0, 1, 0], width: 0.04, length: 0.26, spacing: 0.02, bend: 0.4 },
    ],
    look: { base: '#a3161c', border: '#d8a23c', line: '#f0c45a', hemBorder: 0.012, topBorder: 0.012, silk: 0.85 },
  },
];

export const GARMENT_MAP: ReadonlyMap<string, GarmentDef> = new Map(GARMENTS.map((g) => [g.id, g]));
