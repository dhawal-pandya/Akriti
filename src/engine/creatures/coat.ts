import type { CreatureData, PartKind } from './creatureBuild';

/**
 * A creature's coat (Phase 14): the colours its species' painter lays on its
 * skin, its hair (mane, tail) and its parts (ears, horns, tusks). Every coat
 * has a body and a hair colour; the other colours are the species' own
 * (a horse's points and star, a lion's pale belly, a bull's dark hump).
 */
export interface Coat {
  /** The main colour of the hair or hide. */
  body: string;
  /** The long hair: mane, forelock, tail. */
  mane: string;
  [colour: string]: string | undefined;
}

/** One of a species' sets of strands (its mane, its tail): how they are drawn and how they hang. */
export interface HairLook {
  /** Base width of a strand (m). */
  width: number;
  /** Arc length (m) over which a strand goes from following its root to falling freely. */
  stiff: readonly [number, number];
  /** How much a strand narrows to its tip (0–1). */
  taper?: number;
  /** Its colour in a coat (default: the coat's mane). */
  colour?: (c: Coat) => string;
  /** How far the wind moves its free part (default 1: a tail; a mane lying on the neck, less). */
  wind?: number;
}

export interface PartLook {
  color: string;
  roughness: number;
  clearcoat?: number;
  /** Takes the coat's hair texture (an ear) rather than a smooth surface (horn, ivory). */
  coated?: boolean;
}

/** How a species looks: its coats, how a coat is painted on its skin, its hair and parts. */
export interface SpeciesLook {
  coats: Record<string, Coat>;
  default: string;
  names: Record<string, string>;
  /** The skin's colours for a coat (linear, three per vertex). */
  paint: (body: CreatureData['body'], coat: Coat, out: Float32Array) => void;
  /** By the key of its strands in the species' data. */
  hair: Record<string, HairLook>;
  part: (kind: PartKind, coat: Coat) => PartLook;
  /** The eyes' colour; a pupil when the eye is light (a lion's amber). */
  eye: (coat: Coat) => { iris: string; pupil?: string };
  /** The coat's texture: hair (streaks along its lie), hide (creases) or scales (a serpent's), its depth (m) and where the legs begin (m up). */
  texture: { kind: 'hair' | 'hide' | 'scales'; bump: number; legTop: number; mark?: boolean };
  /** A drawn mark's colours (a cobra's spectacles: pale, edged dark). */
  mark?: (coat: Coat) => { pale: string; ring: string };
}
