import type { GroundKind, SceneSet, SetHour } from '../../types/set';
import type { TreeId } from './trees';
import type { WaterDef } from './waters';

/**
 * The sets (Roadmap 2, Phase 15): data, drawn in code by engine/sets. A set is
 * built in layers, near to far: a level stage where the figures stand, ground
 * rolling away beyond it, things scattered near the figures, painted panels
 * standing round the scene like a theatre's flats, and the sky.
 */

/** A painted panel: a ring (or an arc) of scenery at `radius` metres, `height` tall at its highest. */
export interface PanelDef {
  kind: 'hills' | 'ridge' | 'trees' | 'city' | 'boulders';
  radius: number;
  height: number;
  /** An arc: its middle, degrees round the scene (0: in front, +Z; 180: behind), and its width. A ring without. */
  arc?: { at: number; width: number };
  /** Its own colour before distance pales it (a mountain's: its rock). */
  colour: string;
  /** A mountain's green growth on its lower slopes. */
  green?: string;
  /** How far it is, 0 (near) … 1 (far): how much of the sky's colour it takes. */
  distance: number;
  /** How jagged its outline is (hills and ridges), 0–1. */
  rough?: number;
  /** A city (Lanka): where its walls stand on the panel, as a share of its width, and smoke rising from it. */
  city?: { from: number; to: number; smoke: number; gold: string };
  /** Peaks to raise on it (Trikuta's three): where along it (0–1), how wide and how high (share of `height`). */
  peaks?: { at: number; width: number; height: number }[];
}

export interface ScatterDef {
  pebbles: number;
  grass: number;
  arrows: number;
  /** Rocks a quarter to half a metre across: where a battle's rocks fell (Phase 15.3). */
  rocks: number;
  /** Broken boughs lying about (Phase 15.3). */
  branches: number;
}

/** A forest standing round the clearing (Phase 15.5): real trees and heaps of boulders in the middle distance. */
export interface GroveDef {
  /** How many trees of each species. */
  trees: { species: TreeId; count: number }[];
  /** The ring they stand in (m): from the clearing's edge to short of the nearest panel. */
  from: number;
  to: number;
  /** Where round the scene (as a panel's arc); all round without. */
  arc?: { at: number; width: number };
  /** Heaps of granite boulders among them. */
  boulders?: number;
}

export interface SetDef {
  id: string;
  name: string;
  description: string;
  hour: SetHour;
  sunFrom: number;
  ground: GroundKind;
  haze: number;
  seed: number;
  /** The level stage round the figures (m): poses and feet stand on it exactly as on the studio floor. */
  stage: number;
  /** How high the ground rolls beyond the stage (m). */
  relief: number;
  /** Near to far. */
  panels: PanelDef[];
  scatter: ScatterDef;
  /** A forest round the clearing. */
  grove?: GroveDef;
  /** A river, a lake, the sea or an ocean. */
  water?: WaterDef;
  /** Dust hanging low over the ground, 0–1. */
  dust: number;
  /** A note on the set's sources. */
  note?: string;
}

export const SETS: readonly SetDef[] = [
  {
    id: 'lanka-field',
    name: 'The field before Lanka',
    description:
      'The plain below Trikuta where the vanaras and rakshasas met: trampled earth, spent arrows and stones, Lanka’s golden walls and towers on the mountain behind, smoke rising from it.',
    hour: 'afternoon',
    sunFrom: 55,
    ground: 'trampled',
    haze: 0.45,
    seed: 17,
    stage: 9,
    relief: 2.4,
    panels: [
      // Woods at the plain's edges, open towards Lanka.
      { kind: 'trees', radius: 32, height: 4.6, arc: { at: 0, width: 250 }, colour: '#44532c', distance: 0.2 },
      {
        kind: 'city',
        radius: 58,
        height: 13,
        arc: { at: 180, width: 96 },
        colour: '#7a6a55',
        green: '#56633a',
        distance: 0.2,
        rough: 0.5,
        // Trikuta: three peaks, Lanka on the middle one.
        peaks: [
          { at: 0.27, width: 0.3, height: 0.82 },
          { at: 0.5, width: 0.42, height: 1 },
          { at: 0.74, width: 0.28, height: 0.74 },
        ],
        city: { from: 0.4, to: 0.6, smoke: 0.7, gold: '#d9a443' },
      },
      { kind: 'hills', radius: 76, height: 9, colour: '#66708a', green: '#5e6f6a', distance: 0.55, rough: 0.35 },
    ],
    scatter: { pebbles: 1400, grass: 220, arrows: 46, rocks: 22, branches: 14 },
    dust: 0.5,
    note: 'Lanka on Trikuta’s lofty summit, ringed with ramparts of gold, its gates and mansions like white clouds: Valmiki, Sundara Kanda 2–3. The vanaras storm it with trees and rocks: Yuddha Kanda 42.',
  },  {
    id: 'kishkindha-forest',
    name: 'The forest at Kishkindha',
    description:
      'A clearing in the forest below Kishkindha: sal and palmyra, kadamba in flower, heaps of granite boulders among them, and the boulder hills behind, as at Hampi, where tradition places Kishkindha.',
    hour: 'morning',
    sunFrom: 40,
    ground: 'forest',
    haze: 0.3,
    seed: 23,
    stage: 9,
    relief: 3,
    panels: [
      // The forest beyond the trees standing round the clearing.
      { kind: 'trees', radius: 44, height: 8, colour: '#3d4c28', distance: 0.25 },
      // Hampi's hills of heaped granite boulders.
      {
        kind: 'boulders',
        radius: 64,
        height: 24,
        arc: { at: 180, width: 230 },
        colour: '#977660',
        green: '#4f6535',
        distance: 0.22,
        rough: 0.5,
        peaks: [
          { at: 0.16, width: 0.16, height: 0.7 },
          { at: 0.34, width: 0.2, height: 1 },
          { at: 0.55, width: 0.14, height: 0.62 },
          { at: 0.72, width: 0.22, height: 0.9 },
          { at: 0.88, width: 0.12, height: 0.55 },
        ],
      },
      { kind: 'hills', radius: 80, height: 10, colour: '#6a738a', green: '#5e6f6a', distance: 0.6, rough: 0.35 },
    ],
    scatter: { pebbles: 700, grass: 380, arrows: 0, rocks: 10, branches: 10 },
    grove: {
      trees: [
        { species: 'sal', count: 16 },
        { species: 'palmyra', count: 12 },
        { species: 'kadamba', count: 6 },
        { species: 'banyan', count: 1 },
        { species: 'ashoka', count: 3 },
      ],
      from: 14,
      to: 38,
      boulders: 10,
    },
    dust: 0.15,
    note: 'Vali and Sugriva fought in the forest outside Kishkindha while Rama, hidden among its trees, shot Vali: Valmiki, Kishkindha Kanda 14–16. Its sal trees are those Rama pierced seven together (Kishkindha Kanda 12); the kadamba flowers with the rains (Kishkindha Kanda 28). The boulder hills are Hampi’s, where tradition places Kishkindha.',
  },
  {
    id: 'river-dawn',
    name: 'A river at sunrise',
    description:
      'A broad river at sunrise, the sun coming up over the far bank and laying a path of light on the water; a sandy bank with reeds, palmyras and a banyan; the far bank a low line of trees.',
    hour: 'dawn',
    sunFrom: 170,
    ground: 'shore',
    haze: 0.35,
    seed: 31,
    stage: 7,
    relief: 1.6,
    water: { kind: 'river', look: 'river', at: 180, distance: 9, width: 38, level: -0.35, waves: 0.15, reeds: 70 },
    panels: [
      // The far bank, across the water.
      { kind: 'trees', radius: 86, height: 5, arc: { at: 180, width: 160 }, colour: '#3f4a2e', distance: 0.5 },
      // Woods behind the near bank.
      { kind: 'trees', radius: 44, height: 7, arc: { at: 0, width: 190 }, colour: '#3e4b2a', distance: 0.3 },
      { kind: 'hills', radius: 92, height: 6, arc: { at: 0, width: 200 }, colour: '#6f7590', green: '#667070', distance: 0.75, rough: 0.3 },
    ],
    scatter: { pebbles: 500, grass: 160, arrows: 0, rocks: 0, branches: 2 },
    grove: {
      trees: [
        { species: 'palmyra', count: 7 },
        { species: 'banyan', count: 1 },
        { species: 'ashoka', count: 2 },
      ],
      from: 13,
      to: 36,
      arc: { at: 0, width: 230 },
    },
    dust: 0.1,
    note: 'For Karna at his prayers to the Sun, standing in the water, when Indra comes to him as a brahmin to ask for his armour and earrings: Mahabharata, Vana Parva, the Kundalaharana. Karna ruled Anga, on the Ganga. The river, its banks and the hour are ours.',
  },
  {
    id: 'kaliya-pool',
    name: 'The Kaliya pool in the Yamuna',
    description:
      'A deep pool in the Yamuna by Vrindavan, its water dark and troubled by Kaliya’s poison; reeds at its edge, a kadamba on the bank, the woods of Vrindavan round it.',
    hour: 'morning',
    sunFrom: 50,
    ground: 'grass',
    haze: 0.35,
    seed: 37,
    stage: 6,
    relief: 2,
    // The pool is all round the figures: Krishna dances on Kaliya's hoods in the water.
    water: { kind: 'lake', look: 'kalindi', at: 180, distance: -14, width: 40, level: -0.05, waves: 0.3, reeds: 40 },
    panels: [
      { kind: 'trees', radius: 52, height: 8, colour: '#3a4828', distance: 0.3 },
      { kind: 'hills', radius: 84, height: 5, arc: { at: 180, width: 200 }, colour: '#6d7488', green: '#626e68', distance: 0.7, rough: 0.25 },
    ],
    scatter: { pebbles: 200, grass: 260, arrows: 0, rocks: 0, branches: 4 },
    grove: {
      trees: [
        { species: 'kadamba', count: 6 },
        { species: 'ashoka', count: 4 },
        { species: 'banyan', count: 1 },
      ],
      from: 24,
      to: 44,
    },
    dust: 0.05,
    note: 'Kaliya’s pool in the Yamuna, its water boiling with his poison, the trees on its bank withered; Krishna climbs a kadamba on the bank and leaps in: Bhagavata Purana 10.16. The Yamuna is dark (Kalindi, the Sun’s daughter). The woods and the hour are ours.',
  },
  {
    id: 'sea-shore',
    name: 'The shore of the southern sea',
    description:
      'The shore of the southern sea where Rama’s army came to the water before the crossing to Lanka: sand and surf, palmyras along the beach, the hills of Mahendra behind.',
    hour: 'afternoon',
    sunFrom: 120,
    ground: 'sand',
    haze: 0.35,
    seed: 43,
    stage: 8,
    relief: 1.4,
    water: { kind: 'sea', look: 'sea', at: 180, distance: 10, level: -0.3, waves: 0.55 },
    panels: [
      { kind: 'trees', radius: 46, height: 6, arc: { at: 0, width: 200 }, colour: '#3f4d2b', distance: 0.3 },
      { kind: 'hills', radius: 74, height: 16, arc: { at: 0, width: 230 }, colour: '#73756c', green: '#5b6a45', distance: 0.5, rough: 0.5 },
    ],
    scatter: { pebbles: 260, grass: 60, arrows: 0, rocks: 4, branches: 3 },
    grove: {
      trees: [{ species: 'palmyra', count: 16 }],
      from: 12,
      to: 40,
      arc: { at: 0, width: 240 },
    },
    dust: 0.1,
    note: 'Rama’s army comes down to the shore below Mahendra and camps by the sea: Valmiki, Yuddha Kanda 4–5. The palmyras and the hour are ours.',
  },
  {
    id: 'ocean-of-milk',
    name: 'The ocean of milk',
    description: 'Kshira Sagara, the ocean of milk, where Vishnu lies on Shesha: cream-white swells to the horizon under a pale sky.',
    hour: 'morning',
    sunFrom: 60,
    ground: 'sand',
    haze: 0.55,
    seed: 47,
    stage: 6,
    relief: 0,
    // Everywhere: the figures float on it.
    water: { kind: 'ocean', look: 'milk', at: 0, distance: 0, level: -0.1, waves: 0.8 },
    panels: [],
    scatter: { pebbles: 0, grass: 0, arrows: 0, rocks: 0, branches: 0 },
    dust: 0,
    note: 'Vishnu lies on Shesha in the ocean of milk, Kshira Sagara, as in the Anantashayana images; the ocean churned for amrita in Bhagavata Purana 8.7. Its look is ours.',
  },
];

export const SET_MAP: ReadonlyMap<string, SetDef> = new Map(SETS.map((s) => [s.id, s]));

/** A set as its definition makes it (its own hour, ground, haze and seed). */
export function defaultSceneSet(def: SetDef): SceneSet {
  return { id: def.id, seed: def.seed, hour: def.hour, sunFrom: def.sunFrom, ground: def.ground, haze: def.haze, detail: 'full', turn: 0 };
}
