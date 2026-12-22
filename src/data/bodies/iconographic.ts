import type { ShapeValues } from '../../types/bodyShape';

/**
 * Iconographic proportions (Phase 5.5): starting points drawn from
 * traditional descriptions of ideal figures. They are offered as starting
 * points, not as canon. The texts vary between schools and periods, and
 * sculptors apply them with judgement. Each is applied on top of the
 * current shape.
 */
export interface IconographicProportion {
  id: string;
  name: string;
  /** What it is, in plain words. */
  description: string;
  /** Where the description comes from. */
  source: string;
  values: ShapeValues;
}

export const ICONOGRAPHIC: readonly IconographicProportion[] = [
  {
    id: 'dashatala',
    name: 'Daśatāla',
    description:
      'The “ten-tāla” canon used for principal deities: the figure is about ten face-lengths tall. Here, a slightly smaller head with longer legs and arms.',
    source:
      'Tālamāna canons of the Śilpa texts; T. A. Gopinatha Rao, Elements of Hindu Iconography, vol. 1 part 1 (1914), Appendix B “Tālamāna”.',
    values: { headSize: 0.92, legLength: 1.06, armLength: 1.04, neckLength: 1.05 },
  },
  {
    id: 'ajanubahu',
    name: 'Ājānubāhu',
    description: 'Arms reaching the knees: with the arms hanging, the fingertips reach the kneecaps. A mark of the great hero.',
    source: 'Vālmīki Rāmāyaṇa, Bāla Kāṇḍa 1.1.11, describing Rāma as ājānubāhu.',
    // Calibrated in bodyShape.test.ts: fingertips at the kneecap on both bodies.
    values: { armLength: 1.35, handSize: 1.1 },
  },
  {
    id: 'lion-waist',
    name: 'Broad chest, lion waist',
    description: 'A broad chest and shoulders narrowing to a slender, lion-like waist.',
    source:
      'Vālmīki Rāmāyaṇa, Bāla Kāṇḍa 1.1.10–11 (vipulāṃsa, broad-shouldered; mahoraska, broad-chested); the lion-waisted hero is a common image in the epics.',
    values: { chest: 0.7, shoulderWidth: 1.12, waist: -0.8, muscleTorso: 0.4 },
  },
];

export const ICONOGRAPHIC_MAP = new Map(ICONOGRAPHIC.map((p) => [p.id, p]));
