import type { CreatureData } from './creatureBuild';
import { horseData } from './horseBuild';
import { lionData } from './lionBuild';
import { bullData } from './bullBuild';
import { elephantData } from './elephantBuild';
import { bovineData } from './bullBuild';
import { BUFFALO_KIT } from './buffalo';

/** How each species' arrays are built (in the worker): its builder, by species id. */
export const CREATURE_BUILDERS: Record<string, (cell?: number) => CreatureData> = {
  horse: horseData,
  lion: lionData,
  bull: bullData,
  elephant: elephantData,
  buffalo: (cell) => bovineData(BUFFALO_KIT, cell),
};
