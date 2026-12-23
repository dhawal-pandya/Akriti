import { describe, expect, it } from 'vitest';
import { MeshStandardMaterial, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { clayMaterial, hasSkinShading, SkinMaterials, texturedMaterial, withSkinShading } from './figureMaterials';

const compile = (m: MeshStandardMaterial) => {
  const shader = { uniforms: {}, fragmentShader: 'void x() {}\n#include <lights_physical_pars_fragment>\nvoid main() {}', vertexShader: '' } as unknown as WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, {} as WebGLRenderer);
  return shader;
};

describe('skin lets light through (Phase 9)', () => {
  it('wraps the direct light on skin, in clay and textured modes, once', () => {
    const clay = clayMaterial('skin') as MeshStandardMaterial;
    expect(hasSkinShading(clay)).toBe(true);
    const shader = compile(clay);
    expect(shader.fragmentShader).toContain('akritiWrap');
    expect(shader.fragmentShader).not.toContain('#include <lights_physical_pars_fragment>');
    expect((shader.uniforms as Record<string, { value: { x: number; y: number; z: number } }>).akritiScatter!.value.x).toBeGreaterThan(
      (shader.uniforms as Record<string, { value: { x: number; y: number; z: number } }>).akritiScatter!.value.z,
    ); // red wraps furthest

    const original = new MeshStandardMaterial({ name: 'body-skin' });
    expect(texturedMaterial('skin', original)).toBe(original);
    expect(hasSkinShading(original)).toBe(true);
    const key = original.customProgramCacheKey();
    withSkinShading(original); // once only
    expect(original.customProgramCacheKey()).toBe(key);
    expect(compile(original).fragmentShader.match(/akritiWrap =/g)).toHaveLength(1);
  });

  it('leaves eyes and brows alone, and keeps a chosen colour on top', () => {
    expect(hasSkinShading(clayMaterial('eyes'))).toBe(false);
    expect(hasSkinShading(texturedMaterial('brows', new MeshStandardMaterial()))).toBe(false);
    const skins = new SkinMaterials();
    skins.setColour('#5a5868');
    const tinted = skins.materialFor('clay', clayMaterial('skin'), undefined) as MeshStandardMaterial;
    expect(hasSkinShading(tinted)).toBe(true);
    expect(tinted.color.getHexString()).toBe('5a5868');
    expect(tinted.customProgramCacheKey()).toContain('akriti-skin-scatter');
  });
});
