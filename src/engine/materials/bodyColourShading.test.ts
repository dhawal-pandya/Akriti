import { describe, expect, it } from 'vitest';
import { BoxGeometry, BufferAttribute, Color, Group, Mesh, MeshStandardMaterial, Texture, Vector3, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { bakeScene } from '../../export/modelExport';
import { REGION_ATTRIBUTE } from '../rigging/bodyRegions';
import { Vector4 } from 'three';
import { FUR_SKIN_ATTRIBUTE, NECK_SHARE_ATTRIBUTE } from '../attachments/apeHead';
import { bodyColourUniforms, hasBodyColours, PART_STRENGTH, setBodyColourUniforms, withBodyColours, withFurSkin } from './bodyColourShading';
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

describe('the skin under a vanara’s fur (Phase 13.7)', () => {
  const compileFur = (m: MeshStandardMaterial) => {
    const shader = {
      uniforms: {},
      vertexShader: 'void main() {\n#include <begin_vertex>\n}',
      fragmentShader: 'void main() {\n#include <color_fragment>\n#include <emissivemap_fragment>\n}',
    } as unknown as WebGLProgramParametersWithUniforms;
    m.onBeforeCompile(shader, {} as WebGLRenderer);
    return shader;
  };

  it('takes the fur’s colour where the head form is furred, once, keeping its shading; off until a fur colour is set', () => {
    const m = new MeshStandardMaterial();
    const fur = { value: new Vector4(0, 0, 0, 0) };
    const luma = { value: 0.4 };
    withFurSkin(m, fur, luma);
    withFurSkin(m, fur, luma);
    const shader = compileFur(m);
    // The weight is the head form's own attribute.
    expect(shader.vertexShader).toContain(`attribute float ${FUR_SKIN_ATTRIBUTE};`);
    expect(shader.vertexShader.match(/vAkritiFurSkin = /g)).toHaveLength(1);
    // The diffuse mixed toward the fur (shaded as the skin is), and the furred skin lifted a little, as the strands are.
    expect(shader.fragmentShader.match(/mix\( diffuseColor\.rgb, akritiFur\.rgb/g)).toHaveLength(1);
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance += akritiFur.rgb');
    // Every term is weighted by the fur's w: nothing changes until a colour is set.
    expect(shader.fragmentShader.match(/akritiFur\.w/g)).toHaveLength(2);
    expect(shader.uniforms.akritiFur).toBe(fur);
    expect(m.customProgramCacheKey()).toContain('akriti-fur-skin');
  });

  it('with the body furred below it, a head form’s collar is furred skin to its edge', () => {
    const m = new MeshStandardMaterial();
    const collar = { value: 0 };
    withFurSkin(m, { value: new Vector4(0, 0, 0, 1) }, { value: 0.4 }, collar);
    const shader = compileFur(m);
    expect(shader.vertexShader).toContain(`attribute float ${NECK_SHARE_ATTRIBUTE};`);
    expect(shader.vertexShader).toContain(`vAkritiFurSkin = max( ${FUR_SKIN_ATTRIBUTE}, akritiFurCollar * smoothstep(`);
    expect(shader.uniforms.akritiFurCollar).toBe(collar);
    expect(m.customProgramCacheKey()).toContain('akriti-fur-skin-collar');
    const skin = new SkinMaterials();
    const head = skin.headFor('clay', new MeshStandardMaterial(), undefined);
    const uniforms = compileFur(head).uniforms as Record<string, { value: number }>;
    skin.setHeadFur('#a8743f', true);
    expect(uniforms.akritiFurCollar!.value).toBe(1);
    skin.setHeadFur('#a8743f');
    expect(uniforms.akritiFurCollar!.value).toBe(0);
  });

  it('body fur gives the figure skin of its own, under the fur in the fur’s colour', () => {
    for (const mode of ['clay', 'textured'] as const) {
      const skin = new SkinMaterials();
      const original = new MeshStandardMaterial({ name: 'body-skin' });
      expect(skin.materialFor(mode, original, undefined), mode).toBeNull();
      skin.setBodyFur('#808080');
      const own = skin.materialFor(mode, original, undefined) as MeshStandardMaterial;
      expect(own, mode).not.toBeNull();
      const fur = (compileFur(own).uniforms as Record<string, { value: Vector4 }>).akritiFur!;
      const c = new Color('#808080');
      expect(fur.value.toArray(), mode).toEqual([c.r, c.g, c.b, 1]);
      skin.setBodyFur(null);
      expect(fur.value.w, mode).toBe(0);
    }
  });

  it('a figure’s head skin is set to its fur colour, or none', () => {
    const skin = new SkinMaterials();
    const head = skin.headFor('clay', new MeshStandardMaterial(), undefined);
    const shader = compileFur(head);
    const fur = (shader.uniforms as Record<string, { value: Vector4 }>).akritiFur!;
    expect(fur.value.w).toBe(0);
    skin.setHeadFur('#a8743f');
    const c = new Color('#a8743f');
    expect(fur.value.toArray()).toEqual([c.r, c.g, c.b, 1]);
    skin.setHeadFur(null);
    expect(fur.value.w).toBe(0);
  });
});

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
