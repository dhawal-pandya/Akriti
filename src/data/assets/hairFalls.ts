import { DEFAULT_BODY_MODEL_ID } from '../models/bodyModels';
import { HAIR_FALLS } from './hairFalls.data';
import { baseBodyId, measuredFits } from './measuredFits';

/**
 * Long hair falling down the back (Phase 5), draped per body in the pose lab
 * (`src/engine/fitting/hairDrape.ts`): strands hang from the back of the scalp over the
 * neck, shoulders and upper back without cutting into them. Stored in the
 * head joint's frame (+X the figure's left, +Y up, +Z front, metres) as one
 * flat [x, y, z, …] list per strand, ordered round the head from the left ear.
 * The fall is draped in the rest pose: it follows the head, not the spine.
 */
export const HAIR_FALL_EXTRA = 4;

export function hairFall(bodyModelId: string | undefined): [number, number, number][][] {
  const strands = measuredFits(bodyModelId)?.hairFall ?? HAIR_FALLS[bodyModelId ?? ''] ?? HAIR_FALLS[baseBodyId(bodyModelId)] ?? HAIR_FALLS[DEFAULT_BODY_MODEL_ID]!;
  return strands.map((flat) => {
    const out: [number, number, number][] = [];
    for (let i = 0; i + 2 < flat.length; i += 3) out.push([flat[i]!, flat[i + 1]!, flat[i + 2]!]);
    return out;
  });
}
