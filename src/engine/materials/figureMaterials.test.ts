import { describe, expect, it } from 'vitest';
import { MeshStandardMaterial, Texture, Vector2, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { clayFor, clayMaterial, hasSkinShading, SkinMaterials, texturedMaterial, withSkinShading } from './figureMaterials';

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

describe('clay keeps the detail of the body (Phase 9)', () => {
  const body = () => {
    const m = new MeshStandardMaterial({ name: 'body-skin', normalMap: new Texture() });
    m.normalScale = new Vector2(0.8, 0.8);
    return m;
  };

  it('clay skin carries the normal map of the body and lets light through; one copy per body', () => {
    const original = body();
    const clay = clayFor('skin', original) as MeshStandardMaterial;
    expect(clay.name).toBe('akriti-clay-skin');
    expect(clay.normalMap).toBe(original.normalMap);
    expect(clay.normalScale.x).toBeCloseTo(0.8);
    expect(clay.map).toBeNull();
    expect(clay.color.getHexString()).toBe((clayMaterial('skin') as MeshStandardMaterial).color.getHexString());
    expect(hasSkinShading(clay)).toBe(true);
    expect(clayFor('skin', original)).toBe(clay);
    expect(clayFor('skin', body())).not.toBe(clay);
  });

  it('the eyes keep their painted irises; brows and bodies without detail get plain clay', () => {
    const eyes = new MeshStandardMaterial({ name: 'MI_Eyes' });
    expect(clayFor('eyes', eyes)).toBe(eyes);
    expect(clayFor('brows', new MeshStandardMaterial())).toBe(clayMaterial('brows'));
    expect(clayFor('skin', new MeshStandardMaterial())).toBe(clayMaterial('skin'));
  });

  it('a chosen colour on clay keeps the detail too', () => {
    const original = body();
    const skins = new SkinMaterials();
    skins.setColour('#3e3846');
    const tinted = skins.materialFor('clay', original, undefined) as MeshStandardMaterial;
    expect(tinted.normalMap).toBe(original.normalMap);
    expect(tinted.color.getHexString()).toBe('3e3846');
  });
});
