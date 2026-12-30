import type { BodyColours, SkinColour } from '../../types/figure';

/**
 * Skin colour, the figure's own (ROADMAP Phase 5.3).
 *
 * Two ways to choose it:
 *  - natural: a position on a scale from deep ebony (0) to pale (1), through
 *    named stops. Between stops the colour is blended in OKLab, a perceptual
 *    colour space, so every point in between still reads as skin instead of
 *    passing through grey or orange the way an RGB blend does;
 *  - custom: any sRGB colour, for deity colours (blue, black, ash white).
 *
 * `null` means no colour chosen: the neutral clay, or the body's own texture.
 *
 * The stops are Akriti's own, chosen by eye against the clay lighting to
 * span very dark to very pale evenly in lightness.
 */

export interface SkinStop {
  readonly name: string;
  readonly tone: number;
  readonly hex: string;
}

export const SKIN_STOPS: readonly SkinStop[] = [
  { name: 'Ebony', tone: 0, hex: '#2a1c16' },
  { name: 'Espresso', tone: 0.111, hex: '#3d281e' },
  { name: 'Umber', tone: 0.222, hex: '#58392a' },
  { name: 'Chestnut', tone: 0.333, hex: '#764c34' },
  { name: 'Bronze', tone: 0.444, hex: '#93633f' },
  { name: 'Caramel', tone: 0.556, hex: '#ad7c51' },
  { name: 'Honey', tone: 0.667, hex: '#c59567' },
  { name: 'Sand', tone: 0.778, hex: '#d9b08a' },
  { name: 'Ivory', tone: 0.889, hex: '#e6c5a8' },
  { name: 'Porcelain', tone: 1, hex: '#f0d8c6' },
];

/**
 * Iconographic colours (Phase 9): named custom colours for figures whose
 * colour is part of how they are described. Chosen by eye on the bodies, in
 * clay and textured modes; the shading adds warmth at the shadow's edge, so
 * the dark ones still read as skin.
 */
export interface IconicSkin {
  readonly id: string;
  readonly name: string;
  readonly hex: string;
  readonly note: string;
  /** Face and body colours that come with it (Phase 9.5), set with the skin. */
  readonly colours?: Partial<BodyColours>;
}

export const ICONIC_SKINS: readonly IconicSkin[] = [
  {
    id: 'shyama',
    name: 'Shyama',
    hex: '#3e3846',
    note: 'Dark, with a cool, faintly blue cast, like a rain cloud: Rama and Krishna as the texts describe them (śyāma). With pink eyelids, lips, palms and fingertips, and soles.',
    colours: { lids: '#b8707e', lips: '#c4707c', hands: '#c47080', feet: '#c47080' },
  },
  { id: 'nila', name: 'Nila', hex: '#41609c', note: 'The blue of Krishna and Vishnu in Pahari and Rajput paintings.' },
  { id: 'kala', name: 'Kala', hex: '#24222b', note: 'Black, as Kali is shown.' },
  { id: 'bhasma', name: 'Bhasma', hex: '#c9c6c0', note: 'Ash-white, as Shiva smeared with sacred ash.' },
  { id: 'gaura', name: 'Gaura', hex: '#e8c79a', note: 'Fair and golden, as Gauri (Parvati).' },
];

/** The skin new figures start with: Sand, on the natural scale. */
export const DEFAULT_SKIN = { mode: 'natural', tone: 0.778 } as const satisfies SkinColour;

/** The clay colour the figure shows when no skin colour is chosen. */
export const NEUTRAL_CLAY_HEX = '#c9bcae';

export type Rgb = [number, number, number];
type Lab = [number, number, number];

const HEX = /^#[0-9a-f]{6}$/;

/** Parses `#rrggbb` or `rrggbb` (any case) to a normalised `#rrggbb`, or null. */
export function normaliseHex(text: string): string | null {
  const t = text.trim().toLowerCase();
  const hex = t.startsWith('#') ? t : `#${t}`;
  return HEX.test(hex) ? hex : null;
}

export function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(rgb: readonly number[]): string {
  return `#${rgb.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('')}`;
}

const toLinear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);

function rgbToOklab([r8, g8, b8]: Rgb): Lab {
  const r = toLinear(r8);
  const g = toLinear(g8);
  const b = toLinear(b8);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToRgb([L, A, B]: Lab): Rgb {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

const STOP_LABS = SKIN_STOPS.map((s) => rgbToOklab(hexToRgb(s.hex)));

const clampTone = (tone: number) => Math.min(1, Math.max(0, Number.isFinite(tone) ? tone : 0));

/** The natural skin colour at `tone` (0 = deepest, 1 = palest), as `#rrggbb`. */
export function naturalSkinHex(tone: number): string {
  const t = clampTone(tone);
  let i = 0;
  while (i < SKIN_STOPS.length - 2 && t > SKIN_STOPS[i + 1]!.tone) i++;
  const a = SKIN_STOPS[i]!;
  const b = SKIN_STOPS[i + 1]!;
  const f = (t - a.tone) / (b.tone - a.tone);
  const la = STOP_LABS[i]!;
  const lb = STOP_LABS[i + 1]!;
  return rgbToHex(oklabToRgb([la[0] + (lb[0] - la[0]) * f, la[1] + (lb[1] - la[1]) * f, la[2] + (lb[2] - la[2]) * f]));
}

/** The named stop nearest to `tone`, for labelling the slider. */
export function nearestSkinStop(tone: number): SkinStop {
  const t = clampTone(tone);
  return SKIN_STOPS.reduce((best, s) => (Math.abs(s.tone - t) < Math.abs(best.tone - t) ? s : best));
}

/** The natural tone that looks most like `hex`: used when switching from a custom colour back to the natural scale. */
export function nearestNaturalTone(hex: string): number {
  const target = rgbToOklab(hexToRgb(hex));
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i <= 1000; i++) {
    const lab = rgbToOklab(hexToRgb(naturalSkinHex(i / 1000)));
    const d = (lab[0] - target[0]) ** 2 + (lab[1] - target[1]) ** 2 + (lab[2] - target[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i / 1000;
    }
  }
  return best;
}

/** Perceptual lightness (OKLab L, 0–1) of a colour. */
export function lightness(hex: string): number {
  return rgbToOklab(hexToRgb(hex))[0];
}

/** The colour a skin choice shows, or null for no colour (neutral clay / the body's texture). */
export function skinHex(skin: SkinColour | null): string | null {
  if (!skin) return null;
  // A creature's coat is drawn by the creature (Phase 14): no skin colour.
  return skin.mode === 'natural' ? naturalSkinHex(skin.tone) : skin.mode === 'coat' ? null : skin.rgb;
}

/** A tidy, valid skin value: tone clamped and rounded, colour lower-case. */
export function normaliseSkin(skin: SkinColour | null): SkinColour | null {
  if (!skin) return null;
  if (skin.mode === 'natural') return { mode: 'natural', tone: Math.round(clampTone(skin.tone) * 1000) / 1000 };
  if (skin.mode === 'coat') return { mode: 'coat', coat: skin.coat };
  const rgb = normaliseHex(skin.rgb);
  if (!rgb) throw new Error(`Not a colour: ${skin.rgb}`);
  return { mode: 'custom', rgb };
}
