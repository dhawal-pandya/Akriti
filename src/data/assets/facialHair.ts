import type { HairParams } from '../../types/figure';

/**
 * Moustaches and beards (Roadmap 2, Phase 11) as data: which parts of the
 * face grow hair and how it lies. The builder grows strands from the body's
 * measured lower face (`faceFits.ts`), so every style fits every face, head
 * and sculpt; a long beard hangs and is draped against the chest. A new style
 * is a new entry here, no engine change.
 */

export interface MoustacheSpec {
  /** Hair length at length 100% (metres). */
  length: number;
  /** How far past the mouth's corners it reaches (degrees of azimuth on the face grid). */
  past: number;
  /** How the hair lies: 0 straight down over the lip … 1 swept out to the sides. */
  sweep: number;
  /** The ends curled up (a twirled moustache), 0 … 1, and how long the twirled hair is (metres at 100%). */
  twirl?: number;
  twirlLength?: number;
  /** Thickness off the skin at the tips (metres). */
  shell: number;
}

export interface BeardSpec {
  /** Hair length at length 100% (metres): at the chin; the cheeks take `cheekLength` of it. */
  length: number;
  cheekLength: number;
  /** How high on the cheek: 0 a line along the jaw … 1 up to the cheekbone. */
  cheek: number;
  /** How far down the throat: 0 the jaw's underside … 1 well down the throat. */
  neck: number;
  /** Sideburns up to the temples (joining the scalp hair). */
  sideburns: boolean;
  /** The beard only on the chin, this wide (degrees either side of the middle): a goatee. */
  chinOnly?: number;
  /** Thickness of the beard off the skin (metres) at the chin. */
  shell: number;
  /** Hangs below the chin and is draped (long beards), narrowing to `point` (0 broad … 1 pointed). */
  hang?: { point: number };
  /** The front of the face left bare this wide (degrees either side of the middle), down to under the chin: a vanara's muzzle in a ruff. */
  bare?: number;
  /** How the hair lies: 0 down (a beard) … 1 swept out from the face (a ruff). */
  flare?: number;
}

export interface FacialHairStyle {
  id: string;
  moustache?: MoustacheSpec;
  beard?: BeardSpec;
  /** Strands per square centimetre of skin at the default detail. */
  density: number;
  /** Ribbon width at the root (metres). */
  width: number;
  defaults: Required<Pick<HairParams, 'length' | 'colour' | 'curl'>>;
}

export const FACIAL_HAIR_DEFAULTS: FacialHairStyle['defaults'] = { length: 1, colour: '#1b1410', curl: 0.1 };

const style = (s: Omit<FacialHairStyle, 'defaults'> & { defaults?: Partial<FacialHairStyle['defaults']> }): FacialHairStyle => ({ ...s, defaults: { ...FACIAL_HAIR_DEFAULTS, ...s.defaults } });

const TRIMMED_MOUSTACHE: MoustacheSpec = { length: 0.011, past: 2, sweep: 0.3, shell: 0.003 };

export const FACIAL_HAIR_STYLES: Record<string, FacialHairStyle> = {
  moustache: style({ id: 'moustache', moustache: TRIMMED_MOUSTACHE, density: 45, width: 0.0013 }),
  'moustache-twirled': style({
    id: 'moustache-twirled',
    moustache: { length: 0.018, past: 12, sweep: 1, twirl: 1, twirlLength: 0.07, shell: 0.007 },
    density: 45,
    width: 0.0015,
  }),
  'beard-trimmed': style({
    id: 'beard-trimmed',
    moustache: TRIMMED_MOUSTACHE,
    beard: { length: 0.012, cheekLength: 0.8, cheek: 0.3, neck: 0.35, sideburns: true, shell: 0.006 },
    density: 40,
    width: 0.0016,
  }),
  'beard-goatee': style({
    id: 'beard-goatee',
    moustache: { ...TRIMMED_MOUSTACHE, past: 6 },
    beard: { length: 0.025, cheekLength: 0.6, cheek: 0, neck: 0.15, sideburns: false, chinOnly: 22, shell: 0.012 },
    density: 24,
    width: 0.0015,
  }),
  'beard-full': style({
    id: 'beard-full',
    moustache: { length: 0.02, past: 6, sweep: 0.35, shell: 0.006 },
    beard: { length: 0.055, cheekLength: 0.5, cheek: 0.75, neck: 0.6, sideburns: true, shell: 0.03 },
    density: 15,
    width: 0.0019,
    defaults: { curl: 0.2 },
  }),
  // A vanara's ruff (Phase 13.5): fur framing the face from the temples round the jaw, the muzzle bare.
  'vanara-ruff': style({
    id: 'vanara-ruff',
    beard: { length: 0.055, cheekLength: 0.9, cheek: 1, neck: 0.45, sideburns: true, shell: 0.035, bare: 34, flare: 0.8 },
    density: 24,
    width: 0.0019,
    defaults: { colour: '#8a5a2b', curl: 0.15 },
  }),
  'beard-long': style({
    id: 'beard-long',
    moustache: { length: 0.035, past: 10, sweep: 0.25, shell: 0.008 },
    beard: { length: 0.26, cheekLength: 0.12, cheek: 0.8, neck: 0.55, sideburns: true, shell: 0.02, hang: { point: 0.65 } },
    density: 14,
    width: 0.0019,
    defaults: { curl: 0.15 },
  }),
};

/** A facial hair style's settings with a figure's overrides. */
export function facialHairSettings(styleId: string, params: HairParams | undefined): FacialHairStyle['defaults'] {
  const s = FACIAL_HAIR_STYLES[styleId];
  const base = s?.defaults ?? FACIAL_HAIR_DEFAULTS;
  return { length: params?.length ?? base.length, colour: params?.colour ?? base.colour, curl: params?.curl ?? base.curl };
}

/** Slider range for the length (a fraction of the style's own). */
export const FACIAL_HAIR_LENGTH: [number, number] = [0.3, 2];
