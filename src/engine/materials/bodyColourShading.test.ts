import { describe, expect, it } from 'vitest';
import { BoxGeometry, BufferAttribute, Color, Group, Mesh, MeshStandardMaterial, Texture, Vector3, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { bakeScene } from '../../export/modelExport';
import { REGION_ATTRIBUTE } from '../rigging/bodyRegions';
import { bodyColourUniforms, hasBodyColours, PART_STRENGTH, setBodyColourUniforms, withBodyColours } from './bodyColourShading';
import { SkinMaterials } from './figureMaterials';

const compile = (m: MeshStandardMaterial) => {
  const shader = {
    uniforms: {},
    vertexShader: 'void main() {\n#include <begin_vertex>\n}',
    fragmentShader: 'void x() {}\n#include <lights_physical_pars_fragment>\n#include <map_fragment>\n#include <color_fragment>\nvoid main() {}',
  } as unknown as WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, {} as WebGLRenderer);
  return shader;
};
const colours = (patch: Record<string, string | null>) => ({ eyes: null, face: null, lips: null, lids: null, hands: null, feet: null, ...patch });

describe('face and body colours on the skin (Phase 9.5)', () => {
  it('sets the colour (linear) and strength of each part; a part as modelled has none', () => {
    const u = bodyColourUniforms();
    setBodyColourUniforms(u, colours({ lips: '#c4707c', feet: '#b3242c' }));
    const lips = new Color('#c4707c');
    expect(u.akritiTint.value[0]!.toArray().slice(0, 3)).toEqual([lips.r, lips.g, lips.b]);
    expect(u.akritiTint.value.map((t) => t.w)).toEqual([PART_STRENGTH[0], 0, 0, PART_STRENGTH[3], 0]);
    setBodyColourUniforms(u, null);
    expect(u.akritiTint.value.every((t) => t.w === 0)).toBe(true);
  });

  it('adds the part weights and the mix to the shader once, keeping the skin shading', () => {
    const m = new MeshStandardMaterial();
    const u = bodyColourUniforms();
    withBodyColours(m, u, { value: 0.4 });
    withBodyColours(m, u, { value: 0.4 });
    const shader = compile(m);
    expect(shader.vertexShader).toContain(`attribute vec4 ${REGION_ATTRIBUTE};`);
    expect(shader.vertexShader.match(/vAkritiRegion = /g)).toHaveLength(1);
    expect(shader.fragmentShader.match(/akritiTint\[ i \]/g)?.length).toBeGreaterThan(0);
    expect(shader.uniforms.akritiTint).toBe(u.akritiTint);
    expect(m.customProgramCacheKey()).toContain('akriti-body-colours');
    expect(hasBodyColours(m)).toBe(true);
  });

  it('a figure gets its own skin when only part colours are chosen; none when nothing is', () => {
    const body = new MeshStandardMaterial({ name: 'body-skin', normalMap: new Texture() });
    const skins = new SkinMaterials();
    expect(skins.materialFor('clay', body, undefined)).toBeNull();
    skins.setBodyColours(colours({ lips: '#c4707c' }));
    const clay = skins.materialFor('clay', body, undefined) as MeshStandardMaterial;
    expect(clay).not.toBeNull();
    expect(hasBodyColours(clay)).toBe(true);
    expect(clay.normalMap).toBe(body.normalMap);
    const textured = skins.materialFor('textured', body, undefined) as MeshStandardMaterial;
    expect(textured.name).toBe('body-skin-akriti-parts');
    expect(hasBodyColours(textured)).toBe(true);
    // With a skin colour as well: the tinted skin, still with the parts.
    skins.setColour('#3e3846');
    const tinted = skins.materialFor('textured', body, undefined) as MeshStandardMaterial;
    expect(tinted.color.getHexString()).toBe('3e3846');
    expect(hasBodyColours(tinted)).toBe(true);
  });

  it('the eyes get their own material only when the irises have a colour', () => {
    const eyes = new MeshStandardMaterial({ name: 'MI_Eyes', map: new Texture() });
    const skins = new SkinMaterials();
    expect(skins.eyesFor(eyes)).toBeNull();
    skins.setBodyColours(colours({ eyes: '#3f6a9c' }));
    const iris = skins.eyesFor(eyes) as MeshStandardMaterial;
    expect(iris.name).toBe('MI_Eyes-akriti-iris');
    expect(compile(iris).fragmentShader).toContain('akritiIris');
    expect(skins.eyesFor(eyes)).toBe(iris);
    // Eye colour alone does not change the skin.
    expect(skins.materialFor('clay', new MeshStandardMaterial(), undefined)).toBeNull();
  });

  it('a model export writes the part colours into the vertex colours of plain-colour skin', () => {
    const skins = new SkinMaterials();
    skins.setColour('#3e3846');
    skins.setBodyColours(colours({ lips: '#c4707c' }));
    const geo = new BoxGeometry(1, 1, 1);
    const n = geo.getAttribute('position').count;
    const region = new Float32Array(n * 4);
    for (let v = 0; v < n; v++) region.set([v === 0 ? 1 : 0, 0, 0, 1], v * 4); // vertex 0 on the lips, no soles
    geo.setAttribute(REGION_ATTRIBUTE, new BufferAttribute(region, 4));
    const mesh = new Mesh(geo, skins.materialFor('clay', new MeshStandardMaterial(), undefined)!);
    const scene = new Group().add(mesh);
    const { root } = bakeScene(scene, { viewFrom: new Vector3(0, 0, 3) });
    let out: Mesh | undefined;
    root.traverse((o) => (o instanceof Mesh ? (out = o) : undefined));
    const baked = out!;
    expect(baked.geometry.getAttribute(REGION_ATTRIBUTE)).toBeUndefined();
    const col = baked.geometry.getAttribute('color');
    const skin = new Color('#3e3846');
    const lips = new Color('#c4707c');
    // The lip vertex is mostly the lip colour; the rest is the skin.
    expect(col.getX(0)).toBeCloseTo(skin.r + (lips.r - skin.r) * PART_STRENGTH[0], 4);
    expect(col.getX(5)).toBeCloseTo(skin.r, 4);
    const material = baked.material as MeshStandardMaterial;
    expect(material.vertexColors).toBe(true);
    expect(material.color.getHexString()).toBe('ffffff');
  });
});
