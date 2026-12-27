import type { HairParams } from '../../types/figure';

/**
 * Hair styles (Phase 5.8) as data: how guide strands grow from the scalp and
 * how they hang. The drape engine settles the guides on the posed body;
 * thousands of drawn strands are grown between them (`engine/drape/`).
 * A new style is a new entry here, no engine change.
 */

export type HairRender = 'strands' | 'braids' | 'locks';

export interface HairStyle {
  /** Builder key (`procedural:<id>` in the catalogue). */
  id: string;
  render: HairRender;
  /** Hanging length at length 1 (metres from the root). */
  length: number;
  /** Rows of guide roots, as fractions of the way from the crown to the hairline. */
  rows: number[];
  /** Guide roots per row round the head (fewer on the face side are skipped by `face`). */
  around: number;
  /** Skip roots this close to the face (degrees of azimuth either side of the front). */
  face: number;
  /** Bending stiffness of the guides (0 limp … 1 springy). */
  bend: number;
  lift?: number;
  spread?: number;
  /** Strands drawn per guide at the default quality. */
  density: number;
  /** Ribbon width at the root (metres). */
  width: number;
  /** Strands gather at a tie on the back of the head (ponytail). */
  tied?: boolean;
  /** Tied styles: how much of the length hangs below the tie (default 0.75). */
  tail?: number;
  /** Tied styles: a knot of this radius at the tie (topknot, shikha). */
  knot?: number;
  /** No hair layer on the scalp: a shaved head (shikha). */
  shaved?: boolean;
  /**
   * Short hair that lies on the head instead of hanging: guides run over the
   * scalp to the hairline. `down` follows the slope, `back` sweeps the front
   * back over the crown, `parted` combs away from the parting.
   */
  hug?: 'down' | 'back' | 'parted';
  /** Locks: how far they arc out from the head before falling (default 1.5). */
  arc?: number;
  /** Braids: one from the nape, or two from behind the ears. */
  braids?: 1 | 2;
  /** Lowers the hairline (degrees) for a fuller style. */
  extra?: number;
  defaults: Required<HairParams>;
}

export const HAIR_DEFAULTS: Required<HairParams> = { length: 1, volume: 0.3, curl: 0, wave: 0.15, parting: 'centre', colour: '#1b1410', flyaways: 0.1, tie: 0.55, swing: 0 };

const style = (s: Omit<HairStyle, 'defaults'> & { defaults?: HairParams }): HairStyle => ({ ...s, defaults: { ...HAIR_DEFAULTS, ...s.defaults } });

export const HAIR_STYLES: Record<string, HairStyle> = {
  'hair-short': style({ id: 'hair-short', render: 'strands', hug: 'down', length: 0.07, rows: [0.15, 0.4, 0.65, 0.9], around: 14, face: 0, bend: 0.95, density: 40, width: 0.0018, defaults: { volume: 0.15, wave: 0.05, flyaways: 0.02 } }),
  'hair-long': style({ id: 'hair-long', render: 'strands', length: 0.45, rows: [0.2, 0.45, 0.7, 0.95], around: 16, face: 0, bend: 0.25, density: 45, width: 0.0016, extra: 10 }),
  'hair-curly': style({ id: 'hair-curly', render: 'strands', length: 0.3, rows: [0.2, 0.45, 0.7, 0.95], around: 16, face: 0, bend: 0.45, density: 40, width: 0.0018, extra: 8, defaults: { curl: 0.85, volume: 0.75, wave: 0.2, flyaways: 0.2 } }),
  'hair-ponytail': style({ id: 'hair-ponytail', render: 'strands', length: 0.4, rows: [0.25, 0.55, 0.85], around: 14, face: 0, bend: 0.3, density: 45, width: 0.0016, tied: true, defaults: { volume: 0.1, wave: 0.1, flyaways: 0.05, parting: 'none' } }),
  'hair-braid': style({ id: 'hair-braid', render: 'braids', length: 0.5, rows: [], around: 0, face: 0, bend: 0.6, density: 0, width: 0.02, braids: 1 }),
  'hair-braids': style({ id: 'hair-braids', render: 'braids', length: 0.42, rows: [], around: 0, face: 0, bend: 0.6, density: 0, width: 0.017, braids: 2 }),
  'hair-wild': style({ id: 'hair-wild', render: 'strands', length: 0.62, rows: [0.2, 0.45, 0.7, 0.95], around: 18, face: 0, bend: 0.15, density: 40, width: 0.0017, extra: 12, defaults: { volume: 0.9, wave: 0.55, flyaways: 0.55, parting: 'none' } }),
  'hair-jata': style({ id: 'hair-jata', render: 'locks', arc: 0.6, length: 0.34, rows: [0.72, 0.88, 1], around: 16, face: 78, bend: 0.5, density: 2, width: 0.0085, defaults: { wave: 0.35 } }),
  // Shorter and men's styles (6.5).
  'hair-crew': style({ id: 'hair-crew', render: 'strands', hug: 'down', length: 0.025, rows: [0.15, 0.4, 0.65, 0.9], around: 14, face: 0, bend: 1, density: 40, width: 0.0018, defaults: { volume: 0.05, wave: 0, flyaways: 0, parting: 'none' } }),
  'hair-side-part': style({ id: 'hair-side-part', render: 'strands', hug: 'parted', length: 0.11, rows: [0.15, 0.4, 0.65, 0.9], around: 14, face: 0, bend: 0.85, density: 40, width: 0.0018, defaults: { volume: 0.25, wave: 0.08, flyaways: 0.03, parting: 'left' } }),
  'hair-swept': style({ id: 'hair-swept', render: 'strands', hug: 'back', length: 0.14, rows: [0.15, 0.4, 0.65, 0.9], around: 14, face: 0, bend: 0.8, density: 40, width: 0.0018, defaults: { volume: 0.35, wave: 0.12, flyaways: 0.04, parting: 'none' } }),
  'hair-tousled': style({ id: 'hair-tousled', render: 'strands', hug: 'down', length: 0.12, rows: [0.15, 0.4, 0.65, 0.9], around: 16, face: 0, bend: 0.6, density: 40, width: 0.0018, extra: 4, defaults: { volume: 0.45, wave: 0.5, curl: 0.2, flyaways: 0.25, parting: 'none' } }),
  'hair-shoulder': style({ id: 'hair-shoulder', render: 'strands', length: 0.26, rows: [0.2, 0.45, 0.7, 0.95], around: 16, face: 0, bend: 0.35, density: 42, width: 0.0017, extra: 6, defaults: { volume: 0.35, wave: 0.3, flyaways: 0.12 } }),
  'hair-topknot': style({ id: 'hair-topknot', render: 'strands', length: 0.12, rows: [0.2, 0.5, 0.8], around: 14, face: 0, bend: 0.4, density: 40, width: 0.0016, tied: true, tail: 0.25, knot: 0.036, defaults: { volume: 0.1, wave: 0.05, flyaways: 0.04, parting: 'none', tie: 0.05 } }),
  'hair-shikha': style({ id: 'hair-shikha', render: 'strands', length: 0.2, rows: [0.3, 0.38], around: 30, face: 140, bend: 0.4, density: 30, width: 0.0015, tied: true, tail: 0.7, knot: 0.014, shaved: true, defaults: { volume: 0.05, wave: 0.05, flyaways: 0.03, parting: 'none', tie: 0.1 } }),
  'hair-dreads': style({ id: 'hair-dreads', render: 'locks', arc: 0.25, length: 0.3, rows: [0.6, 0.8, 1], around: 16, face: 50, bend: 0.4, density: 2, width: 0.0075, extra: 4, defaults: { wave: 0.25 } }),
};

/** The style's settings with a figure's overrides. */
export function hairSettings(styleId: string, params: HairParams | undefined): Required<HairParams> {
  const s = HAIR_STYLES[styleId];
  return { ...(s?.defaults ?? HAIR_DEFAULTS), ...(params ?? {}) };
}

/** Slider ranges for the hair controls. */
export const HAIR_RANGES = {
  length: [0.2, 2.5],
  volume: [0, 1],
  curl: [0, 1],
  wave: [0, 1],
  flyaways: [0, 1],
  tie: [0, 1],
} as const;

/** The hair a new figure starts with: short on the masculine body, long on the feminine one. */
export function defaultHairFor(bodyModelId: string): string {
  return bodyModelId.startsWith('ubc-female') ? 'hair-long' : 'hair-short';
}
