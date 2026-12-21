import { FrontSide, MeshStandardMaterial, type Material } from 'three';

export type MaterialRole = 'skin' | 'eyes' | 'brows';

/**
 * Shared "clay" materials for a neutral, reference-friendly look. Created once
 * and reused by every figure to keep material count and draw-state changes low.
 */
const CLAY: Record<MaterialRole, MeshStandardMaterial> = {
  skin: new MeshStandardMaterial({ name: 'akriti-clay-skin', color: '#c9bcae', roughness: 0.78, metalness: 0, side: FrontSide }),
  eyes: new MeshStandardMaterial({ name: 'akriti-clay-eyes', color: '#2a2623', roughness: 0.4, metalness: 0 }),
  brows: new MeshStandardMaterial({ name: 'akriti-clay-brows', color: '#141210', roughness: 0.9, metalness: 0 }),
};

export function clayMaterial(role: MaterialRole): Material {
  return CLAY[role];
}

const BROW_COLOUR = '#141210';
const texturedBrows = new WeakMap<Material, Material>();

/**
 * The material a mesh shows in textured mode. The bundled bodies ship their
 * eyebrows with a white base colour, meant to be tinted, so the brows get a
 * near-black copy of their own material, keeping its texture and alpha.
 */
export function texturedMaterial(role: MaterialRole | undefined, original: Material): Material {
  if (role !== 'brows' || !(original instanceof MeshStandardMaterial)) return original;
  let m = texturedBrows.get(original);
  if (!m) {
    const copy = original.clone();
    copy.color.set(BROW_COLOUR);
    copy.name = `${original.name}-akriti-dark`;
    texturedBrows.set(original, copy);
    m = copy;
  }
  return m;
}
