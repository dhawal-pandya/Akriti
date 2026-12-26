import { Color, DoubleSide, MeshPhysicalMaterial } from 'three';

/**
 * Textiles drawn in code (Roadmap 2, Phase 10): the cloth's colour and
 * sheen, and a woven zari border along its edges, painted in the shader from
 * each vertex's distance to the hem and to the top edge. No image files.
 */

export interface TextileLook {
  /** The cloth. */
  base: string;
  /** The border's gold (zari) and the thin line inside it. */
  border: string;
  line: string;
  /** Border width at the hem, and at the top edge (m; 0: none). */
  hemBorder: number;
  topBorder: number;
  /** Silk shines (sheen) where cotton stays matte: 0 … 1. */
  silk: number;
  /** Small woven flowers (buti) over the body of the cloth: how far apart and how big (m), and their colour (default: the border's). */
  buti?: { spacing: number; size: number; colour?: string };
}

/** Where a vertex sits on its garment: distance up from the hem, and down from the top edge (m). */
export const GARMENT_ATTRIBUTE = 'garmentPlace';
/** How far a fitted garment's vertex is pressed in by the body (bind space; zero on hanging cloth). */
export const PUSH_ATTRIBUTE = 'garmentPush';
/** Where a vertex is on the cloth at rest (m): the motifs are drawn there, so they stay put on the cloth as it moves. */
export const REST_ATTRIBUTE = 'garmentRest';

export function textileMaterial(look: TextileLook, name = 'akriti-textile'): MeshPhysicalMaterial {
  const base = new Color(look.base);
  const m = new MeshPhysicalMaterial({
    name,
    color: base,
    roughness: 0.82 - look.silk * 0.3,
    metalness: 0,
    sheen: 0.4 + look.silk * 0.6,
    sheenRoughness: 0.55 - look.silk * 0.2,
    sheenColor: base.clone().lerp(new Color('#ffffff'), 0.35),
    side: DoubleSide,
  });
  const uniforms = {
    uZari: { value: new Color(look.border) },
    uLine: { value: new Color(look.line) },
    uBorder: { value: [look.hemBorder, look.topBorder] as [number, number] },
    // Spacing and size (m; spacing 0: none) and colour of the buti.
    uButi: { value: [look.buti?.spacing ?? 0, look.buti?.size ?? 0] as [number, number] },
    uButiColour: { value: new Color(look.buti?.colour ?? look.border) },
  };
  m.userData.textile = uniforms;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 ${GARMENT_ATTRIBUTE};\nattribute vec3 ${PUSH_ATTRIBUTE};\nattribute vec3 ${REST_ATTRIBUTE};\nvarying vec2 vGarment;\nvarying vec3 vRest;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvGarment = ${GARMENT_ATTRIBUTE};\nvRest = ${REST_ATTRIBUTE};`)
      .replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>\ntransformed += ${PUSH_ATTRIBUTE};`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uZari;
uniform vec3 uLine;
uniform vec2 uBorder;
uniform vec2 uButi;
uniform vec3 uButiColour;
varying vec2 vGarment;
varying vec3 vRest;
float akritiZari = 0.0;
// A buti on a staggered grid (grid units), smoothed by \`aa\`: five round petals (x) and their centre (y).
vec2 akritiFlower(vec2 p, float r, float aa) {
  vec2 a = p - floor(p + 0.5);
  vec2 b = p + 0.5 - floor(p + 1.0);
  vec2 q = dot(a, a) < dot(b, b) ? a : b;
  float d = length(q);
  float petals = r * (0.72 + 0.28 * abs(cos(2.5 * (d > 1e-5 ? atan(q.y, q.x) : 0.0))));
  return vec2(1.0 - smoothstep(petals - aa, petals + aa, d), 1.0 - smoothstep(0.28 * r - aa, 0.28 * r + aa, d));
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // The border: a gold band from the edge, a coloured line inside it, a fine weave across.
  float hem = vGarment.x;
  float top = vGarment.y;
  float w = fwidth(hem) + fwidth(top) + 1e-4;
  float inHem = uBorder.x > 0.0 ? 1.0 - smoothstep(uBorder.x - w, uBorder.x + w, hem) : 0.0;
  float inTop = uBorder.y > 0.0 ? 1.0 - smoothstep(uBorder.y - w, uBorder.y + w, top) : 0.0;
  float band = max(inHem, inTop);
  float d = inHem >= inTop ? hem / max(uBorder.x, 1e-4) : top / max(uBorder.y, 1e-4);
  float line = band * smoothstep(0.62, 0.66, d) * (1.0 - smoothstep(0.78, 0.82, d));
  float edge = band * (1.0 - smoothstep(0.08, 0.12, d));
  akritiZari = clamp(band - line, 0.0, 1.0);
  float weave = 0.92 + 0.08 * sin((inHem >= inTop ? hem : top) * 2200.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, uZari * weave, akritiZari);
  diffuseColor.rgb = mix(diffuseColor.rgb, uLine, line);
  diffuseColor.rgb = mix(diffuseColor.rgb, uZari * 0.8, edge);
  if (uButi.x > 0.0) {
    // Placed on the plane the cloth faces most squarely at rest; away from the border.
    vec3 g = vRest / uButi.x;
    vec3 an = abs(normalize(cross(dFdx(vRest), dFdy(vRest)) + 1e-9));
    an = pow(an, vec3(6.0));
    an /= an.x + an.y + an.z;
    float r = 0.5 * uButi.y / uButi.x;
    float aa = 0.75 * length(fwidth(g)) + 1e-4;
    vec2 buti = an.x * akritiFlower(g.zy, r, aa) + an.y * akritiFlower(g.xz, r, aa) + an.z * akritiFlower(g.xy, r, aa);
    buti *= 1.0 - band;
    diffuseColor.rgb = mix(diffuseColor.rgb, uButiColour, buti.x);
    diffuseColor.rgb = mix(diffuseColor.rgb, uZari, buti.y);
    akritiZari = max(akritiZari, max(buti.x * 0.6, buti.y));
  }
}`,
      )
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.85, akritiZari);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.38, akritiZari);');
  };
  m.customProgramCacheKey = () => 'akriti-textile';
  return m;
}

/** Changes a textile's colours in place (the garment's shape is kept). */
export function recolour(m: MeshPhysicalMaterial, look: TextileLook): void {
  const base = new Color(look.base);
  m.color.copy(base);
  m.sheenColor.copy(base.clone().lerp(new Color('#ffffff'), 0.35));
  const u = m.userData.textile as { uZari: { value: Color }; uLine: { value: Color }; uButiColour: { value: Color } } | undefined;
  u?.uZari.value.set(look.border);
  u?.uLine.value.set(look.line);
  u?.uButiColour.value.set(look.buti?.colour ?? look.border);
}

/** How far from an edge a baked textile reaches (m); beyond it the cloth is plain. */
export const TEXTILE_REACH = 0.2;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The cloth as the shader paints it, `hem` and `top` metres from its edges
 * (without the fine weave, finer than a texel): linear colour, metalness and
 * roughness. For baking the border where the shader cannot go (the 3D model export).
 */
export function textileAt(m: MeshPhysicalMaterial, hem: number, top: number, out: { color: Color; metalness: number; roughness: number }): void {
  const u = m.userData.textile as { uZari: { value: Color }; uLine: { value: Color }; uBorder: { value: [number, number] } };
  const [bh, bt] = u.uBorder.value;
  const w = 0.0004;
  const inHem = bh > 0 ? 1 - smooth(bh - w, bh + w, hem) : 0;
  const inTop = bt > 0 ? 1 - smooth(bt - w, bt + w, top) : 0;
  const band = Math.max(inHem, inTop);
  const d = inHem >= inTop ? hem / Math.max(bh, 1e-4) : top / Math.max(bt, 1e-4);
  const line = band * smooth(0.62, 0.66, d) * (1 - smooth(0.78, 0.82, d));
  const edge = band * (1 - smooth(0.08, 0.12, d));
  const zari = Math.min(1, Math.max(0, band - line));
  out.color.copy(m.color).lerp(u.uZari.value, zari).lerp(u.uLine.value, line).lerp(u.uZari.value.clone().multiplyScalar(0.8), edge);
  out.metalness = m.metalness + (0.85 - m.metalness) * zari;
  out.roughness = m.roughness + (0.38 - m.roughness) * zari;
}
