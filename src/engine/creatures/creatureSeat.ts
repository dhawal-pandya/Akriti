import type { CreatureData } from './creatureBuild';
import { surfaceOf } from './creatureFit';
import type { CreatureBoneDef, P3 } from './creatureRig';

/**
 * Where a rider sits on each creature (Phase 14, task 9): on the skin of its back
 * over a bone, `along` of the way from that bone's head towards the next bone named
 * (forward, or back with a negative), on the midline. The seat is carried by that bone.
 *
 * - horse: in the middle of the saddle's seat; lion: just behind the withers;
 * - bull and buffalo: behind the hump;
 * - elephant: on the neck, behind the head, where a mahout sits (legs behind the ears).
 */
export const CREATURE_SEATS: Record<string, { bone: string; toward: string; along: number }> = {
  horse: { bone: 'spine2', toward: 'spine3', along: 0.05 },
  lion: { bone: 'spine2', toward: 'spine3', along: 0.35 },
  bull: { bone: 'spine2', toward: 'spine3', along: 0.15 },
  buffalo: { bone: 'spine2', toward: 'spine3', along: 0.3 },
  elephant: { bone: 'spine3', toward: 'neck', along: 0.9 },
};

export interface CreatureSeat {
  /** The bone that carries it. */
  bone: string;
  /** The seat on the skin at rest, in the creature's space (+Y up, +Z forward). */
  point: P3;
}

/** The seat of a species' body at rest: on top of its back, from its skin. */
export function creatureSeat(species: string, data: CreatureData, bones: readonly CreatureBoneDef[]): CreatureSeat | null {
  const def = CREATURE_SEATS[species];
  const a = bones.find((b) => b.id === def?.bone);
  const b = bones.find((x) => x.id === def?.toward);
  if (!def || !a || !b) return null;
  const at: P3 = [0, 0, a.head[2] + (b.head[2] - a.head[2]) * def.along];
  const hit = surfaceOf(data.body).raycast([0, a.head[1] + 3, at[2]], [0, -1, 0], 4);
  return hit ? { bone: def.bone, point: [0, hit.p[1], at[2]] } : null;
}
