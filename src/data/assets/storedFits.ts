import { GARLAND_FITS } from './garlandFits.data';
import { SKULL_FITS } from './skullFits.data';
import { RING_FITS } from './ringFits.data';

/** Whether a body key has stored (generated) fits: the stock bodies do; reshaped bodies are measured in the browser. */
export function hasStoredFits(bodyKey: string): boolean {
  return !!SKULL_FITS[bodyKey] && !!GARLAND_FITS[bodyKey] && !!RING_FITS[bodyKey];
}
