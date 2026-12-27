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
  /**
   * A hide or bark instead of woven cloth (Phase 13): marks of `colour` over the base, drawn where
   * the cloth was at rest. Stripes (a tiger's), patches (a blackbuck's pale patches on dark), spots (a
   * spotted deer's), or fibre (bark cloth's streaks). `scale` enlarges the marks (default 1).
   */
  hide?: { pattern: HidePattern; colour: string; scale?: number };
}

export type HidePattern = 'stripes' | 'patches' | 'spots' | 'fibre';
const HIDE_PATTERNS: readonly HidePattern[] = ['stripes', 'patches', 'spots', 'fibre'];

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
    // Silk glows with a soft sheen across the folds rather than a sharp highlight (Phase 13.8: it shone
    // like latex): rough, a weak specular, and the sheen carrying the lustre.
    roughness: 0.86 - look.silk * 0.16,
    specularIntensity: 0.55 - look.silk * 0.2,
    metalness: 0,
    sheen: 0.3 + look.silk * 0.45,
    sheenRoughness: 0.5 - look.silk * 0.15,
    // The lustre in the cloth's own colour, a little lighter: silk glows in its colour, not white.
    sheenColor: base.clone().lerp(new Color('#ffffff'), 0.18),
    side: DoubleSide,
  });
  const uniforms = {
    uZari: { value: new Color(look.border) },
    uLine: { value: new Color(look.line) },
    uBorder: { value: [look.hemBorder, look.topBorder] as [number, number] },
    // Spacing and size (m; spacing 0: none) and colour of the buti.
    uButi: { value: [look.buti?.spacing ?? 0, look.buti?.size ?? 0] as [number, number] },
    uButiColour: { value: new Color(look.buti?.colour ?? look.border) },
    // The hide's pattern (1 + its index; 0: none) and scale, and the marks' colour.
    uHide: { value: [look.hide ? HIDE_PATTERNS.indexOf(look.hide.pattern) + 1 : 0, look.hide?.scale ?? 1] as [number, number] },
    uHideColour: { value: new Color(look.hide?.colour ?? look.base) },
  };
  m.userData.textile = uniforms;
  m.userData.hide = look.hide ?? null;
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
uniform vec2 uHide;
uniform vec3 uHideColour;
varying vec2 vGarment;
varying vec3 vRest;
float akritiZari = 0.0;
${HIDE_GLSL}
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
  if (uHide.x > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, uHideColour, akritiHide(vRest, uHide.x, uHide.y, fwidth(vRest.y) + fwidth(vRest.x)));
}`,
      )
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.85, akritiZari);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.38, akritiZari);');
  };
  m.customProgramCacheKey = () => 'akriti-textile';
  return m;
}

/*
 * The hide's marks, in GLSL and again in TypeScript (for the model export, which bakes them into the
 * vertices): value noise on the rest position, read round the body (the angle about the upright axis,
 * as metres at the hips) and up it.
 */
const HIDE_GLSL = `
float akritiHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float akritiNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(akritiHash(i), akritiHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(akritiHash(i + vec3(0.0, 1.0, 0.0)), akritiHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(akritiHash(i + vec3(0.0, 0.0, 1.0)), akritiHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(akritiHash(i + vec3(0.0, 1.0, 1.0)), akritiHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float akritiFbm(vec3 p) {
  return 0.5 * akritiNoise(p) + 0.25 * akritiNoise(p * 2.03 + 1.7) + 0.125 * akritiNoise(p * 4.01 + 3.1);
}
float akritiHide(vec3 r, float pattern, float scale, float aa) {
  vec3 p = r / scale;
  float a = atan(p.x, p.z) * 0.15;
  aa = max(aa / scale, 1e-4);
  if (pattern < 1.5) {
    // A tiger's stripes: bands round the body, bent and broken by noise, tapering at their ends.
    float s = sin(a * 90.0 + (akritiFbm(p * 8.0) - 0.45) * 9.0);
    float cut = smoothstep(0.32, 0.42, akritiFbm(p * 5.0 + 7.0));
    return smoothstep(0.55, 0.7, s) * cut;
  }
  if (pattern < 2.5) {
    // A blackbuck's pale patches on its dark hide.
    return smoothstep(0.5, 0.56, akritiFbm(p * 7.0));
  }
  if (pattern < 3.5) {
    // A spotted deer's spots: in loose rows, each moved a little in its cell.
    vec2 q = vec2(a, p.y) / 0.035;
    vec2 cell = floor(q);
    vec2 j = vec2(akritiHash(vec3(cell, 1.0)), akritiHash(vec3(cell, 2.0))) - 0.5;
    float d = length(fract(q) - 0.5 - j * 0.4) * 0.035;
    float r = 0.006 + 0.004 * akritiHash(vec3(cell, 3.0));
    return (1.0 - smoothstep(r - aa, r + aa, d)) * step(0.25, akritiHash(vec3(cell, 4.0)));
  }
  // Bark cloth: long streaks of its fibres, down the cloth.
  return smoothstep(0.3, 0.7, akritiFbm(vec3(a * 70.0, p.y * 5.0, 0.5))) * 0.85;
}
`;

const fract = (x: number) => x - Math.floor(x);
const mixN = (a: number, b: number, t: number) => a + (b - a) * t;
function hash3(x: number, y: number, z: number): number {
  let [a, b, c] = [fract(x * 0.3183099 + 0.1) * 17, fract(y * 0.3183099 + 0.1) * 17, fract(z * 0.3183099 + 0.1) * 17];
  return fract(a * b * c * (a + b + c));
}
function noise3(x: number, y: number, z: number): number {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const f = (v: number) => {
    const t = v - Math.floor(v);
    return t * t * (3 - 2 * t);
  };
  const [fx, fy, fz] = [f(x), f(y), f(z)];
  const h = (dx: number, dy: number, dz: number) => hash3(ix + dx, iy + dy, iz + dz);
  return mixN(mixN(mixN(h(0, 0, 0), h(1, 0, 0), fx), mixN(h(0, 1, 0), h(1, 1, 0), fx), fy), mixN(mixN(h(0, 0, 1), h(1, 0, 1), fx), mixN(h(0, 1, 1), h(1, 1, 1), fx), fy), fz);
}
const fbm3 = (x: number, y: number, z: number) => 0.5 * noise3(x, y, z) + 0.25 * noise3(x * 2.03 + 1.7, y * 2.03 + 1.7, z * 2.03 + 1.7) + 0.125 * noise3(x * 4.01 + 3.1, y * 4.01 + 3.1, z * 4.01 + 3.1);

/** How much of a hide's marks there is at a rest position (0 … 1), as the shader draws it (unsmoothed edges aside). */
export function hideAt(hide: NonNullable<TextileLook['hide']>, rest: ArrayLike<number>): number {
  const scale = hide.scale ?? 1;
  const [x, y, z] = [rest[0]! / scale, rest[1]! / scale, rest[2]! / scale];
  const a = Math.atan2(x, z) * 0.15;
  switch (hide.pattern) {
    case 'stripes': {
      const s = Math.sin(a * 90 + (fbm3(x * 8, y * 8, z * 8) - 0.45) * 9);
      return smooth(0.55, 0.7, s) * smooth(0.32, 0.42, fbm3(x * 5 + 7, y * 5 + 7, z * 5 + 7));
    }
    case 'patches':
      return smooth(0.5, 0.56, fbm3(x * 7, y * 7, z * 7));
    case 'spots': {
      const qx = a / 0.035, qy = y / 0.035;
      const cx = Math.floor(qx), cy = Math.floor(qy);
      const jx = hash3(cx, cy, 1) - 0.5, jy = hash3(cx, cy, 2) - 0.5;
      const d = Math.hypot(fract(qx) - 0.5 - jx * 0.4, fract(qy) - 0.5 - jy * 0.4) * 0.035;
      const r = 0.006 + 0.004 * hash3(cx, cy, 3);
      return (d < r ? 1 : 0) * (hash3(cx, cy, 4) >= 0.25 ? 1 : 0);
    }
    case 'fibre':
      return smooth(0.3, 0.7, fbm3(a * 70, y * 5, 0.5)) * 0.85;
  }
}

/** Changes a textile's colours in place (the garment's shape is kept). */
export function recolour(m: MeshPhysicalMaterial, look: TextileLook): void {
  const base = new Color(look.base);
  m.color.copy(base);
  m.sheenColor.copy(base.clone().lerp(new Color('#ffffff'), 0.18));
  const u = m.userData.textile as { uZari: { value: Color }; uLine: { value: Color }; uButiColour: { value: Color }; uHideColour: { value: Color } } | undefined;
  u?.uZari.value.set(look.border);
  u?.uLine.value.set(look.line);
  u?.uButiColour.value.set(look.buti?.colour ?? look.border);
  u?.uHideColour.value.set(look.hide?.colour ?? look.base);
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
export function textileAt(m: MeshPhysicalMaterial, hem: number, top: number, out: { color: Color; metalness: number; roughness: number }, cloth: Color = m.color): void {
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
  out.color.copy(cloth).lerp(u.uZari.value, zari).lerp(u.uLine.value, line).lerp(u.uZari.value.clone().multiplyScalar(0.8), edge);
  out.metalness = m.metalness + (0.85 - m.metalness) * zari;
  out.roughness = m.roughness + (0.38 - m.roughness) * zari;
}
