import { Color, MeshStandardMaterial, ShaderChunk, Vector4, type Material } from 'three';
import type { BodyColours } from '../../types/figure';
import { FACE_REGION_ATTRIBUTE, REGION_ATTRIBUTE } from '../rigging/bodyRegions';
import { DEFINE_ATTRIBUTE } from '../rigging/bodyShape';

/**
 * Face and body colours on a figure's skin (Roadmap 2, Phase 9.5). The skin
 * material mixes towards each part's colour by the part's weight on the
 * vertex (`akritiRegion`, see bodyRegions.ts), keeping the skin's own
 * shading detail: a darker crease of the lip stays darker in pink.
 *
 * The four colours are uniforms shared by one figure's skin materials, so a
 * change needs no recompiling. The irises are recoloured on the eye
 * material (inside the iris disc of the bodies' eye texture).
 */

/** How far each part goes to its colour (lips, lids, palms and fingertips, soles, the bare face). */
export const PART_STRENGTH = [0.85, 0.75, 0.8, 0.85, 0.85] as const;
/** The parts, by tint index. The face (last) is laid first, so the lips and lids lie over it. */
const PARTS = ['lips', 'lids', 'hands', 'feet', 'face'] as const;

export interface BodyColourUniforms {
  akritiTint: { value: Vector4[] };
}

export function bodyColourUniforms(): BodyColourUniforms {
  return { akritiTint: { value: PARTS.map(() => new Vector4(0, 0, 0, 0)) } };
}

const colour = new Color();
/** Sets the parts' colours (linear) and strengths; a part as modelled gets strength 0. */
export function setBodyColourUniforms(u: BodyColourUniforms, colours: BodyColours | null): void {
  PARTS.forEach((part, i) => {
    const hex = colours?.[part] ?? null;
    if (hex) colour.set(hex);
    u.akritiTint.value[i]!.set(hex ? colour.r : 0, hex ? colour.g : 0, hex ? colour.b : 0, hex ? PART_STRENGTH[i]! : 0);
  });
}

/** Whether any skin part (not the eyes) has a colour. */
export const hasSkinParts = (c: BodyColours | null) => !!c && PARTS.some((p) => c[p]);

const LUMA = 'vec3( 0.2126, 0.7152, 0.0722 )';
const coloured = new WeakSet<Material>();

/**
 * Gives a skin material the part colours (once; keeps any shader change it
 * already has). `skinLuma` is the brightness of the plain skin, so the
 * shading detail can be carried over as a ratio.
 */
/** The body's own head, hidden where a head of another kind is worn in its place (Phase 13.5): a weight per vertex. */
export const HIDE_ATTRIBUTE = 'akritiHide';
const hiding = new WeakSet<Material>();

/**
 * Lets a skin material hide the body's head (its fragments discarded where
 * the body's `akritiHide` weight passes a half) while `hide.value` is 1: a
 * vanara's head is then shown in its place.
 */
export function withHiddenHead<M extends Material>(m: M, hide: { value: number }): M {
  if (hiding.has(m)) return m;
  hiding.add(m);
  const before = m.onBeforeCompile;
  const beforeKey = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    shader.uniforms.akritiHideHead = hide;
    shader.vertexShader = `attribute float ${HIDE_ATTRIBUTE};\nvarying float vAkritiHide;\n${shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n\tvAkritiHide = ${HIDE_ATTRIBUTE};`)}`;
    // With the head hidden, the face's colour is the head form's: none spills onto the body's neck below the line.
    const fragment = shader.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n\tif ( akritiHideHead > 0.5 && vAkritiHide > 0.5 ) discard;')
      .replace('clamp( vAkritiFace, 0.0, 1.0 )', 'clamp( vAkritiFace, 0.0, 1.0 ) * step( akritiHideHead, 0.5 )');
    shader.fragmentShader = `uniform float akritiHideHead;\nvarying float vAkritiHide;\n${fragment}`;
  };
  m.customProgramCacheKey = () => `${beforeKey}|akriti-hidden-head`;
  m.needsUpdate = true;
  return m;
}

const detailing = new WeakSet<Material>();

/**
 * Softens the muscle lines drawn in the skin's normal map (Roadmap 2, Phase
 * 13.7): over the torso, arms and legs (the body's `akritiDefine` weight) the
 * map's detail is scaled by `strength.value` (1: as sculpted); the face,
 * hands and feet keep theirs.
 */
export function withBodyDetail<M extends Material>(m: M, strength: { value: number }): M {
  if (detailing.has(m)) return m;
  detailing.add(m);
  const before = m.onBeforeCompile;
  const beforeKey = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    shader.uniforms.akritiDefinition = strength;
    shader.vertexShader = `attribute float ${DEFINE_ATTRIBUTE};\nvarying float vAkritiDefine;\n${shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n\tvAkritiDefine = ${DEFINE_ATTRIBUTE};`)}`;
    // The chunk is expanded here: includes are resolved only after this hook.
    shader.fragmentShader = `uniform float akritiDefinition;\nvarying float vAkritiDefine;\n${shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * mix( 1.0, akritiDefinition, clamp( vAkritiDefine, 0.0, 1.0 ) );'),
    )}`;
  };
  m.customProgramCacheKey = () => `${beforeKey}|akriti-body-detail`;
  m.needsUpdate = true;
  return m;
}

export function withBodyColours<M extends Material>(m: M, u: BodyColourUniforms, skinLuma: { value: number }): M {
  if (coloured.has(m) || !(m instanceof MeshStandardMaterial)) return m;
  coloured.add(m);
  const before = m.onBeforeCompile;
  const beforeKey = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    shader.uniforms.akritiTint = u.akritiTint;
    shader.uniforms.akritiSkinLuma = skinLuma;
    shader.vertexShader = `attribute vec4 ${REGION_ATTRIBUTE};\nattribute float ${FACE_REGION_ATTRIBUTE};\nvarying vec4 vAkritiRegion;\nvarying float vAkritiFace;\n${shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n\tvAkritiRegion = ${REGION_ATTRIBUTE};\n\tvAkritiFace = ${FACE_REGION_ATTRIBUTE};`,
    )}`;
    shader.fragmentShader = `uniform vec4 akritiTint[ 5 ];\nuniform float akritiSkinLuma;\nvarying vec4 vAkritiRegion;\nvarying float vAkritiFace;\n${shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
	{
		float akritiShade = clamp( dot( diffuseColor.rgb, ${LUMA} ) / max( akritiSkinLuma, 1e-3 ), 0.55, 1.45 );
		vec4 akritiWeights = vec4( vAkritiRegion.xyz, 1.0 - vAkritiRegion.w );
		diffuseColor.rgb = mix( diffuseColor.rgb, akritiTint[ 4 ].rgb * akritiShade, clamp( vAkritiFace, 0.0, 1.0 ) * akritiTint[ 4 ].a );
		for ( int i = 0; i < 4; i ++ ) {
			diffuseColor.rgb = mix( diffuseColor.rgb, akritiTint[ i ].rgb * akritiShade, clamp( akritiWeights[ i ], 0.0, 1.0 ) * akritiTint[ i ].a );
		}
	}`,
    )}`;
  };
  m.customProgramCacheKey = () => `${beforeKey}|akriti-body-colours`;
  m.needsUpdate = true;
  return m;
}

const furred = new WeakSet<Material>();
/** The furred-skin weight per vertex of a head worn in place of the body's (see `FUR_SKIN_ATTRIBUTE` in apeHead.ts). */
const FUR_SKIN = 'akritiFurSkin';
/** A head form's share on the neck per vertex (`NECK_SHARE_ATTRIBUTE` in apeHead.ts): 1 at the bottom of its collar. */
const NECK_SHARE = 'akritiNeck';

/**
 * The skin under a vanara's fur in the fur's colour (Phase 13.7), so the gaps
 * between strands read as more fur rather than as the skin: on a head form,
 * weighted by its furred-skin attribute, keeping the skin's shading (its
 * creases and the shade under the fur). `fur.value.w` turns it on.
 */
export function withFurSkin<M extends Material>(m: M, fur: { value: Vector4 }, skinLuma: { value: number }, collar?: { value: number }): M {
  if (furred.has(m) || !(m instanceof MeshStandardMaterial)) return m;
  furred.add(m);
  const before = m.onBeforeCompile;
  const beforeKey = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    shader.uniforms.akritiFur = fur;
    shader.uniforms.akritiFurSkinLuma = skinLuma;
    // A head form's collar (with `collar` on: the body furred below it) is furred skin to its edge, where its own fur thins out.
    if (collar) shader.uniforms.akritiFurCollar = collar;
    const weight = collar ? `max( ${FUR_SKIN}, akritiFurCollar * smoothstep( 0.15, 0.6, ${NECK_SHARE} ) )` : FUR_SKIN;
    const declare = collar ? `attribute float ${NECK_SHARE};\nuniform float akritiFurCollar;\n` : '';
    shader.vertexShader = `attribute float ${FUR_SKIN};\n${declare}varying float vAkritiFurSkin;\n${shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n\tvAkritiFurSkin = ${weight};`)}`;
    shader.fragmentShader = `uniform vec4 akritiFur;\nuniform float akritiFurSkinLuma;\nvarying float vAkritiFurSkin;\n${shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
	{
		float akritiFurShade = clamp( 1.25 * dot( diffuseColor.rgb, ${LUMA} ) / max( akritiFurSkinLuma, 1e-3 ), 0.7, 1.3 );
		diffuseColor.rgb = mix( diffuseColor.rgb, akritiFur.rgb * akritiFurShade, clamp( vAkritiFurSkin, 0.0, 1.0 ) * akritiFur.w );
	}`,
    ).replace(
      '#include <emissivemap_fragment>',
      // The strands keep a floor of light on their dark side (their own shading); the skin between them is lifted to match.
      `#include <emissivemap_fragment>
	totalEmissiveRadiance += akritiFur.rgb * 0.22 * clamp( vAkritiFurSkin, 0.0, 1.0 ) * akritiFur.w;`,
    )}`;
  };
  m.customProgramCacheKey = () => `${beforeKey}|akriti-fur-skin${collar ? '-collar' : ''}`;
  m.needsUpdate = true;
  return m;
}

/** Whether a material has the part colours (for tests). */
export const hasBodyColours = (m: Material) => coloured.has(m);

/** Brightness (linear luma) of a colour. */
export const lumaOf = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** Where the iris is in the bodies' eye texture (UV centre and radius) and its mean brightness. */
export const IRIS = { centre: [0.494, 0.499] as const, radius: 0.105, luma: 0.025 };

/**
 * An eye material whose irises show a colour: inside the iris disc, the
 * painted iris's light and dark (pupil, rim, fibres) times the colour; the
 * catch-light and the white stay.
 */
export function irisMaterial(original: MeshStandardMaterial, iris: { value: Color }): MeshStandardMaterial {
  const m = original.clone();
  m.name = `${original.name}-akriti-iris`;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.akritiIris = iris;
    shader.fragmentShader = `uniform vec3 akritiIris;\n${shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
#ifdef USE_MAP
	{
		float akritiIn = 1.0 - smoothstep( 0.85, 1.02, length( ( vMapUv - vec2( ${IRIS.centre[0]}, ${IRIS.centre[1]} ) ) / ${IRIS.radius} ) );
		float akritiL = dot( diffuseColor.rgb, ${LUMA} );
		float akritiKeep = smoothstep( 0.3, 0.6, akritiL );
		diffuseColor.rgb = mix( diffuseColor.rgb, akritiIris * clamp( akritiL / ${IRIS.luma}, 0.0, 2.2 ), akritiIn * ( 1.0 - akritiKeep ) );
	}
#endif`,
    )}`;
  };
  m.customProgramCacheKey = () => 'akriti-iris';
  m.needsUpdate = true;
  return m;
}
