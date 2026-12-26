import type { BodyColours } from '../../types/figure';

/**
 * Face and body colours beyond the skin (Roadmap 2, Phase 9.5). Each part is
 * as modelled (null) or a colour. The swatches are starting points, named as
 * a painter would; any colour can be picked.
 */
export type BodyColourPart = keyof BodyColours;

export const DEFAULT_COLOURS: BodyColours = { eyes: null, face: null, lips: null, lids: null, hands: null, feet: null };

export const BODY_COLOUR_PARTS: readonly { id: BodyColourPart; name: string; note: string; swatches: readonly { name: string; hex: string }[] }[] = [
  {
    id: 'eyes',
    name: 'Eyes',
    note: 'The irises; the whites and pupils stay as they are.',
    swatches: [
      { name: 'Black', hex: '#1c1512' },
      { name: 'Dark brown', hex: '#3b2416' },
      { name: 'Hazel', hex: '#7a5a2e' },
      { name: 'Grey', hex: '#6d7680' },
      { name: 'Blue', hex: '#3f6a9c' },
      { name: 'Green', hex: '#4c7448' },
    ],
  },
  {
    id: 'face',
    name: 'Face',
    note: 'The bare face round the eyes, nose and mouth, apart from the skin: a vanara’s face (Hanuman’s is reddish, like the sun at twilight).',
    swatches: [
      { name: 'Twilight red', hex: '#a9473a' },
      { name: 'Tawny', hex: '#a8743f' },
      { name: 'Pale', hex: '#d9b494' },
      { name: 'Grey', hex: '#7d7670' },
      { name: 'Dark', hex: '#3d2b26' },
    ],
  },
  {
    id: 'lips',
    name: 'Lips',
    note: 'Pink or red lips, as paintings and painted images give them.',
    swatches: [
      { name: 'Pink', hex: '#c4707c' },
      { name: 'Rose', hex: '#b04f5e' },
      { name: 'Kumkum red', hex: '#a8262e' },
      { name: 'Brown', hex: '#6e3b34' },
      { name: 'Dark', hex: '#3a2226' },
    ],
  },
  {
    id: 'lids',
    name: 'Eyelids',
    note: 'The skin of the lids, upper and lower, at the lashes.',
    swatches: [
      { name: 'Pink', hex: '#b8707e' },
      { name: 'Rose brown', hex: '#8a5458' },
      { name: 'Kajal', hex: '#231a1a' },
    ],
  },
  {
    id: 'hands',
    name: 'Palms and fingertips',
    note: 'Pink palms and fingertips, or alta and henna.',
    swatches: [
      { name: 'Pink', hex: '#c47080' },
      { name: 'Alta red', hex: '#b3242c' },
      { name: 'Henna', hex: '#9a4a22' },
    ],
  },
  {
    id: 'feet',
    name: 'Soles',
    note: 'The soles of the feet, pink or painted with alta or henna.',
    swatches: [
      { name: 'Pink', hex: '#c47080' },
      { name: 'Alta red', hex: '#b3242c' },
      { name: 'Henna', hex: '#9a4a22' },
    ],
  },
];

const HEX = /^#?([0-9a-fA-F]{6})$/;

/** Colours made valid: lower-case `#rrggbb` or null per part; null when every part is as modelled. */
export function normaliseColours(colours: Partial<BodyColours> | null | undefined): BodyColours | null {
  if (!colours) return null;
  const out = { ...DEFAULT_COLOURS };
  for (const part of Object.keys(DEFAULT_COLOURS) as BodyColourPart[]) {
    const m = HEX.exec(colours[part] ?? '');
    out[part] = m ? `#${m[1]!.toLowerCase()}` : null;
  }
  return Object.values(out).some((v) => v) ? out : null;
}

export function sameColours(a: BodyColours | null, b: BodyColours | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
