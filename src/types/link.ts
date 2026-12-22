import type { Vec3 } from './pose';

/**
 * Contacts between figures (Phase 6.5): one figure reaches another. A blessing
 * hand rests on a bowed head, an arm goes round a back, a blade meets a
 * shield. Like a pose's own contacts they are data, measured on the real
 * meshes and re-established when a body, a placement or a held item changes
 * (`engine/posing/figureLinks.ts`).
 *
 * The reaching figure moves one limb (an arm for a palm or a held item, a leg
 * for a sole); the other figure stays as it is.
 */
type Side = 'L' | 'R';

/** What reaches: a part of the reaching figure (base arms and legs). */
export type LinkReach =
  /** The centre of a palm (it turns to face the goal). */
  | { kind: 'palm'; side: Side }
  /** A named point of the item held in that hand (`points` in the asset catalogue). */
  | { kind: 'item'; side: Side; point: string }
  /** The sole of a foot. */
  | { kind: 'sole'; side: Side };

/** Where it goes: a place on the other figure. */
export type LinkGoal =
  /**
   * The skin over a joint, in a direction from it given in the figure's rest
   * axes carried by the joint (+X figure's left, +Y up, +Z front): `head` with
   * `[0, 1, 0]` is the crown of the head; `spine2` with `[0, 0, -1]` the back.
   */
  | { kind: 'skin'; joint: string; dir: Vec3 }
  /** The centre of a palm (hands held together). */
  | { kind: 'palm'; side: Side }
  /** A named point of the item held in that hand (a shield's face). */
  | { kind: 'item'; side: Side; point: string };

export interface FigureLink {
  id: string;
  /** The figure that reaches (its limb moves). */
  from: string;
  reach: LinkReach;
  /** The figure reached (unchanged). */
  to: string;
  goal: LinkGoal;
  /** Distance to keep between them (m): e.g. hair between a blessing palm and the head. Default 0. */
  gap?: number;
}
