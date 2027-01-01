import type { SpeciesLook } from './coat';
import { HORSE_LOOK } from './horseLook';
import { LION_LOOK } from './lionLook';
import { BULL_LOOK } from './bullLook';
import { ELEPHANT_LOOK } from './elephantLook';
import { BUFFALO_LOOK } from './buffaloLook';
import { COBRA_LOOK, KALIYA_LOOK } from './serpentLook';

/** Each species' look (Phase 14), by species id. */
export const CREATURE_LOOKS: Record<string, SpeciesLook> = {
  horse: HORSE_LOOK,
  lion: LION_LOOK,
  bull: BULL_LOOK,
  elephant: ELEPHANT_LOOK,
  buffalo: BUFFALO_LOOK,
  cobra: COBRA_LOOK,
  kaliya: KALIYA_LOOK,
};

/** The coats of each species, the one a new figure has, and their names. */
export const CREATURE_COATS: Record<string, Pick<SpeciesLook, 'coats' | 'default' | 'names'>> = CREATURE_LOOKS;
