import { DEFAULT_BODY_MODEL_ID } from '../models/bodyModels';
import { GARLAND_FITS } from './garlandFits.data';
import { baseBodyId, measuredFits } from './measuredFits';

/**
 * Garlands and necklaces fitted to each body (Phase 5). Each path was made by
 * draping a chain of the given bead radius on the body's rest mesh in the pose
 * lab (`src/engine/fitting/garlandDrape.ts`; the browser runs the same code for
 * bodies without stored paths): it hangs under gravity from the base of
 * the neck, over the trapezius, and down the chest to `bottomY`, never cutting
 * into the skin. Paths are stored as data (`garlandFits.data.ts`) in the chest
 * joint's (`spine3`) frame: +X the figure's left, +Y up, +Z front, metres.
 */

export const GARLAND_KINDS = ['necklace', 'rudraksha', 'flowers', 'mundmala', 'serpent'] as const;
export type GarlandKind = (typeof GARLAND_KINDS)[number];

/**
 * Per garland: lowest point at the front (spine3 frame), the clearance the
 * chain was draped with, and the radius of what is rendered along it (cord,
 * beads, flowers, the serpent's body).
 */
export const GARLAND_SPEC: Record<GarlandKind, { bottomY: number; radius: number; rendered: number }> = {
  necklace: { bottomY: 0.05, radius: 0.0055, rendered: 0.003 },
  rudraksha: { bottomY: -0.09, radius: 0.0105, rendered: 0.0075 },
  flowers: { bottomY: -0.29, radius: 0.016, rendered: 0.015 },
  mundmala: { bottomY: -0.55, radius: 0.03, rendered: 0.026 },
  serpent: { bottomY: -0.04, radius: 0.013, rendered: 0.011 },
};

/**
 * The closed path of a garland on a body, starting at the back of the neck
 * and running round the figure's left side to the front and back. Unknown
 * bodies use the default body's path.
 */
export function garlandPath(bodyModelId: string | undefined, kind: GarlandKind): [number, number, number][] {
  const flat =
    measuredFits(bodyModelId)?.garlands[kind] ?? GARLAND_FITS[bodyModelId ?? '']?.[kind] ?? GARLAND_FITS[baseBodyId(bodyModelId)]?.[kind] ?? GARLAND_FITS[DEFAULT_BODY_MODEL_ID]![kind]!;
  const out: [number, number, number][] = [];
  for (let i = 0; i + 2 < flat.length; i += 3) out.push([flat[i]!, flat[i + 1]!, flat[i + 2]!]);
  return out;
}
