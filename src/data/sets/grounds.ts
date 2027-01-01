import type { GroundKind } from '../../types/set';

/**
 * How each ground looks (Phase 15): painted in the ground's shader from these
 * colours. `a` and `b` are its broad patches, `c` a third (darker or wetter)
 * colour in smaller ones, `mark` its scuffs, cracks, footprints or blades.
 */
export interface GroundLook {
  label: string;
  a: string;
  b: string;
  c: string;
  mark: string;
  /** Which marks it shows. */
  cracks?: boolean;
  scuffs?: boolean;
  ripples?: boolean;
  blades?: boolean;
  /** Fallen leaves. */
  litter?: boolean;
  /** Paving: slabs in courses, each its own shade, the joints between them. */
  slabs?: boolean;
  /** The scatter's stone colour. */
  stone: string;
}

export const GROUND_LOOKS: Record<GroundKind, GroundLook> = {
  earth: { label: 'Earth', a: '#8d6b47', b: '#a3805a', c: '#6f5236', mark: '#4f3a27', cracks: true, stone: '#7c7266' },
  trampled: { label: 'Trampled earth', a: '#8a6c4d', b: '#a18161', c: '#6b5039', mark: '#54402d', scuffs: true, stone: '#7a7064' },
  grass: { label: 'Grass', a: '#66753a', b: '#858a48', c: '#4b5b2b', mark: '#8a7a4c', blades: true, stone: '#77746a' },
  sand: { label: 'Sand', a: '#cfb58a', b: '#dfc79d', c: '#b89e76', mark: '#a48a64', ripples: true, stone: '#9a8c78' },
  stone: { label: 'Stone', a: '#8b867c', b: '#a19b90', c: '#6d6961', mark: '#48453f', cracks: true, stone: '#8a857c' },
  shore: { label: 'Shore', a: '#c2aa80', b: '#d6c29a', c: '#8e7c5e', mark: '#6f624b', ripples: true, stone: '#8c8273' },
  forest: { label: 'Forest floor', a: '#5d4a31', b: '#76623d', c: '#3f3323', mark: '#a07d46', litter: true, stone: '#857463' },
  snow: { label: 'Snow', a: '#e3e9f0', b: '#f4f7fa', c: '#c6d1dd', mark: '#a9b7c6', ripples: true, stone: '#5f5b5e' },
  sandstone: { label: 'Sandstone paving', a: '#a45d43', b: '#b8735a', c: '#8e4d36', mark: '#5e3426', slabs: true, stone: '#9a5a44' },
  marble: { label: 'Marble paving', a: '#e6e1d7', b: '#f3efe8', c: '#cfc8bb', mark: '#9d958a', slabs: true, stone: '#d8d2c6' },
};
