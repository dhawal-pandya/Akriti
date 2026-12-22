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
  /** Braids: one from the nape, or two from behind the ears. */
  braids?: 1 | 2;
  /** Lowers the hairline (degrees) for a fuller style. */
  extra?: number;
  defaults: Required<HairParams>;
}

export const HAIR_DEFAULTS: Required<HairParams> = { length: 1, volume: 0.3, curl: 0, wave: 0.15, parting: 'centre', colour: '#1b1410', flyaways: 0.1, tie: 0.55 };

const style = (s: Omit<HairStyle, 'defaults'> & { defaults?: HairParams }): HairStyle => ({ ...s, defaults: { ...HAIR_DEFAULTS, ...s.defaults } });

export const HAIR_STYLES: Record<string, HairStyle> = {
  'hair-short': style({ id: 'hair-short', render: 'strands', length: 0.07, rows: [0.15, 0.4, 0.65, 0.9], around: 14, face: 0, bend: 0.95, density: 40, width: 0.0018, defaults: { volume: 0.15, wave: 0.05, flyaways: 0.02 } }),
  'hair-long': style({ id: 'hair-long', render: 'strands', length: 0.45, rows: [0.2, 0.45, 0.7, 0.95], around: 16, face: 0, bend: 0.25, density: 45, width: 0.0016, extra: 10 }),
  'hair-curly': style({ id: 'hair-curly', render: 'strands', length: 0.3, rows: [0.2, 0.45, 0.7, 0.95], around: 16, face: 0, bend: 0.45, density: 40, width: 0.0018, extra: 8, defaults: { curl: 0.85, volume: 0.75, wave: 0.2, flyaways: 0.2 } }),
  'hair-ponytail': style({ id: 'hair-ponytail', render: 'strands', length: 0.4, rows: [0.25, 0.55, 0.85], around: 14, face: 0, bend: 0.3, density: 45, width: 0.0016, tied: true, defaults: { volume: 0.1, wave: 0.1, flyaways: 0.05, parting: 'none' } }),
  'hair-braid': style({ id: 'hair-braid', render: 'braids', length: 0.5, rows: [], around: 0, face: 0, bend: 0.6, density: 0, width: 0.02, braids: 1 }),
  'hair-braids': style({ id: 'hair-braids', render: 'braids', length: 0.42, rows: [], around: 0, face: 0, bend: 0.6, density: 0, width: 0.017, braids: 2 }),
  'hair-locks': style({ id: 'hair-locks', render: 'locks', length: 0.42, rows: [0.75, 1], around: 14, face: 70, bend: 0.3, lift: 0.9, spread: 0.7, density: 3, width: 0.009, defaults: { wave: 0.5, volume: 0.6 } }),
  'hair-wild': style({ id: 'hair-wild', render: 'strands', length: 0.62, rows: [0.2, 0.45, 0.7, 0.95], around: 18, face: 0, bend: 0.15, density: 40, width: 0.0017, extra: 12, defaults: { volume: 0.9, wave: 0.55, flyaways: 0.55, parting: 'none' } }),
  'hair-jata': style({ id: 'hair-jata', render: 'locks', length: 0.3, rows: [1], around: 7, face: 120, bend: 0.5, density: 2, width: 0.011, defaults: { wave: 0.35 } }),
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
