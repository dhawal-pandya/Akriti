import type { TextileLook } from '../../engine/garments/textiles';

/**
 * Woven patterns (Roadmap 2, Phase 13.8; docs/SAREE.md, "Weaves"). A weave is
 * data: the cloth's colours, its body's figure, its border's figure and its
 * woven end (a saree's pallu). Any woven garment can take one; it keeps the
 * garment's shape and replaces its pattern. A new weave is a new entry.
 */
export interface WeaveDef {
  id: string;
  name: string;
  /** Where it is woven and what marks it. */
  note: string;
  /**
   * The cloth: its colours and silk, and the figures of its body, its border and its end. The end's
   * ground may be `base`, the cloth's own colour (so recolouring the cloth carries it).
   */
  look: Omit<TextileLook, 'pallu' | 'buti' | 'hide' | 'hemBorder' | 'topBorder'> & { pallu?: { depth: number; ground?: string | 'base' } };
  /**
   * How broad its border is, against the garment's own: each garment's borders keep their proportions
   * (a skirt's hem broad, a pallu's edges across the chest narrow, being pleated), times this.
   */
  borderScale: number;
}

const GOLD = '#d4a437';
const GOLD_LINE = '#f0c45a';

export const WEAVES: readonly WeaveDef[] = [
  {
    id: 'kanjeevaram',
    name: 'Kanjeevaram',
    note: 'Kanchipuram, Tamil Nadu: heavy silk in a strong colour with small gold butis; a broad contrasting border with a row of temple towers rising from it; the pallu in the border’s colour, crossed by rows of gold.',
    borderScale: 1.5,
    look: {
      base: '#9e1b32',
      border: GOLD,
      line: GOLD_LINE,
      borderGround: '#1f5c3a',
      borderStyle: 'temple',
      silk: 0.9,
      motif: { kind: 'flower', spacing: 0.07, size: 0.012 },
      pallu: { depth: 0.45 },
    },
  },
  {
    id: 'banarasi',
    name: 'Banarasi',
    note: 'Varanasi: silk brocade, a net (jaal) of gold diamonds over the body with a flower in each; a gold border; the pallu the most worked part, rows of gold on the cloth’s own colour.',
    borderScale: 1.25,
    look: {
      base: '#7b1028',
      border: GOLD,
      line: '#b8862b',
      borderStyle: 'zari',
      silk: 0.9,
      motif: { kind: 'jaal', spacing: 0.05, size: 0.0035 },
      pallu: { depth: 0.5, ground: 'base' },
    },
  },
  {
    id: 'paithani',
    name: 'Paithani',
    note: 'Paithan, Maharashtra: silk in one colour with small motifs; a border of another colour edged in gold; the pallu in the border’s colour, in rows of large gold flowers (its peacocks and lotuses are to come).',
    borderScale: 1.25,
    look: {
      base: '#5b2a86',
      border: GOLD,
      line: GOLD_LINE,
      borderGround: '#1f7a4d',
      borderStyle: 'zari',
      silk: 0.85,
      motif: { kind: 'flower', spacing: 0.09, size: 0.008 },
      pallu: { depth: 0.5 },
    },
  },
  {
    id: 'patola',
    name: 'Patola',
    note: 'Patan, Gujarat: double ikat, a grid of diamonds with feathered edges, the same on both faces; a broad striped border of dyed thread; the end worked like the body.',
    borderScale: 1.4,
    look: {
      base: '#a3161c',
      border: '#f2c14e',
      line: '#1a1a1a',
      borderStyle: 'stripes',
      zari: false,
      silk: 0.7,
      motif: { kind: 'ikat', spacing: 0.06, size: 0.03, colour: '#f3e6c4' },
    },
  },
  {
    id: 'bandhani',
    name: 'Bandhani',
    note: 'Gujarat and Rajasthan: tie-dyed, small pale dots in fours over the cloth where it was tied; a narrow striped border.',
    borderScale: 0.6,
    look: {
      base: '#b3123e',
      border: '#f2c14e',
      line: '#1f5c3a',
      borderStyle: 'stripes',
      zari: false,
      silk: 0.3,
      motif: { kind: 'dots', spacing: 0.05, size: 0.016, colour: '#f7ead0' },
    },
  },
  {
    id: 'kasavu',
    name: 'Kasavu',
    note: 'Kerala: cream cotton, plain, with a broad gold border (the kasavu is the gold itself); the end crossed by gold bands.',
    borderScale: 0.9,
    look: {
      base: '#efe6cf',
      border: GOLD,
      line: '#b8862b',
      borderStyle: 'zari',
      silk: 0.1,
      pallu: { depth: 0.35, ground: 'base' },
    },
  },
  {
    id: 'bengal-tant',
    name: 'Bengal tant',
    note: 'Bengal: crisp light cotton with small motifs in the border’s colour; a striped border in red; the end crossed by red bands.',
    borderScale: 1,
    look: {
      base: '#f4efe4',
      border: '#b3122e',
      line: '#1a1a1a',
      borderStyle: 'stripes',
      zari: false,
      silk: 0.05,
      motif: { kind: 'flower', spacing: 0.1, size: 0.01 },
      pallu: { depth: 0.3, ground: 'base' },
    },
  },
];

export const WEAVE_MAP: ReadonlyMap<string, WeaveDef> = new Map(WEAVES.map((w) => [w.id, w]));

/**
 * A garment's look in a weave, with a wearer's colours over it. The weave replaces the garment's
 * pattern (its butis, figures, border and end) and keeps nothing of it but the shape; without a weave
 * (or with one not in the catalogue) the garment keeps its own look. `colours`: the cloth's, the
 * border's, the motif's (null: as woven).
 */
export function wovenLook(
  own: TextileLook,
  weaveId: string | null | undefined,
  colours: { base: string | null; border: string | null; motif: string | null } | null,
): TextileLook {
  const weave = weaveId ? WEAVE_MAP.get(weaveId) : undefined;
  const pallu = weave?.look.pallu;
  const look: TextileLook = weave
    ? { ...weave.look, pallu: undefined, hemBorder: own.hemBorder * weave.borderScale, topBorder: own.topBorder * weave.borderScale }
    : { ...own };
  if (colours?.base) look.base = colours.base;
  if (colours?.border) look.border = colours.border;
  if (colours?.motif) {
    if (look.motif) look.motif = { ...look.motif, colour: colours.motif };
    if (look.buti) look.buti = { ...look.buti, colour: colours.motif };
    // A hide's marks are its motif.
    if (look.hide) look.hide = { ...look.hide, colour: colours.motif };
  }
  if (pallu) look.pallu = { depth: pallu.depth, ...(pallu.ground ? { ground: pallu.ground === 'base' ? look.base : pallu.ground } : {}) };
  return look;
}
