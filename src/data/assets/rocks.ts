import type { Vec3 } from '../../types/pose';

/**
 * The stones the vanaras fight with (Phase 15.3; Valmiki, Yuddha Kanda 52–58): their sizes and
 * the faces hands rest on, shared by the rock builder (`battleBuilders.ts`) and the catalogue.
 * An item's frame is a held item's: its origin where the holding hand takes it (a stone's centre
 * in the fist, or the point under the palm on a rock's face), +Y out of the palm into the rock.
 * A face is flat, the rock built round it, so an open hand rests on it exactly.
 */

export interface RockFace {
  /** The point under the palm's centre (item frame, metres). */
  at: Vec3;
  /** The face's outward normal (the way the palm on it faces is the opposite). */
  normal: Vec3;
}

export type RockKind = 'granite' | 'laterite' | 'earth' | 'tor';

export interface RockShape {
  /** The rock's middle (item frame). */
  centre: Vec3;
  /** Its size across X, Y and Z before its faces are chipped (m). */
  size: Vec3;
  /** 2 rounds it; higher squares it off (a slab). */
  squareness: number;
  /** How much narrower it grows towards its top (a peak), 0–1: from its base, where it has one. */
  taper: number;
  /** How lumpy (a fraction of its size) and how many faces are chipped off it. */
  lumps: number;
  chips: number;
  seed: number;
  kind: RockKind;
  /** Subdivision: more for bigger rocks. */
  detail: number;
  /** Faces hands rest on: `hold` under the holding hand (at the origin), `brace` under the other. */
  faces: Partial<Record<'hold' | 'brace', RockFace>>;
  /** A flat base, cut level at this height (a peak torn from its mountain): in the rock's own frame, before it is turned. */
  base?: number;
  /**
   * The rock turned about the item's Z (degrees): its size, taper and base are its own, then it is
   * turned, so a slab held on palms turned in lies level while each palm's face tilts with the palm.
   */
  turn?: number;
  /** Kept within this radius of the centre (a stone in the fist, the fingers round it), except towards +Y beyond `free`. */
  within?: { radius: number; free: number };
}

const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v);
  return v.map((x) => x / l) as Vec3;
};

/** A hand stone, 11 cm across in the fist (the Clasp's ball), lumpier on its free side. */
export const STONE: RockShape = {
  centre: [0, 0, 0],
  size: [0.106, 0.124, 0.1],
  squareness: 2,
  taper: 0,
  lumps: 0.16,
  chips: 5,
  seed: 3,
  kind: 'granite',
  detail: 10,
  faces: {},
  within: { radius: 0.055, free: 0.018 },
};

/**
 * A boulder 60 cm across, lifted overhead in both hands: the palms under its lower sides, turned in
 * and up (37° from level), as a man lifts a round stone. The holding hand's face is at the origin;
 * the other hand's is its mirror across the boulder (seen from the front).
 */
const BOULDER_R = 0.29;
const BRACE_DIR = unit([0.96, -0.28, 0]);
export const BOULDER: RockShape = {
  centre: [0, BOULDER_R, 0],
  size: [0.64, 0.56, 0.58],
  squareness: 2.2,
  taper: 0.08,
  lumps: 0.14,
  chips: 5,
  seed: 11,
  kind: 'granite',
  detail: 22,
  faces: {
    hold: { at: [0, 0, 0], normal: [0, -1, 0] },
    brace: { at: [BRACE_DIR[0] * BOULDER_R, BOULDER_R + BRACE_DIR[1] * BOULDER_R, 0], normal: BRACE_DIR },
  },
};

/**
 * A slab of rock, 92 cm long, raised overhead on both palms under its lower edges, 60 cm apart: the
 * palms turned in 30° (a wrist does not bend back far enough to turn a palm straight up over the
 * head), so the slab lies level on two bevelled edges.
 */
export const SLAB: RockShape = {
  centre: [0.2298, 0.202, 0],
  size: [0.92, 0.17, 0.52],
  squareness: 5,
  taper: 0,
  lumps: 0.06,
  chips: 10,
  seed: 23,
  kind: 'granite',
  detail: 26,
  turn: 30,
  faces: {
    hold: { at: [0, 0, 0], normal: [0, -1, 0] },
    brace: { at: [0.5196, 0.3, 0], normal: [0.866, -0.5, 0] },
  },
};

/**
 * A mountain's peak torn off (Hanuman's on Dhumraksha): a crag on a broken, level base, broadest
 * there, 1.4 m high; raised overhead on both palms under the base's edges, 50 cm apart, turned in
 * 25°. Bushes cling to its ledges.
 */
export const PEAK: RockShape = {
  centre: [0.1716, 0.2235, 0],
  size: [1.3, 2.6, 0.95],
  squareness: 2,
  taper: 0.86,
  lumps: 0.18,
  chips: 14,
  seed: 31,
  kind: 'granite',
  detail: 34,
  turn: 25,
  base: 0.0565,
  faces: {
    hold: { at: [0, 0, 0], normal: [0, -1, 0] },
    brace: { at: [0.4532, 0.2113, 0], normal: [0.766, -0.6428, 0] },
  },
};

/**
 * A rock lying on a set's ground (Phase 15.3, the field's scatter): a metre across at scale 1, its
 * base level at the origin; drawn many times over at a quarter to half of that, so coarsely built.
 */
export const FIELD_ROCK: RockShape = {
  centre: [0, 0.3, 0],
  size: [1, 0.78, 0.86],
  squareness: 2.1,
  taper: 0.18,
  lumps: 0.16,
  chips: 4,
  seed: 23,
  kind: 'granite',
  detail: 9,
  base: 0,
  faces: {},
};

export const ROCK_SHAPES = { stone: STONE, boulder: BOULDER, slab: SLAB, peak: PEAK };
