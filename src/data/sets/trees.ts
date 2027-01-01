/**
 * The trees of the forests the pieces are set in (Phase 15.5): each species as
 * data, built by the tree builder (engine/sets/trees.ts) from a seed, so a
 * forest is the same every time it is drawn. Sizes are of grown trees, a
 * little under the largest, so a set's trees stand over the figures as a
 * forest's do.
 */

export type TreeId = 'sal' | 'palmyra' | 'kadamba' | 'banyan' | 'ashoka';

/**
 * How the crown grows:
 * - `oval`: limbs rising round the upper trunk into a rounded crown (sal, ashoka);
 * - `tiers`: a straight trunk to the top, limbs out level from it in tiers (kadamba);
 * - `spread`: a short, massive trunk, great limbs out level, roots hanging from them (banyan);
 * - `palm`: a bare column, a head of fan leaves at its top (palmyra).
 */
export type CrownForm = 'oval' | 'tiers' | 'spread' | 'palm';

export type Rgb = readonly [number, number, number];

export interface TreeSpecies {
  id: TreeId;
  name: string;
  botanical: string;
  /** From the ground to the crown's top (m): a tree of the species is drawn between these. */
  height: readonly [number, number];
  /** The trunk's radius at breast height (m), for a tree of the middle height. */
  girth: number;
  /** The share of the height that is bare trunk, below the crown. */
  bole: number;
  /** The crown's radius, as a share of the height. */
  spread: number;
  crown: CrownForm;
  /** Great limbs (or, for a palm, fronds). */
  limbs: number;
  bark: { dark: string; light: string; fissures: number };
  leaf: {
    dark: Rgb;
    light: Rgb;
    /** A leaf's length (m). */
    size: number;
    /** 0 standing out of the crown, 1 hanging from it. */
    droop?: number;
  };
  /** Its blossom, shown among the leaves (the season the pieces are set in). */
  bloom?: { colour: Rgb; share: number; patch?: number };
  /** Aerial roots hanging from the limbs (a banyan's), some of them grown into trunks. */
  aerialRoots?: number;
  description: string;
  sources: readonly string[];
}

export const TREE_SPECIES: readonly TreeSpecies[] = [
  {
    id: 'sal',
    name: 'Sal',
    botanical: 'Shorea robusta',
    height: [20, 27],
    girth: 0.42,
    bole: 0.55,
    spread: 0.2,
    crown: 'oval',
    limbs: 11,
    bark: { dark: '#3a2f26', light: '#85715b', fissures: 1 },
    leaf: { dark: [0.1, 0.19, 0.07], light: [0.38, 0.5, 0.18], size: 0.2 },
    description:
      'A tall, straight trunk clear of branches for half its height, its bark dark and deeply furrowed, a rounded crown of broad, glossy leaves. Rama pierces seven sal trees with one arrow to show Sugriva his strength.',
    sources: [
      'Valmiki, Ramayana, Kishkindha Kanda 12: Rama’s arrow pierces the seven sal trees (sapta sālāḥ)',
      'D. Brandis, “Indian Trees” (1906), Shorea robusta: a straight, clean bole, the bark dark brown and deeply furrowed, the leaves 10–25 cm, shining',
    ],
  },
  {
    id: 'palmyra',
    name: 'Palmyra palm',
    botanical: 'Borassus flabellifer',
    height: [14, 19],
    girth: 0.3,
    bole: 0.86,
    spread: 0.13,
    crown: 'palm',
    limbs: 36,
    bark: { dark: '#24211f', light: '#5a5550', fissures: 0.2 },
    leaf: { dark: [0.13, 0.24, 0.1], light: [0.45, 0.55, 0.22], size: 1.5 },
    description:
      'A bare, black column, swollen at its foot, ringed with the scars of fallen leaves; at its top a dense head of stiff fan leaves a metre and a half across on long stalks, the dead ones hanging brown below them. Valmiki’s tāla.',
    sources: [
      'Valmiki, Ramayana, Kishkindha Kanda: the tāla (palmyra) among the sal trees of the forests round Kishkindha',
      'D. Brandis, “Indian Trees” (1906), Borassus flabellifer: the stem black, to 20 m, the leaves fan-shaped, 1–1.5 m across, on stalks as long',
    ],
  },
  {
    id: 'kadamba',
    name: 'Kadamba',
    botanical: 'Neolamarckia cadamba',
    height: [15, 21],
    girth: 0.34,
    bole: 0.36,
    spread: 0.34,
    crown: 'tiers',
    limbs: 21,
    bark: { dark: '#4b4237', light: '#8f8575', fissures: 0.35 },
    leaf: { dark: [0.08, 0.2, 0.07], light: [0.32, 0.5, 0.17], size: 0.26 },
    bloom: { colour: [0.93, 0.66, 0.2], share: 0.07, patch: 0.7 },
    description:
      'A straight trunk to its top, its limbs standing out level in tiers, wide below and short above; large, glossy leaves, and in the rains its golden ball flowers.',
    sources: [
      'Valmiki, Ramayana, Kishkindha Kanda 28: the rains at Kishkindha, the kadamba in flower',
      'D. Brandis, “Indian Trees” (1906), Anthocephalus cadamba: the branches horizontal, in whorls; the flower heads orange, globose',
    ],
  },
  {
    id: 'banyan',
    name: 'Banyan',
    botanical: 'Ficus benghalensis',
    height: [13, 17],
    girth: 1.05,
    bole: 0.22,
    spread: 0.85,
    crown: 'spread',
    limbs: 9,
    bark: { dark: '#4f4a43', light: '#8f887b', fissures: 0.15 },
    leaf: { dark: [0.06, 0.15, 0.06], light: [0.27, 0.42, 0.15], size: 0.25 },
    aerialRoots: 60,
    description:
      'A short, massive trunk, great limbs standing out level far from it, a wide dome of dark, leathery leaves; roots hang from the limbs, and those that reach the ground grow into trunks of their own.',
    sources: [
      'Valmiki, Ramayana, Ayodhya Kanda: the great banyan Shyama by the Yamuna, to which Sita prays as the exiles cross',
      'D. Brandis, “Indian Trees” (1906), Ficus bengalensis: the aerial roots descending from the branches, many becoming stems; the bark greyish white, smooth',
    ],
  },
  {
    id: 'ashoka',
    name: 'Ashoka',
    botanical: 'Saraca asoca',
    height: [7, 9.5],
    girth: 0.2,
    bole: 0.17,
    spread: 0.46,
    crown: 'oval',
    limbs: 9,
    bark: { dark: '#3c2f29', light: '#76665c', fissures: 0.45 },
    leaf: { dark: [0.05, 0.16, 0.06], light: [0.24, 0.4, 0.14], size: 0.2, droop: 0.55 },
    bloom: { colour: [0.9, 0.33, 0.12], share: 0.12, patch: 0.5 },
    description:
      'A small tree with a dense, low crown of drooping, dark leaves, its orange and scarlet flowers in clusters on its branches. Sita is kept in Ravana’s grove of them, the Ashoka Vatika.',
    sources: [
      'Valmiki, Ramayana, Sundara Kanda 14–15: Hanuman finds Sita in the ashoka grove',
      'D. Brandis, “Indian Trees” (1906), Saraca indica: a small evergreen tree, the young leaves drooping, the flowers orange turning scarlet, in dense clusters',
    ],
  },
];

export const TREE_MAP: ReadonlyMap<TreeId, TreeSpecies> = new Map(TREE_SPECIES.map((t) => [t.id, t]));
