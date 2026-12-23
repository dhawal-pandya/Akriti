import { FrontSide, MeshStandardMaterial, ShaderChunk, Vector3, type BufferAttribute, type InterleavedBufferAttribute, type Material, type Texture } from 'three';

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
  return role === 'skin' ? withSkinShading(CLAY.skin) : CLAY[role];
}

const clayCopies = new WeakMap<Material, MeshStandardMaterial>();

/**
 * Clay for one body's mesh (Phase 9): the clay colour with the body's own
 * fine detail (its normal map: pores, creases, the run of muscle), and its
 * own painted eyes, iris and white, as a painted clay pandal image has; one
 * flat colour made the eyes read as empty sockets. Brows stay the dark clay.
 */
export function clayFor(role: MaterialRole, original: Material): Material {
  if (role === 'eyes') return original;
  if (role !== 'skin' || !(original instanceof MeshStandardMaterial) || !original.normalMap) return clayMaterial(role);
  let m = clayCopies.get(original);
  if (!m) {
    m = CLAY.skin.clone();
    m.name = 'akriti-clay-skin';
    detailFrom(m, original);
    withSkinShading(m);
    clayCopies.set(original, m);
  }
  return m;
}

/** The body's fine detail (normal map) on a clay material. */
function detailFrom(clay: MeshStandardMaterial, original: Material) {
  if (!(original instanceof MeshStandardMaterial) || !original.normalMap) return;
  clay.normalMap = original.normalMap;
  clay.normalMapType = original.normalMapType;
  clay.normalScale.copy(original.normalScale);
}

/**
 * Skin lets light through (Phase 9). Three.js has no subsurface scattering,
 * so skin uses the usual stand-in: direct light wraps a little past the edge
 * of the shadow, red furthest, then green, then blue, so the turn from light
 * to shade glows warm, as skin does, instead of ending in a hard grey line.
 * Only the diffuse part changes (highlights are as before), and cast shadows
 * still cut it off.
 */
export const SKIN_SCATTER: readonly [number, number, number] = [0.3, 0.15, 0.1];

const DIFFUSE_LINE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
const SKIN_LIGHTS = ShaderChunk.lights_physical_pars_fragment.includes(DIFFUSE_LINE)
  ? ShaderChunk.lights_physical_pars_fragment.replace(
      DIFFUSE_LINE,
      `vec3 akritiWrap = saturate( ( vec3( dot( geometryNormal, directLight.direction ) ) + akritiScatter ) / ( 1.0 + akritiScatter ) );
	reflectedLight.directDiffuse += akritiWrap * directLight.color * diffuseBRDF * ( 1.0 - F );`,
    )
  : null;
const skinShaded = new WeakSet<Material>();

/** Gives a skin material the light-through shading (once; keeps any shader change it already has). */
export function withSkinShading<M extends Material>(m: M): M {
  if (!SKIN_LIGHTS || skinShaded.has(m) || !(m instanceof MeshStandardMaterial)) return m;
  skinShaded.add(m);
  const before = m.onBeforeCompile;
  const beforeKey = m.customProgramCacheKey();
  const scatter = { value: new Vector3(...SKIN_SCATTER) };
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    shader.uniforms.akritiScatter = scatter;
    shader.fragmentShader = `uniform vec3 akritiScatter;\n${shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', SKIN_LIGHTS)}`;
  };
  m.customProgramCacheKey = () => `${beforeKey}|akriti-skin-scatter`;
  m.needsUpdate = true;
  return m;
}

/** Whether a material has the skin shading (for tests and audits). */
export const hasSkinShading = (m: Material) => skinShaded.has(m);

const BROW_COLOUR = '#141210';
const texturedBrows = new WeakMap<Material, Material>();

/**
 * The material a mesh shows in textured mode. The bundled bodies ship their
 * eyebrows with a white base colour, meant to be tinted, so the brows get a
 * near-black copy of their own material, keeping its texture and alpha.
 */
export function texturedMaterial(role: MaterialRole | undefined, original: Material): Material {
  if (role === 'skin') return withSkinShading(original);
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

type UvAttribute = BufferAttribute | InterleavedBufferAttribute;

const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/**
 * Average linear colour of a texture where the mesh actually samples it (at
 * its vertex UVs), so unused areas of the atlas don't skew it. Null when the
 * image can't be read (no DOM, e.g. in unit tests); the caller then falls back
 * to a plain tint.
 */
export function textureMeanAtUvs(texture: Texture, uv: UvAttribute): Vector3 | null {
  const image = texture.image as CanvasImageSource & { width?: number; height?: number } | undefined;
  if (!image || typeof document === 'undefined') return null;
  try {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;
    const sum = new Vector3();
    let n = 0;
    for (let i = 0; i < uv.count; i++) {
      let u = uv.getX(i) % 1;
      let v = uv.getY(i) % 1;
      if (u < 0) u += 1;
      if (v < 0) v += 1;
      // glTF textures are not flipped: v = 0 is the image's top row.
      const y = texture.flipY ? 1 - v : v;
      const k = (Math.min(size - 1, Math.floor(y * size)) * size + Math.min(size - 1, Math.floor(u * size))) * 4;
      sum.x += srgbToLinear(data[k]! / 255);
      sum.y += srgbToLinear(data[k + 1]! / 255);
      sum.z += srgbToLinear(data[k + 2]! / 255);
      n++;
    }
    if (!n) return null;
    return sum.divideScalar(n).max(new Vector3(0.02, 0.02, 0.02));
  } catch {
    return null;
  }
}

/**
 * One figure's skin materials, for when a skin colour is chosen (each figure
 * can have its own, so these are per figure, not shared).
 *
 * - Clay: the clay material in the chosen colour.
 * - Textured: the body's own material with its colour texture *neutralised*:
 *   each texel is divided by the texture's average colour, leaving only its
 *   detail (pores, shading, lips relative to skin), then multiplied by the
 *   chosen colour. Half of the detail's colour variation is kept (warm lips
 *   and cheeks), half becomes plain lightness, so areas of the texture with
 *   their own cast don't tint the chosen colour. A plain multiply would mix the texture's own skin tone
 *   into the choice, so pale or blue would come out muddy.
 */
export class SkinMaterials {
  private hex: string | null = null;
  private clay: MeshStandardMaterial | null = null;
  private readonly textured = new Map<Material, MeshStandardMaterial>();

  /** The colour to show; null = none chosen (callers then use the defaults). */
  setColour(hex: string | null): void {
    this.hex = hex;
    if (!hex) return;
    this.clay?.color.set(hex);
    for (const m of this.textured.values()) m.color.set(hex);
  }

  get colour(): string | null {
    return this.hex;
  }

  /** The material for a skin mesh, or null when no colour is chosen. */
  materialFor(mode: 'clay' | 'textured', original: Material, uv: UvAttribute | undefined): Material | null {
    if (!this.hex) return null;
    if (mode === 'clay') {
      if (!this.clay) {
        this.clay = CLAY.skin.clone();
        this.clay.name = 'akriti-clay-skin-tinted';
        withSkinShading(this.clay);
      }
      detailFrom(this.clay, original);
      this.clay.color.set(this.hex);
      return this.clay;
    }
    if (!(original instanceof MeshStandardMaterial)) return original;
    let m = this.textured.get(original);
    if (!m) {
      m = original.clone();
      m.name = `${original.name}-akriti-skin`;
      const mean = original.map && uv ? textureMeanAtUvs(original.map, uv) : null;
      if (mean) {
        const akritiSkinMean = { value: mean };
        m.onBeforeCompile = (shader) => {
          shader.uniforms.akritiSkinMean = akritiSkinMean;
          shader.fragmentShader = `uniform vec3 akritiSkinMean;\n${shader.fragmentShader.replace(
            '#include <map_fragment>',
            `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  vec3 akritiDetail = sampledDiffuseColor.rgb / akritiSkinMean;
  float akritiLight = dot( akritiDetail, vec3( 0.2126, 0.7152, 0.0722 ) );
  diffuseColor *= vec4( mix( vec3( akritiLight ), akritiDetail, 0.5 ), sampledDiffuseColor.a );
#endif`,
          )}`;
        };
        m.customProgramCacheKey = () => 'akriti-skin-neutralised';
      }
      withSkinShading(m);
      this.textured.set(original, m);
    }
    m.color.set(this.hex);
    return m;
  }

  dispose(): void {
    this.clay?.dispose();
    for (const m of this.textured.values()) m.dispose();
    this.clay = null;
    this.textured.clear();
  }
}
