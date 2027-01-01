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
  kind: 'hills' | 'ridge' | 'trees' | 'city' | 'boulders' | 'army';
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
  city?: {
    from: number;
    to: number;
    smoke: number;
    gold: string;
    /** Its mansions' stone (white as clouds without). */
    stone?: string;
    /** On the plain, not levelled onto a summit (a court's palaces). */
    plain?: boolean;
    /** How much larger than a far city's its buildings are drawn (a near one's). */
    scale?: number;
    /** Its rampart and gate tower; with them unless false. */
    walls?: boolean;
    /** A storey's height as drawn (m): a near city's are a palace's own. */
    storey?: number;
  };
  /**
   * An army on the plain (Kurukshetra): how many ranks deep, the shares of
   * elephants and chariots among its units (the rest foot soldiers), its
   * banners' colours, the dust it raises (0–1). Fallen: the field after a
   * day's battle, no ranks standing.
   */
  army?: { ranks: number; elephants: number; chariots: number; banners: string[]; dust: number; fallen?: boolean };
  /** Peaks to raise on it (Trikuta's three): where along it (0–1), how wide and how high (share of `height`). */
  peaks?: { at: number; width: number; height: number }[];
  /** Snow down from its crest (Kailasa's): the share of the mountain it covers, 0–1, lying in the gullies. */
  snow?: number;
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

/**
 * A pillared hall round an open court (Phase 15.7), built in 3D: colonnades
 * two rows deep on three sides (behind the figures and to either side; the
 * front open), on a raised floor, under a flat roof with its eaves and a
 * parapet of little pavilions, walled at the back; turned with the backdrop.
 */
export interface HallDef {
  /** The open court: half its width to the side colonnades, how far back the rear one stands, how far forward the sides run (m). */
  width: number;
  back: number;
  front: number;
  /** The pillars' spacing along a colonnade, their height from the hall's floor to the beams, and the hall's depth to its wall (m). */
  spacing: number;
  height: number;
  depth: number;
  /** The hall's floor above the court (m). */
  plinth: number;
  /** The stone, its bands and carving (gilded, or a darker stone), the wall inside. */
  stone: string;
  trim: string;
  gilt: boolean;
  wall: string;
  /** Garlands swagged between the front pillars, in these flowers' colours. */
  garlands?: string[];
}

/**
 * A hall indoors (Phase 15.7, Ayodhya's durbar): walled on all four sides and
 * roofed, rows of pillars either side of a nave, a coffered ceiling, windows
 * and a great doorway onto the city outside. Its walls face inward only, so a
 * camera drawn back through one still sees in; turned with the backdrop.
 */
export interface InteriorDef {
  /** The walls: half the width across, how far behind and in front of the middle the back and front walls stand (m). */
  width: number;
  back: number;
  front: number;
  /** The rows of pillars (each row's x, mirrored either side of the nave), their spacing front to back, their height to the beams (m). */
  rows: number[];
  spacing: number;
  height: number;
  /** The stone, its bands (gilded, or a darker stone), the walls. */
  stone: string;
  trim: string;
  gilt: boolean;
  wall: string;
  /** The hanging on the back wall's middle, behind where the throne stands. */
  hanging: string;
  /** Garlands swagged between the pillars of the rows by the nave, in these flowers' colours. */
  garlands?: string[];
  /** Brass lamps hung on chains down the nave, alight. */
  lamps?: boolean;
}

/**
 * A fortress's rampart behind the figures (Phase 15.9, Lanka's), built in 3D:
 * a wall of gold on a footing of dark stone, set with gems, crenellated, with
 * round bastions along it and a great gate tower, its gateway arched in gold
 * and its doors thrown open; a bridge over the moat to the gate, a torana at
 * its end. Built in the backdrop's frame: the wall's face runs across x at
 * z = −back.
 */
export interface RampartDef {
  /** The wall's face behind the middle, how far it runs either side of it, its height to the walkway and its thickness (m). */
  back: number;
  half: number;
  height: number;
  thick: number;
  /** The gate tower: where along the wall (x), its height to its crowning vault, the gateway's width and height to its arch's crown (m). */
  gate: { at: number; tower: number; width: number; height: number };
  /** The bastions' spacing along the wall (m). */
  spacing: number;
  /** The gold, the stone of the footing, the gate tower's white (like clouds), the gems set in the wall (coral, cat's-eye, pearl …). */
  gold: string;
  stone: string;
  white: string;
  gems: string[];
  /** Pennants on the bastions and the gate tower. */
  banners: string[];
  /** The bridge over the moat to the gate: its width and its length from the wall (m); gold pillars on pedestals along it. */
  bridge?: { width: number; length: number };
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
  /** A pillared hall round the court. */
  hall?: HallDef;
  /** A hall indoors, the figures inside it. */
  interior?: InteriorDef;
  /** A fortress's rampart and gate behind the figures. */
  rampart?: RampartDef;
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
    id: 'lanka-gates',
    name: 'Before Lanka’s gates',
    description:
      'The plain under Lanka’s golden rampart, where the rakshasas sallied out against the vanaras: the wall of gold set with gems, round bastions with pavilions and pennants, the great white gate tower with its golden arch and its doors thrown open, a bridge over the moat with gold pillars, Trikuta rising behind with the city on its summit.',
    hour: 'afternoon',
    sunFrom: 60,
    ground: 'trampled',
    haze: 0.4,
    seed: 42,
    stage: 9,
    relief: 1.2,
    rampart: {
      back: 40,
      half: 64,
      height: 12,
      thick: 6,
      gate: { at: 6, tower: 31, width: 7, height: 9.5 },
      spacing: 15,
      gold: '#d2a043',
      stone: '#4c4640',
      white: '#ede7da',
      gems: ['#c4352b', '#d7a23b', '#2f7a57', '#f1ece0', '#2f4f9a'],
      banners: ['#a8231f', '#1e1a18', '#d9a443'],
      bridge: { width: 8, length: 11 },
    },
    water: { kind: 'moat', look: 'moat', at: 180, distance: 29.5, width: 7.5, length: 128, level: -0.7, waves: 0.05, reeds: 6 },
    panels: [
      // Woods at the plain's edges either side, open towards Lanka.
      { kind: 'trees', radius: 34, height: 4.8, arc: { at: 0, width: 170 }, colour: '#44532c', distance: 0.2 },
      {
        kind: 'city',
        radius: 110,
        height: 66,
        arc: { at: 180, width: 120 },
        colour: '#7a6a55',
        green: '#56633a',
        distance: 0.3,
        rough: 0.5,
        // Trikuta: three peaks, the city on the middle one.
        peaks: [
          { at: 0.25, width: 0.3, height: 0.8 },
          { at: 0.5, width: 0.42, height: 1 },
          { at: 0.76, width: 0.28, height: 0.72 },
        ],
        city: { from: 0.4, to: 0.6, smoke: 0.8, gold: '#d9a443' },
      },
      { kind: 'hills', radius: 96, height: 9, arc: { at: 0, width: 200 }, colour: '#66708a', green: '#5e6f6a', distance: 0.55, rough: 0.35 },
    ],
    scatter: { pebbles: 1300, grass: 160, arrows: 40, rocks: 26, branches: 18 },
    dust: 0.55,
    note: 'Lanka’s four great gates with strong doors and huge bars, engines and iron shataghnis at them; a great rampart of gold set with gems, coral, cat’s-eyes and pearls; deep moats with crocodiles, and draw-bridges at the gates, the chief one with gold pillars and pedestals: Valmiki, Yuddha Kanda 3.11–18. The city on Trikuta’s summit: Sundara Kanda 2. The vanaras tear at its ramparts and golden arches and the rakshasas sally out of the gates: Yuddha Kanda 42. The wall at the mountain’s foot, its bastions and the gate tower’s form are ours.',
  },
  {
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
      // The far bank, across the water (the river flows away to either side, open to the sky).
      { kind: 'trees', radius: 86, height: 5, arc: { at: 183, width: 96 }, colour: '#3f4a2e', distance: 0.5 },
      // Woods behind the near bank.
      { kind: 'trees', radius: 44, height: 7, arc: { at: 0, width: 190 }, colour: '#3e4b2a', distance: 0.3 },
      { kind: 'hills', radius: 92, height: 6, arc: { at: 0, width: 186 }, colour: '#6f7590', green: '#667070', distance: 0.75, rough: 0.3 },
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
      { kind: 'hills', radius: 74, height: 16, arc: { at: 0, width: 184 }, colour: '#73756c', green: '#5b6a45', distance: 0.5, rough: 0.5 },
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
  {
    id: 'chitrakuta',
    name: 'Chitrakuta, by the Mandakini',
    description:
      'The hermitage country at Chitrakuta: a clearing on the bank of the Mandakini, clear and quick over its stones, a wooded hill behind, kadamba, sal and ashoka round it.',
    hour: 'morning',
    sunFrom: 70,
    ground: 'grass',
    haze: 0.3,
    seed: 53,
    stage: 8,
    relief: 2.4,
    water: { kind: 'river', look: 'river', at: 205, distance: 10, width: 18, level: -0.4, waves: 0.3, reeds: 40 },
    panels: [
      // Woods on the near bank; the river flows away to either side, open to the sky.
      { kind: 'trees', radius: 46, height: 8, arc: { at: 26, width: 204 }, colour: '#3b4a27', distance: 0.25 },
      // The hill of Chitrakuta across the river, wooded to its top.
      { kind: 'ridge', radius: 72, height: 22, arc: { at: 206, width: 116 }, colour: '#5f6548', green: '#485d2e', distance: 0.38, rough: 0.4, peaks: [{ at: 0.5, width: 0.45, height: 1 }] },
      { kind: 'hills', radius: 86, height: 9, arc: { at: 205, width: 130 }, colour: '#69708a', green: '#5f6e68', distance: 0.65, rough: 0.35 },
      { kind: 'hills', radius: 88, height: 8, arc: { at: 25, width: 188 }, colour: '#69708a', green: '#5f6e68', distance: 0.65, rough: 0.35 },
    ],
    scatter: { pebbles: 420, grass: 320, arrows: 0, rocks: 0, branches: 6 },
    grove: {
      trees: [
        { species: 'sal', count: 8 },
        { species: 'kadamba', count: 6 },
        { species: 'ashoka', count: 5 },
        { species: 'banyan', count: 1 },
      ],
      from: 14,
      to: 36,
    },
    dust: 0.08,
    note: 'Chitrakuta, where Rama, Sita and Lakshmana lived by the Mandakini, and where Bharata came to ask Rama back and took up his sandals: Valmiki, Ayodhya Kanda 56 (the leaf hut built), 94–95 (Rama shows Sita the hill and the river), 112 (the sandals). Valmiki’s trees there are many; these are ours among them. The hour is ours.',
  },
  {
    id: 'panchavati',
    name: 'Panchavati, by the Godavari',
    description:
      'The forest at Panchavati where Rama, Sita and Lakshmana made their last hermitage: a clearing by the Godavari, sal, palmyra, kadamba and flowering ashoka round it, hills beyond the river.',
    hour: 'afternoon',
    sunFrom: 250,
    ground: 'grass',
    haze: 0.35,
    seed: 61,
    stage: 8,
    relief: 2.2,
    water: { kind: 'river', look: 'river', at: 170, distance: 12, width: 30, level: -0.4, waves: 0.12, reeds: 50 },
    panels: [
      // Woods on the near bank; hills beyond the Godavari, the river flowing away between them.
      { kind: 'trees', radius: 48, height: 7, arc: { at: 352, width: 218 }, colour: '#3e4c29', distance: 0.28 },
      { kind: 'hills', radius: 82, height: 12, arc: { at: 170, width: 112 }, colour: '#6b7189', green: '#5b6c52', distance: 0.6, rough: 0.4 },
      { kind: 'hills', radius: 86, height: 9, arc: { at: 350, width: 192 }, colour: '#6b7189', green: '#5b6c52', distance: 0.62, rough: 0.4 },
    ],
    scatter: { pebbles: 400, grass: 340, arrows: 0, rocks: 0, branches: 6 },
    grove: {
      trees: [
        { species: 'sal', count: 10 },
        { species: 'palmyra', count: 6 },
        { species: 'kadamba', count: 4 },
        { species: 'ashoka', count: 6 },
      ],
      from: 14,
      to: 38,
    },
    dust: 0.08,
    note: 'Panchavati on the Godavari, where Lakshmana builds the hermitage among sal, palmyra, ashoka and other trees (Valmiki, Aranya Kanda 15), and where the golden deer comes to Sita (Aranya Kanda 42–43). The hour is ours.',
  },
  {
    id: 'pampa',
    name: 'Pampa’s lake, below Rishyamuka',
    description:
      'The lotus lake of Pampa in spring, clear and full of lotuses, reeds at its edge; the forest of Kishkindha round it, and Rishyamuka’s boulder hill behind, as at Hampi.',
    hour: 'morning',
    sunFrom: 60,
    ground: 'forest',
    haze: 0.3,
    seed: 59,
    stage: 8,
    relief: 2.5,
    water: { kind: 'lake', look: 'lake', at: 180, distance: 10, width: 44, level: -0.3, waves: 0.06, lotus: 240, reeds: 70 },
    panels: [
      // The woods round the lake, open across it to Rishyamuka.
      { kind: 'trees', radius: 44, height: 8, arc: { at: 0, width: 294 }, colour: '#3d4c28', distance: 0.25 },
      {
        kind: 'boulders',
        radius: 66,
        height: 22,
        arc: { at: 180, width: 200 },
        colour: '#977660',
        green: '#4f6535',
        distance: 0.24,
        rough: 0.5,
        peaks: [
          { at: 0.22, width: 0.2, height: 0.7 },
          { at: 0.5, width: 0.24, height: 1 },
          { at: 0.78, width: 0.18, height: 0.6 },
        ],
      },
      { kind: 'hills', radius: 82, height: 10, colour: '#6a738a', green: '#5e6f6a', distance: 0.6, rough: 0.35 },
    ],
    scatter: { pebbles: 500, grass: 300, arrows: 0, rocks: 6, branches: 6 },
    grove: {
      trees: [
        { species: 'sal', count: 10 },
        { species: 'palmyra', count: 8 },
        { species: 'kadamba', count: 5 },
        { species: 'ashoka', count: 4 },
      ],
      from: 13,
      to: 36,
      boulders: 8,
    },
    dust: 0.1,
    note: 'Pampa, the lotus lake where Rama grieves for Sita in spring (Valmiki, Kishkindha Kanda 1), and where Hanuman, sent by Sugriva from Rishyamuka, comes to him in a mendicant’s guise (Kishkindha Kanda 2–3). The lake at Hampi called Pampa Sarovar is where tradition places it. The forest and the hour are ours.',
  },
  {
    id: 'night-sea',
    name: 'Over the sea at night',
    description: 'High over the sea at night: the moon on the water far below, stars and long clouds. For Hanuman flying back with the mountain of herbs.',
    hour: 'night',
    sunFrom: 200,
    ground: 'sand',
    haze: 0.2,
    seed: 67,
    stage: 6,
    relief: 0,
    // Thirty metres below the figures: they are in the air.
    water: { kind: 'ocean', look: 'sea', at: 0, distance: 0, level: -30, waves: 0.35 },
    panels: [],
    scatter: { pebbles: 0, grass: 0, arrows: 0, rocks: 0, branches: 0 },
    dust: 0,
    note: 'Hanuman flies to the Himalaya for the herbs and back by night, carrying the whole mountain because he cannot tell the herbs apart (Valmiki, Yuddha Kanda 74). The height and the sea are ours.',
  },
  {
    id: 'kailasa',
    name: 'Kailasa, above Manasarovara',
    description: 'Shiva’s mountain: Kailasa’s snow-streaked pyramid above the blue lake of Manasarovara, a snowy plain round the figures, far ranges behind.',
    hour: 'morning',
    sunFrom: 110,
    ground: 'snow',
    haze: 0.15,
    seed: 71,
    stage: 8,
    relief: 2,
    water: { kind: 'lake', look: 'glacial', at: 180, distance: 18, width: 56, level: -0.5, waves: 0.2 },
    panels: [
      // Kailasa: a broad pyramid, dark rock banded with snow.
      { kind: 'ridge', radius: 88, height: 38, arc: { at: 180, width: 110 }, colour: '#4d423e', green: '#5e5450', distance: 0.28, rough: 0.15, snow: 0.8, peaks: [{ at: 0.5, width: 0.42, height: 1 }] },
      { kind: 'ridge', radius: 93, height: 17, colour: '#6f6a70', green: '#857d79', distance: 0.55, rough: 0.6, snow: 0.55 },
    ],
    scatter: { pebbles: 160, grass: 0, arrows: 0, rocks: 8, branches: 0 },
    dust: 0,
    note: 'Kailasa, Shiva’s mountain, where he lives with Parvati; Ravana shakes it in Valmiki, Uttara Kanda 16. Its look is the mountain in Tibet where tradition places it, with the lake of Manasarovara below. The snows and the hour are ours.',
  },
  {
    id: 'mithila-court',
    name: 'Janaka’s court, Mithila',
    description:
      'King Janaka’s assembly hall at Mithila, where Shiva’s bow was brought before Rama: colonnades of red sandstone two pillars deep round a paved court, garlands of marigold swagged between the pillars, the palaces of Mithila beyond the roofs.',
    hour: 'morning',
    sunFrom: 60,
    ground: 'sandstone',
    haze: 0.2,
    seed: 83,
    stage: 8,
    relief: 0,
    hall: { width: 9, back: 8, front: 9, spacing: 2.6, height: 4.4, depth: 4.6, plinth: 0.5, stone: '#b56c4d', trim: '#7c4029', gilt: false, wall: '#c98b63', garlands: ['#f0931c', '#c5262e', '#f6cf45'] },
    panels: [
      {
        kind: 'city',
        radius: 34,
        height: 12,
        colour: '#8c6a52',
        green: '#6a7040',
        distance: 0.2,
        rough: 0.1,
        city: { from: -0.05, to: 1.05, smoke: 0, gold: '#d9a443', stone: '#cf8d6c', plain: true, scale: 3.4, walls: false, storey: 2.6 },
      },
      { kind: 'hills', radius: 80, height: 6, colour: '#7b8597', green: '#6f7d6a', distance: 0.6, rough: 0.3 },
    ],
    scatter: { pebbles: 0, grass: 0, arrows: 0, rocks: 0, branches: 0 },
    dust: 0,
    note: 'Janaka’s assembly, where the bow was brought in on its cart before Rama and Lakshmana, Vishvamitra and the king (Valmiki, Bala Kanda 66–67). Valmiki does not describe the hall: its colonnades of red stone, the garlands and the palaces beyond are ours.',
  },
  {
    id: 'ayodhya-court',
    name: 'Ayodhya, the royal court',
    description:
      'The royal durbar hall of Ayodhya, where Rama was crowned: indoors, rows of white marble pillars banded and bracketed in gold either side of the nave, a coffered ceiling with gold lotuses, brass lamps hung alight, garlands of jasmine and marigold, a red hanging with the sun of Rama’s line behind the throne’s place, the white and gold city seen through its windows and great doorway.',
    hour: 'morning',
    sunFrom: 300,
    ground: 'marble',
    haze: 0.15,
    seed: 97,
    stage: 8,
    relief: 0,
    interior: { width: 10.5, back: 11, front: 11, rows: [4.6, 8], spacing: 3, height: 5.4, stone: '#ece6db', trim: '#d4a64a', gilt: true, wall: '#e9dcc2', hanging: '#8e1f24', garlands: ['#f6f3e6', '#f0931c', '#f6f3e6'], lamps: true },
    panels: [
      {
        kind: 'city',
        radius: 34,
        height: 13,
        colour: '#8a7c66',
        green: '#66703e',
        distance: 0.2,
        rough: 0.1,
        city: { from: -0.05, to: 1.05, smoke: 0, gold: '#dcae4c', plain: true, scale: 3.6, walls: false, storey: 2.8 },
      },
      { kind: 'hills', radius: 80, height: 5, colour: '#7f8a9c', green: '#72816c', distance: 0.6, rough: 0.25 },
    ],
    scatter: { pebbles: 0, grass: 0, arrows: 0, rocks: 0, branches: 0 },
    dust: 0,
    note: 'Rama’s coronation in Ayodhya, Vasishtha and the brahmins anointing him and Sita seated with him (Valmiki, Yuddha Kanda 128). The white and gold of the city is Valmiki’s own picture of Ayodhya (Bala Kanda 5), and its kings are of the line of the sun; the hall’s form is ours.',
  },
  {
    id: 'kurukshetra',
    name: 'Kurukshetra, the armies drawn up',
    description:
      'The plain of Kurukshetra on the morning of the battle, the two armies drawn up facing each other across it: ranks of foot soldiers with spears, chariots under tall banners, elephants with howdahs and parasols, dust rising; open ground between them where a chariot can stand.',
    hour: 'morning',
    sunFrom: 90,
    ground: 'earth',
    haze: 0.35,
    seed: 18,
    stage: 9,
    relief: 0.6,
    panels: [
      // The Kaurava host behind, the Pandava host in front; the plain open between them to either side.
      { kind: 'army', radius: 40, height: 7, arc: { at: 180, width: 160 }, colour: '#4b3e33', distance: 0.25, army: { ranks: 6, elephants: 0.12, chariots: 0.18, banners: ['#c8342a', '#e8b92f', '#f2efe6', '#d86a1f', '#3a5a8c'], dust: 0.6 } },
      { kind: 'army', radius: 40, height: 7, arc: { at: 0, width: 150 }, colour: '#483e33', distance: 0.25, army: { ranks: 5, elephants: 0.1, chariots: 0.2, banners: ['#f2efe6', '#d86a1f', '#2f6b3a', '#e8b92f'], dust: 0.55 } },
      { kind: 'hills', radius: 95, height: 4, colour: '#8c8880', green: '#86826f', distance: 0.7, rough: 0.25 },
    ],
    scatter: { pebbles: 150, grass: 40, arrows: 0, rocks: 4, branches: 0 },
    dust: 0.35,
    note: 'Arjuna asks Krishna to stand the chariot between the two armies, and sees his kin on both sides (Bhagavad Gita 1.20–1.27, in the Mahabharata’s Bhishma Parva). The armies are painted in profile as a scroll paints them; their numbers and order are ours.',
  },
  {
    id: 'kurukshetra-tenth-day',
    name: 'Kurukshetra, after the tenth day',
    description:
      'The field at sunset on the tenth day, when Bhishma fell: the ground strewn with spent arrows, broken and overturned chariots, lone wheels, fallen horses and elephants, banners down, vultures wheeling; the two armies drawn back into the dust.',
    hour: 'dusk',
    sunFrom: 250,
    ground: 'trampled',
    haze: 0.5,
    seed: 10,
    stage: 9,
    relief: 0.6,
    panels: [
      { kind: 'army', radius: 32, height: 5, colour: '#3e3129', distance: 0.18, army: { ranks: 4, elephants: 0, chariots: 0, banners: ['#c8342a', '#e8b92f', '#f2efe6', '#d86a1f'], dust: 0.45, fallen: true } },
      { kind: 'army', radius: 70, height: 7, arc: { at: 180, width: 140 }, colour: '#473a31', distance: 0.5, army: { ranks: 3, elephants: 0.1, chariots: 0.2, banners: ['#c8342a', '#e8b92f', '#f2efe6', '#3a5a8c'], dust: 0.35 } },
      { kind: 'army', radius: 70, height: 7, arc: { at: 0, width: 130 }, colour: '#463b31', distance: 0.5, army: { ranks: 3, elephants: 0.08, chariots: 0.2, banners: ['#f2efe6', '#d86a1f', '#2f6b3a'], dust: 0.35 } },
      { kind: 'hills', radius: 100, height: 4, colour: '#7c6f68', green: '#6f665a', distance: 0.75, rough: 0.25 },
    ],
    scatter: { pebbles: 120, grass: 0, arrows: 420, rocks: 14, branches: 6 },
    dust: 0.5,
    note: 'Bhishma falls at sunset on the tenth day, pierced so thickly with arrows that his body does not touch the ground, and the fighting stops round him (Mahabharata, Bhishma Parva 119–120, Ganguli’s numbering). The field’s wreckage is ours.',
  },
];

export const SET_MAP: ReadonlyMap<string, SetDef> = new Map(SETS.map((s) => [s.id, s]));

/** A set as its definition makes it (its own hour, ground, haze and seed). */
export function defaultSceneSet(def: SetDef): SceneSet {
  return { id: def.id, seed: def.seed, hour: def.hour, sunFrom: def.sunFrom, ground: def.ground, haze: def.haze, detail: 'full', turn: 0 };
}
