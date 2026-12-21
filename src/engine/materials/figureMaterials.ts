import { FrontSide, MeshStandardMaterial, type Material } from 'three';

export type MaterialRole = 'skin' | 'eyes' | 'brows';

/**
 * Shared "clay" materials for a neutral, reference-friendly look. Created once
 * and reused by every figure to keep material count and draw-state changes low.
 */
const CLAY: Record<MaterialRole, MeshStandardMaterial> = {
  skin: new MeshStandardMaterial({ name: 'akriti-clay-skin', color: '#c9bcae', roughness: 0.78, metalness: 0, side: FrontSide }),
  eyes: new MeshStandardMaterial({ name: 'akriti-clay-eyes', color: '#2a2623', roughness: 0.4, metalness: 0 }),
  brows: new MeshStandardMaterial({ name: 'akriti-clay-brows', color: '#4a4039', roughness: 0.9, metalness: 0 }),
};

export function clayMaterial(role: MaterialRole): Material {
  return CLAY[role];
}
