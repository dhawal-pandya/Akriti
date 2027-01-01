/**
 * The built props' measures (Roadmap 2, Phase 15.7), shared by their builders
 * (engine/attachments/propBuilders.ts) and the catalogue: where a figure
 * stands or sits on each, so the builder and the placement agree. Metres, at
 * size 1; each prop's origin is on the ground under its middle, +Y up, its
 * front towards +Z. Sources: docs/references/props.md.
 */

/** A top a figure stands, sits or lies on: its height and where on the prop (x, z). */
export interface PropSurface {
  height: number;
  at: [number, number];
  /**
   * A figure lies on its back along the prop, its head towards −X (the bed of arrows, whose
   * shafts pierce the body rather than bear it on a solid top): where its feet go (x, z), and how
   * far its root stands above the top when lying (the depth of the back below the feet's line).
   */
  lie?: { feet: [number, number]; depth: number };
}

/**
 * The plinth (*pitha*): a temple image's moulded stone base, the
 * *adhishthana*'s mouldings bottom to top as (inset from the outline, height)
 * pairs: the plain base (*upana*), the band (*jagati*), the rounded torus
 * (*kumuda*), the recessed neck (*kantha*), the top band (*pattika*) and the
 * slab the image stands on.
 */
export const PLINTH = {
  width: 2.2,
  depth: 1.5,
  height: 0.62,
} as const;

/** The lotus pedestal (*padmapitha*): a round moulded base under a double lotus, petals down below and up above, the seed pod on top. */
export const PADMAPITHA = {
  /** The seed pod's top, where the image stands. */
  radius: 0.5,
  height: 0.5,
} as const;

/**
 * The throne (*simhasana*): a gold seat wide enough for two (Rama and Sita at
 * the coronation, Yuddha Kanda 128) on a two-step marble dais, lion heads at
 * the ends of its arms, a high arched back.
 */
export const SIMHASANA = {
  /** The dais: two steps. */
  dais: { width: 2.9, depth: 2.1, step: 0.16 },
  /** The seat's width and depth, its front edge and back (z), the cushion's top. */
  seat: { width: 2.0, depth: 0.92, front: 0.5, top: 0.86 },
  /** The back's top at its middle (the crest's sun disc rises above it). */
  back: 2.2,
} as const;

/**
 * The chariot (*ratha*): two great spoked wheels under a railed box, the
 * driver's seat at its front, a canopy, the standard at the back, and the
 * pole rising to a yoke that rests on the pole horses' yoke saddles (the
 * chariot harness's: its top 1.72 m up, 0.54–0.62 m ahead of the horse's
 * root, measured in engine/creatures/trappings.test.ts).
 */
export const RATHA = {
  wheel: { radius: 0.78, track: 1.0 },
  /** The box: its floor's height, half width, front and back (z). */
  box: { floor: 0.98, hw: 0.75, front: 0.6, back: -0.8 },
  /** The yoke: its height and how far forward. */
  yoke: { y: 1.765, z: 2.58 },
  /** Where four horses stand (their roots), two at the yoke and one outside each. */
  horses: [
    [-0.4, 2.0],
    [0.4, 2.0],
    [-1.15, 2.0],
    [1.15, 2.0],
  ] as [number, number][],
} as const;

/**
 * The bed of arrows (*sharashayya*): Bhishma fell pierced by so many arrows
 * that his body did not touch the ground (Bhishma Parva, 120 in Ganguli's
 * numbering). Arrows stand heads-down in the earth, feathers up, in a bed as
 * long as a body along X (the head towards −X), their shafts passing where the
 * body lies; three more cross at the head for the pillow Arjuna made.
 */
export const SHARASHAYYA = {
  length: 2.1,
  width: 0.6,
  /** Where the body lies: its back this high. */
  height: 0.55,
  /** The pillow's crossing, under the head. */
  pillow: [-0.98, 0.66] as [number, number],
} as const;

/**
 * Shiva's bow (*Pinaka*) and its chest: the bow kept at Mithila, brought
 * before Rama in an iron chest on a cart of eight wheels (Bala Kanda 67).
 * The bow is held as the ordinary bow is (grip at the origin, +Y along it,
 * the string behind, −Z) but near twice its length.
 */
export const PINAKA = {
  /** Half its length, grip to tip. */
  half: 1.15,
  /** The limbs' bend back to the tips, and the string's distance behind the grip. */
  string: -0.144,
  /** The chest: its length, width, height and the cart's deck. */
  chest: { length: 2.9, width: 0.78, height: 0.62, deck: 0.42 },
} as const;

/**
 * Rama's padukas, the wooden sandals Bharata carried back on his head and set
 * on the throne (Ayodhya Kanda 112–115): a pair, side by side, toes towards
 * +Z, the sole's underside at y = 0, the toe knobs up.
 */
export const PADUKA = {
  /** One sandal's length and its width across the ball. */
  length: 0.27,
  width: 0.1,
  /** The sole's thickness, and the gap between the pair. */
  sole: 0.024,
  gap: 0.03,
  /** Carried on the head: the soles' height above the head bone, resting on the hair at its crown. */
  onHead: 0.222,
} as const;

/**
 * Guha's boat, in which Rama, Sita and Lakshmana crossed the Ganga (Ayodhya
 * Kanda 52): a wooden river boat, its keel at y = 0, its prow towards +Z.
 */
export const NAUKA = {
  length: 6.4,
  beam: 1.5,
  /** The gunwale's height above the keel amidships, and the stem heads' at the prow and the stern. */
  depth: 0.62,
  prow: 1.38,
  stern: 1.0,
  /** The floorboards' top, where a figure stands. */
  floor: 0.17,
  /** Afloat, the water this far up its sides from the keel. */
  waterline: 0.26,
  /** The thwarts (benches) along it, and their height. */
  thwarts: [-2.05, -1.05, 1.15, 2.05],
  thwart: 0.44,
} as const;

/**
 * Lamps (Phase 15.7): a clay diya and a tall brass standing lamp
 * (kuthuvilakku), each lit, a flame at each wick and a warm light from them.
 */
export const DIPA = {
  /** The diya's bowl: its radius, the spout's reach beyond it (+Z), its height. */
  radius: 0.046,
  spout: 0.03,
  height: 0.03,
  /** The light from its flame (three.js units, as the studio's lights). */
  light: { intensity: 0.14, distance: 3 },
} as const;

export const VILAKKU = {
  /** Its height to the oil bowl's rim, the bowl's radius, the wicks round it. */
  bowl: 1.02,
  radius: 0.15,
  wicks: 5,
  /** Its foot's radius, and the finial's top. */
  foot: 0.17,
  top: 1.42,
  light: { intensity: 1.6, distance: 7 },
} as const;

/** A light an item gives, at a point of it, warm as a flame (read when it is put in the scene). */
export interface ItemLight {
  at: [number, number, number];
  colour: string;
  intensity: number;
  distance: number;
}

export const PROP_SURFACES: Record<string, PropSurface> = {
  plinth: { height: PLINTH.height, at: [0, 0] },
  padmapitha: { height: PADMAPITHA.height, at: [0, 0] },
  simhasana: { height: SIMHASANA.seat.top, at: [0, SIMHASANA.seat.front - SIMHASANA.seat.depth / 2] },
  // The warrior stands behind the driver's seat.
  ratha: { height: RATHA.box.floor, at: [0, -0.35] },
  sharashayya: { height: SHARASHAYYA.height, at: [0, 0], lie: { feet: [0.86, 0], depth: 0.11 } },
  nauka: { height: NAUKA.floor, at: [0, 0] },
};
