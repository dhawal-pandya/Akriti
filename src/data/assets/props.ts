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

export const PROP_SURFACES: Record<string, PropSurface> = {
  plinth: { height: PLINTH.height, at: [0, 0] },
  padmapitha: { height: PADMAPITHA.height, at: [0, 0] },
  simhasana: { height: SIMHASANA.seat.top, at: [0, SIMHASANA.seat.front - SIMHASANA.seat.depth / 2] },
};
