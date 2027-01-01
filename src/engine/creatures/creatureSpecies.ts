import type { CreatureData } from './creatureBuild';
import { horseData } from './horseBuild';
import { lionData } from './lionBuild';
import { bullData } from './bullBuild';
import { elephantData } from './elephantBuild';
import { bovineData } from './bullBuild';
import { BUFFALO_KIT } from './buffalo';
import { serpentData } from './serpentBuild';
import { SERPENTS } from './serpentRig';

/** How each species' arrays are built (in the worker): its builder, by species id. */
export const CREATURE_BUILDERS: Record<string, (cell?: number) => CreatureData> = {
  horse: horseData,
  lion: lionData,
  bull: bullData,
  elephant: elephantData,
  buffalo: (cell) => bovineData(BUFFALO_KIT, cell),
  // The serpents (Phase 16), each from its definition.
  ...Object.fromEntries(SERPENTS.map((def) => [def.id, (cell?: number) => serpentData(def, cell)])),
};
