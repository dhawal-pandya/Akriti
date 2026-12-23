import type { FittedSpec, Level } from '../../engine/garments/fitted';
import type { TextileLook } from '../../engine/garments/textiles';

/**
 * The garment catalogue (Roadmap 2, Phase 10). A garment is data: where it
 * is cut from the body, how loose it hangs, its hanging parts and its
 * cloth. The engine builds it on any body; a new garment is a new entry.
 */

/** A fan of pleats hanging from the front of the waist (the dhoti's or the saree's). */
export interface PleatsSpec {
  kind: 'pleats';
  /** Number of folds. */
  pleats: number;
  /** Width gathered at the waist, and opened at the bottom (m). */
  widthTop: number;
  widthBottom: number;
  /** Depth of each fold where it opens (m). */
  depth: number;
  /** Where the fan ends (a height at rest). */
  bottom: Level;
  /** Spacing of the cloth's points down the fan (m). */
  spacing: number;
  /** 0 (limp) … 1 (crisp, holds its creases). */
  bend: number;
}

export interface GarmentDef {
  id: string;
  name: string;
  /** What it is and how it is worn, in a line. */
  note: string;
  fitted: FittedSpec;
  hanging: PleatsSpec[];
  look: TextileLook;
}

export const GARMENTS: readonly GarmentDef[] = [
  {
    id: 'dhoti-kaccha',
    name: 'Dhoti, kaccha',
    note: 'An unstitched cloth wrapped round the waist, passed between the legs and tucked at the back (kaccha), with a fan of pleats in front. Orange, with a gold border.',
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
      // Bridges the hollows between muscles, as cloth does, instead of following each one.
      drape: 40,
      minEase: 0.005,
      detail: 2,
    },
    hanging: [
      {
        kind: 'pleats',
        pleats: 7,
        widthTop: 0.08,
        widthBottom: 0.2,
        depth: 0.034,
        bottom: { from: 'shin.L', to: 'foot.L', t: 0.6 },
        spacing: 0.024,
        bend: 0.7,
      },
    ],
    look: { base: '#e06a17', border: '#d8a23c', line: '#9e1f1a', hemBorder: 0.04, topBorder: 0.022, silk: 0.45 },
  },
];

export const GARMENT_MAP: ReadonlyMap<string, GarmentDef> = new Map(GARMENTS.map((g) => [g.id, g]));
