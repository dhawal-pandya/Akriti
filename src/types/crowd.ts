/**
 * A crowd (Roadmap 2, Phase 15.9): a host drawn as light copies of figures in
 * the composition. Each figure named in `of` is baked once into a light,
 * static copy (its pose, cloth and items as drawn), and the copy is drawn many
 * times over at seeded spots in an area of the ground, each a little turned,
 * sized and shaded, some mirrored. Plain data, saved with the scene; the
 * copies are made from it, never stored.
 */
export interface CrowdGroup {
  id: string;
  /** Shown in the Crowd panel: *The vanara host*. */
  name: string;
  /** The figures copied (ids in this composition). */
  of: string[];
  /** The area's middle on the ground (x, z), metres. */
  at: [number, number];
  /** Across the way they face, metres. */
  width: number;
  /** Front to back, metres. */
  depth: number;
  /** The way they face, degrees about the vertical: 0 towards +Z (the camera's usual side), 90 towards +X. */
  facing: number;
  /** How far a copy may turn from `facing`, degrees either side. */
  spread: number;
  count: number;
  /** Every place, turn, size, shade and choice of copy comes from this; *Vary* picks another. */
  seed: number;
  /** Half the copies mirrored left for right (a right-handed blow becomes a left-handed one). */
  mirror: boolean;
}
