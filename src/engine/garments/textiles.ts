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
   * The body's woven figure (Phase 13.8), in place of `buti`: how far apart its repeats are and how big
   * each is (m), and its colour (default: the border's). See `MotifKind`.
   */
  motif?: { kind: MotifKind; spacing: number; size: number; colour?: string };
  /**
   * The border's woven figure (Phase 13.8): `zari`, a band of gold with a coloured line inside it;
   * `temple`, a band with a row of temple spikes rising from it into the cloth (a Kanjeevaram's, a
   * Kasavu's); `stripes`, a few lines across it (a Bengal cotton's). Default `zari`.
   */
  borderStyle?: BorderStyle;
  /** The border's own silk where it contrasts with the body (a Kanjeevaram's), its gold drawn over it; default: all gold. */
  borderGround?: string;
  /** Whether the border's colour is metal thread (zari, the default) or dyed thread (a cotton's). */
  zari?: boolean;
  /**
   * The cloth's woven end (a saree's pallu; Phase 13.8): this deep from the free end (m), in `ground`
   * (default the border's ground, else its gold), crossed by four gold bands with a row of large
   * flowers between each two. Drawn on the hanging cloth of a garment that carries the end.
   */
  pallu?: { depth: number; ground?: string };
  /**
   * A hide or bark instead of woven cloth (Phase 13): marks of `colour` over the base, drawn where
   * the cloth was at rest. Stripes (a tiger's), patches (a blackbuck's pale patches on dark), spots (a
   * spotted deer's), or fibre (bark cloth's streaks). `scale` enlarges the marks (default 1).
   */
  hide?: { pattern: HidePattern; colour: string; scale?: number };
}

export type HidePattern = 'stripes' | 'patches' | 'spots' | 'fibre';
const HIDE_PATTERNS: readonly HidePattern[] = ['stripes', 'patches', 'spots', 'fibre'];

/**
 * A woven figure over the cloth's body: `flower` (small five-petalled butis), `mango` (the paisley,
 * keri), `dots` (bandhani's tie-dyed dots, in fours), `checks` (a Kanjeevaram's kattam), `stripes`
 * (down the cloth), `jaal` (a net of diamonds with a flower in each, a Banarasi's), `ikat` (diamonds
 * with feathered edges, a Patola's).
 */
export type MotifKind = 'flower' | 'mango' | 'dots' | 'checks' | 'stripes' | 'jaal' | 'ikat';
export const MOTIF_KINDS: readonly MotifKind[] = ['flower', 'mango', 'dots', 'checks', 'stripes', 'jaal', 'ikat'];
export type BorderStyle = 'zari' | 'temple' | 'stripes';
const BORDER_STYLES: readonly BorderStyle[] = ['zari', 'temple', 'stripes'];

/** The body's figure: `motif`, or the older `buti` as flowers. */
const motifOf = (look: TextileLook) => look.motif ?? (look.buti ? { kind: 'flower' as const, ...look.buti } : null);

/** Where a vertex sits on its garment: distance up from the hem, and down from the top edge (m). */
export const GARMENT_ATTRIBUTE = 'garmentPlace';
/** How far a fitted garment's vertex is pressed in by the body (bind space; zero on hanging cloth). */
export const PUSH_ATTRIBUTE = 'garmentPush';
/** Where a vertex is on the cloth at rest (m): the motifs are drawn there, so they stay put on the cloth as it moves. */
export const REST_ATTRIBUTE = 'garmentRest';

/** The shader's values for a look (see `textileMaterial`). */
function uniformsOf(look: TextileLook) {
  const motif = motifOf(look);
  return {
    uZari: { value: new Color(look.border) },
    uLine: { value: new Color(look.line) },
    uBorder: { value: [look.hemBorder, look.topBorder] as [number, number] },
    // The body's figure: its kind (1 + its index; 0: none), spacing and size (m), and colour.
    uMotif: { value: [motif ? MOTIF_KINDS.indexOf(motif.kind) + 1 : 0, motif?.spacing ?? 0, motif?.size ?? 0] as [number, number, number] },
    uMotifColour: { value: new Color(motif?.colour ?? look.border) },
    // The border's figure (its index), whether it has a ground of its own, and whether its gold is metal.
    uBorderStyle: { value: [BORDER_STYLES.indexOf(look.borderStyle ?? 'zari'), look.borderGround ? 1 : 0, look.zari === false ? 0 : 1] as [number, number, number] },
    uBorderGround: { value: new Color(look.borderGround ?? look.border) },
    // The woven end: its depth (m; 0: none) and ground.
    uPallu: { value: look.pallu?.depth ?? 0 },
    uPalluGround: { value: new Color(look.pallu?.ground ?? look.borderGround ?? look.border) },
    // The hide's pattern (1 + its index; 0: none) and scale, and the marks' colour.
    uHide: { value: [look.hide ? HIDE_PATTERNS.indexOf(look.hide.pattern) + 1 : 0, look.hide?.scale ?? 1] as [number, number] },
    uHideColour: { value: new Color(look.hide?.colour ?? look.base) },
  };
}

/** The cloth's colour and how it takes the light, from its look. */
function surface(m: MeshPhysicalMaterial, look: TextileLook): void {
  const base = new Color(look.base);
  m.color.copy(base);
  // Silk glows with a soft sheen across the folds rather than a sharp highlight (Phase 13.8: it shone
  // like latex): rough, a weak specular, and the sheen carrying the lustre.
  m.roughness = 0.86 - look.silk * 0.16;
  m.specularIntensity = 0.55 - look.silk * 0.2;
  m.sheen = 0.3 + look.silk * 0.45;
  m.sheenRoughness = 0.5 - look.silk * 0.15;
  // The lustre in the cloth's own colour, a little lighter: silk glows in its colour, not white.
  m.sheenColor.copy(base.clone().lerp(new Color('#ffffff'), 0.18));
}

export function textileMaterial(look: TextileLook, name = 'akriti-textile'): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({ name, metalness: 0, side: DoubleSide });
  surface(m, look);
  const uniforms = uniformsOf(look);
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
uniform vec3 uMotif;
uniform vec3 uMotifColour;
uniform vec3 uBorderStyle;
uniform vec3 uBorderGround;
uniform float uPallu;
uniform vec3 uPalluGround;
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
}
// A mango (paisley) on the same grid: a round body tapering to a tip that curls up and over (x), and
// a dot at its heart (y).
vec2 akritiMango(vec2 p, float r, float aa) {
  vec2 a = p - floor(p + 0.5);
  vec2 b = p + 0.5 - floor(p + 1.0);
  vec2 q = (dot(a, a) < dot(b, b) ? a : b) / max(r, 1e-4);
  vec2 c = q - vec2(0.0, -0.18);
  float th = atan(c.y, c.x);
  float tip = pow(max(0.0, cos(th - 1.25)), 8.0);
  float bound = 0.55 * (1.0 + 1.15 * tip);
  float d = length(c) - bound;
  float da = aa / max(r, 1e-4);
  return vec2(1.0 - smoothstep(-da, da, d), 1.0 - smoothstep(0.17 - da, 0.17 + da, length(c - vec2(-0.05, -0.05))));
}
// A flower on a plain (unstaggered) grid, for rows (a pallu's).
vec2 akritiFlowerRow(vec2 p, float r, float aa) {
  vec2 q = p - floor(p + 0.5);
  float d = length(q);
  float petals = r * (0.72 + 0.28 * abs(cos(2.5 * (d > 1e-5 ? atan(q.y, q.x) : 0.0))));
  return vec2(1.0 - smoothstep(petals - aa, petals + aa, d), 1.0 - smoothstep(0.28 * r - aa, 0.28 * r + aa, d));
}
// A stripe from a to b (in the same units as x), smoothed by aa.
float akritiStripe(float x, float a, float b, float aa) {
  return smoothstep(a - aa, a + aa, x) * (1.0 - smoothstep(b - aa, b + aa, x));
}
// The line motifs, on the cloth's round (a whole number of repeats round the body) and down it.
float akritiLines(vec2 q, float kind, float wid, float aa) {
  vec2 f = abs(fract(q + 0.5) - 0.5);
  if (kind < 4.5) {
    // Checks: lines both ways.
    return max(1.0 - smoothstep(wid - aa, wid + aa, f.x), 1.0 - smoothstep(wid - aa, wid + aa, f.y));
  }
  if (kind < 5.5) {
    // Stripes down the cloth: a broad one and a fine one beside it.
    return max(1.0 - smoothstep(wid - aa, wid + aa, f.x), 1.0 - smoothstep(wid * 0.35 - aa, wid * 0.35 + aa, abs(f.x - 0.3)));
  }
  if (kind < 6.5) {
    // A jaal: a net of diamonds (lines along both diagonals), a dot at each diamond's heart.
    vec2 g = abs(fract(vec2(q.x + q.y, q.x - q.y) * 0.5 + 0.5) - 0.5);
    float net = max(1.0 - smoothstep(wid * 0.5 - aa, wid * 0.5 + aa, g.x), 1.0 - smoothstep(wid * 0.5 - aa, wid * 0.5 + aa, g.y));
    float dot = 1.0 - smoothstep(wid * 1.6 - aa, wid * 1.6 + aa, length(fract(q) - 0.5));
    return max(net, dot);
  }
  // Ikat: a diamond ring and a heart, their edges feathered along the threads (the dye bleeding).
  float jag = (akritiHash(vec3(floor(q.y * 22.0), 3.0, 7.0)) - 0.5) * 0.09;
  vec2 g = fract(q + 0.5) - 0.5;
  float dd = abs(g.x + jag) + abs(g.y) * 0.75;
  return akritiStripe(dd, 0.24, 0.36, aa) + (1.0 - smoothstep(0.1 - aa, 0.1 + aa, dd));
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // The border: a band from each edge, in the border's figure; a fine weave across it.
  float hem = vGarment.x;
  float top = vGarment.y;
  float w = fwidth(hem) + fwidth(top) + 1e-4;
  // Along an edge: round the body and up it (metres, roughly), for figures repeated along a border.
  float around = atan(vRest.x, vRest.z) * 0.15 + vRest.y;
  // The woven end takes the place of the border at the free end.
  float dh = uBorder.x > 0.0 && uPallu <= 0.0 ? hem / uBorder.x : 1e3;
  float dt = uBorder.y > 0.0 ? top / uBorder.y : 1e3;
  float d = min(dh, dt);
  float bw = dh <= dt ? uBorder.x : uBorder.y;
  float aw = w / max(bw, 1e-4);
  float band = 1.0 - smoothstep(1.0 - aw, 1.0 + aw, d);
  float gold = 0.0, lineM = 0.0, groundM = 0.0, edgeM = 0.0;
  vec3 ground = uBorderStyle.y > 0.5 ? uBorderGround : uZari;
  if (uBorderStyle.x < 0.5) {
    // Zari: all gold with a coloured line inside; on a ground of its own, gold only at its sides.
    lineM = band * akritiStripe(d, 0.64, 0.8, aw);
    if (uBorderStyle.y > 0.5) {
      groundM = band;
      gold = band * max(akritiStripe(d, -1.0, 0.14, aw), akritiStripe(d, 0.88, 1.0, aw));
    } else gold = band;
    edgeM = band * (1.0 - smoothstep(0.08, 0.12, d));
  } else if (uBorderStyle.x < 1.5) {
    // Temple: the band, and a row of spikes rising from it into the cloth (a temple tower's outline);
    // two gold lines along it.
    float s = 1.0 - abs(2.0 * fract(around / (0.9 * bw)) - 1.0);
    float spike = (1.0 - smoothstep(0.62 - aw, 0.62 + aw, d)) + akritiStripe(d, 0.62, 0.62 + 0.6 * s, aw);
    groundM = clamp(spike, 0.0, 1.0);
    gold = max(akritiStripe(d, 0.05, 0.13, aw), akritiStripe(d, 0.46, 0.54, aw));
    if (uBorderStyle.y < 0.5) gold = groundM;
  } else {
    // Stripes: a broad one at the edge and three finer inside it.
    gold = band * max(max(akritiStripe(d, -1.0, 0.18, aw), akritiStripe(d, 0.32, 0.4, aw)), max(akritiStripe(d, 0.56, 0.61, aw), akritiStripe(d, 0.8, 0.83, aw)));
    lineM = band * akritiStripe(d, 0.45, 0.5, aw);
  }
  float weave = 0.92 + 0.08 * sin(min(dh * uBorder.x, dt * uBorder.y) * 2200.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, ground, groundM);
  diffuseColor.rgb = mix(diffuseColor.rgb, uZari * weave, gold);
  diffuseColor.rgb = mix(diffuseColor.rgb, uLine, lineM);
  diffuseColor.rgb = mix(diffuseColor.rgb, uZari * 0.8, edgeM);
  akritiZari = clamp(gold - lineM, 0.0, 1.0) * uBorderStyle.z;
  float covered = max(band, groundM);
  // The woven end: its ground, four gold bands across, and a row of large flowers between each two.
  if (uPallu > 0.0) {
    float pallu = 1.0 - smoothstep(uPallu - w, uPallu + w, hem);
    float t = hem / uPallu;
    float tw = w / uPallu;
    float bands = 0.0;
    for (int k = 0; k < 4; k++) bands = max(bands, 1.0 - smoothstep(0.035 - tw, 0.035 + tw, abs(t - float(k) / 3.0)));
    // Across the end, from its edges (the long edges' distance, which a pleated end carries on both).
    vec2 fl = akritiFlowerRow(vec2(top / (uPallu / 3.0), t * 3.0 - 0.5), 0.3, tw * 3.0 + 0.02);
    diffuseColor.rgb = mix(diffuseColor.rgb, uPalluGround, pallu);
    diffuseColor.rgb = mix(diffuseColor.rgb, uZari, pallu * max(bands, fl.x * (1.0 - fl.y)));
    akritiZari = max(akritiZari, pallu * max(bands, fl.x * (1.0 - fl.y)) * uBorderStyle.z);
    covered = max(covered, pallu);
  }
  if (uMotif.x > 0.5) {
    float kind = uMotif.x;
    float sp = uMotif.y;
    vec2 fig = vec2(0.0);
    if (kind < 3.5) {
      // Flowers, mangoes and dots: placed on the plane the cloth faces most squarely at rest.
      vec3 g = vRest / sp;
      vec3 an = abs(normalize(cross(dFdx(vRest), dFdy(vRest)) + 1e-9));
      an = pow(an, vec3(6.0));
      an /= an.x + an.y + an.z;
      float r = 0.5 * uMotif.z / sp;
      float aa = 0.75 * length(fwidth(g)) + 1e-4;
      if (kind < 1.5) fig = an.x * akritiFlower(g.zy, r, aa) + an.y * akritiFlower(g.xz, r, aa) + an.z * akritiFlower(g.xy, r, aa);
      else if (kind < 2.5) fig = an.x * akritiMango(g.zy, r, aa) + an.y * akritiMango(g.xz, r, aa) + an.z * akritiMango(g.xy, r, aa);
      else {
        // Bandhani: dots in fours, each a little off its place, as the cloth was tied.
        vec2 q2 = an.x > max(an.y, an.z) ? g.zy : (an.y > an.z ? g.xz : g.xy);
        vec2 cell = floor(q2 + 0.5);
        vec2 f = q2 - cell;
        float best = 1e3;
        for (int k = 0; k < 4; k++) {
          vec2 o = vec2(k == 0 || k == 3 ? 0.16 : -0.16, k < 2 ? 0.16 : -0.16);
          o += (vec2(akritiHash(vec3(cell, float(k))), akritiHash(vec3(cell, float(k) + 5.0))) - 0.5) * 0.06;
          best = min(best, length(f - o));
        }
        fig.x = 1.0 - smoothstep(r * 0.45 - aa, r * 0.45 + aa, best);
      }
    } else {
      // Checks, stripes, a jaal and ikat: on the cloth's round, a whole number of repeats round the body.
      float n = max(1.0, floor(6.2832 * 0.15 / sp + 0.5));
      vec2 q = vec2(atan(vRest.x, vRest.z) / 6.2832 * n, vRest.y / sp);
      float aa = (fwidth(vRest.x) + fwidth(vRest.y) + fwidth(vRest.z)) / sp + 1e-4;
      fig.x = clamp(akritiLines(q, kind, 0.5 * uMotif.z / sp, aa), 0.0, 1.0);
    }
    fig *= 1.0 - covered;
    diffuseColor.rgb = mix(diffuseColor.rgb, uMotifColour, fig.x);
    diffuseColor.rgb = mix(diffuseColor.rgb, uZari, fig.y);
    akritiZari = max(akritiZari, max(fig.x * 0.6, fig.y) * uBorderStyle.z);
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

/**
 * Changes a textile's look in place (the garment's shape is kept): its colours, its weave (the body's
 * figure, the border's, the woven end) and its silk.
 */
export function restyle(m: MeshPhysicalMaterial, look: TextileLook): void {
  surface(m, look);
  const u = m.userData.textile as Record<string, { value: unknown }> | undefined;
  if (u)
    for (const [k, v] of Object.entries(uniformsOf(look))) {
      const now = u[k];
      if (!now) continue;
      if (now.value instanceof Color) now.value.copy(v.value as Color);
      else now.value = v.value;
    }
  m.userData.hide = look.hide ?? null;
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
  const u = m.userData.textile as {
    uZari: { value: Color };
    uLine: { value: Color };
    uBorder: { value: [number, number] };
    uBorderStyle: { value: [number, number, number] };
    uBorderGround: { value: Color };
    uPallu: { value: number };
    uPalluGround: { value: Color };
  };
  const [bh, bt] = u.uBorder.value;
  const [style, hasGround, metal] = u.uBorderStyle.value;
  const pallu = u.uPallu.value;
  const w = 0.0004;
  const dh = bh > 0 && pallu <= 0 ? hem / bh : 1e3;
  const dt = bt > 0 ? top / bt : 1e3;
  const d = Math.min(dh, dt);
  const bw = dh <= dt ? bh : bt;
  const aw = w / Math.max(bw, 1e-4);
  const band = 1 - smooth(1 - aw, 1 + aw, d);
  const stripe = (a: number, b: number) => smooth(a - aw, a + aw, d) * (1 - smooth(b - aw, b + aw, d));
  let gold = 0, line = 0, ground = 0, edge = 0;
  if (style < 0.5) {
    line = band * smooth(0.62, 0.66, d) * (1 - smooth(0.78, 0.82, d));
    if (hasGround > 0.5) {
      ground = band;
      gold = band * Math.max(stripe(-1, 0.14), stripe(0.88, 1));
    } else gold = band;
    edge = band * (1 - smooth(0.08, 0.12, d));
  } else if (style < 1.5) {
    // The temple border's band and its gold lines (its spikes need the place along the edge, which a vertex's distances do not give).
    ground = 1 - smooth(0.62 - aw, 0.62 + aw, d);
    gold = hasGround > 0.5 ? Math.max(stripe(0.05, 0.13), stripe(0.46, 0.54)) : ground;
  } else {
    gold = band * Math.max(stripe(-1, 0.18), stripe(0.32, 0.4), stripe(0.56, 0.61), stripe(0.8, 0.83));
    line = band * stripe(0.45, 0.5);
  }
  const groundColour = hasGround > 0.5 ? u.uBorderGround.value : u.uZari.value;
  out.color.copy(cloth).lerp(groundColour, ground).lerp(u.uZari.value, gold).lerp(u.uLine.value, line).lerp(u.uZari.value.clone().multiplyScalar(0.8), edge);
  let zari = Math.min(1, Math.max(0, gold - line)) * metal;
  if (pallu > 0 && hem < pallu) {
    // The woven end's ground and its four gold bands (its flowers too need the place along the edge).
    const t = hem / pallu;
    const bands = Math.max(...[0, 1, 2, 3].map((k) => 1 - smooth(0.035 - w / pallu, 0.035 + w / pallu, Math.abs(t - k / 3))));
    out.color.lerp(u.uPalluGround.value, 1).lerp(u.uZari.value, bands);
    zari = Math.max(zari, bands * metal);
  }
  out.metalness = m.metalness + (0.85 - m.metalness) * zari;
  out.roughness = m.roughness + (0.38 - m.roughness) * zari;
}
