/**
 * A set (Roadmap 2, Phase 15): everything behind and under the figures — the
 * ground, the painted backdrop, the sky by the hour and the air. Plain data,
 * saved with the scene; drawn in code, the same on every load for its seed.
 * No set (null) is the studio's plain grey, the default.
 */

export const SET_HOURS = ['dawn', 'morning', 'noon', 'afternoon', 'dusk', 'night'] as const;
export type SetHour = (typeof SET_HOURS)[number];

export const GROUND_KINDS = ['earth', 'trampled', 'grass', 'sand', 'stone', 'shore', 'forest', 'snow', 'sandstone', 'marble'] as const;
export type GroundKind = (typeof GROUND_KINDS)[number];

export const SET_DETAILS = ['full', 'light'] as const;
export type SetDetail = (typeof SET_DETAILS)[number];

export interface SceneSet {
  /** The set's definition (data/sets/sets.ts). */
  id: string;
  /** Every random choice in it (ridges, stones, scatter) comes from this: *Vary* picks another. */
  seed: number;
  hour: SetHour;
  /** Where the sun (or the moon) stands round the scene, degrees about the vertical: 0 = in front (+Z), 90 = on the right (+X). */
  sunFrom: number;
  ground: GroundKind;
  /** Distance haze, 0 clear … 1 thick. */
  haze: number;
  /** Full, or light (phones and Light drawing: sky, ground and two panels, nothing scattered). */
  detail: SetDetail;
  /**
   * How far the backdrop is turned round the scene (degrees, as `sunFrom`): a piece turns it to
   * stand its figures before what matters behind them (Ravana before Lanka). The sun stays put.
   */
  turn: number;
}
