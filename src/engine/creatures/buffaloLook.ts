import type { Coat, SpeciesLook } from './coat';
import { BULL_LOOK } from './bullLook';

/**
 * The buffalo's coats (Phase 14.5): the black of a river buffalo (Mahisha's,
 * the default), and the slate grey of a swamp buffalo with its pale
 * stockings. The skin shows through sparse hair, so it takes the hide's
 * creases, not a coat's streaks; the horns are dark.
 */

export const BUFFALO_COATS: Record<string, Coat> = {
  black: { body: '#2a2726', forehand: '#33302e', hoof: '#141212', muzzle: '#2c2927', eye: '#161414', tip: '#121010', mane: '#121010', horn: '#2c2723' },
  slate: { body: '#4b4a49', forehand: '#8c8780', hoof: '#1f1d1c', muzzle: '#383635', eye: '#262423', tip: '#1c1a19', mane: '#1c1a19', horn: '#3a352f' },
};

export const BUFFALO_LOOK: SpeciesLook = {
  ...BULL_LOOK,
  coats: BUFFALO_COATS,
  default: 'black',
  names: { black: 'Black (Mahisha)', slate: 'Slate grey' },
  part: (kind, c) =>
    kind === 'ear' ? { color: c.body, roughness: 0.7, coated: true } : { color: c.horn ?? '#2c2723', roughness: 0.5, clearcoat: 0.25 },
  texture: { kind: 'hide', bump: 0.0003, legTop: 0.85 },
};
