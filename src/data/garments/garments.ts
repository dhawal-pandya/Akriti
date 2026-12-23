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
        depth: 0.022,
        bottom: { from: 'shin.L', to: 'foot.L', t: 0.6 },
        spacing: 0.024,
        bend: 0.7,
        stagger: 0.03,
        bow: 0.01,
      },
    ],
    look: { base: '#e06a17', border: '#d8a23c', line: '#9e1f1a', hemBorder: 0.04, topBorder: 0.022, silk: 0.45 },
  },
];

export const GARMENT_MAP: ReadonlyMap<string, GarmentDef> = new Map(GARMENTS.map((g) => [g.id, g]));
