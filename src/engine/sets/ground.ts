import { BufferGeometry, Color, Float32BufferAttribute, MeshStandardMaterial } from 'three';
import { GROUND_LOOKS } from '../../data/sets/grounds';
import type { GroundKind } from '../../types/set';
import { fbm2, GLSL_NOISE } from './noise';
import type { WaterDef } from '../../data/sets/waters';
import { carve, waterEdge } from './water';

/**
 * The set's ground (Phase 15): a level stage round the figures — flat at
 * y = 0, exactly as the studio floor, so every pose and foot stands as before —
 * and beyond it ground that rolls away to the backdrop, painted in its shader.
 */

/** How far the ground reaches (m): past the farthest panel. */
export const GROUND_RADIUS = 96;
/** Over how many metres past the stage the ground starts to roll. */
const RAMP = 10;

export interface Relief {
  stage: number;
  relief: number;
  /** Water, carved into the ground (Phase 15.5). */
  water?: WaterDef;
  /** The backdrop's turn (degrees): the water lies turned with it. */
  turn?: number;
}

/** The ground's height (m) at a point: 0 on the stage, rolling beyond it, cut down under any water. */
export function groundHeight(x: number, z: number, relief: Relief, seed: number): number {
  const r = Math.hypot(x, z);
  let h = 0;
  if (r > relief.stage) {
    const t = Math.min(1, (r - relief.stage) / RAMP);
    const ramp = t * t * (3 - 2 * t);
    const swell = 0.3 + 0.7 * fbm2(x * 0.045 + 11, z * 0.045 + 5, seed, 4);
    const rise = 0.6 + 0.8 * Math.min(1, (r - relief.stage) / 40);
    h = relief.relief * ramp * swell * rise;
  }
  if (!relief.water) return h;
  const e = waterEdge(x, z, { water: relief.water, turn: relief.turn ?? 0, seed });
  // The stage stays level, unless the water covers it (an ocean everywhere).
  if (r <= relief.stage && e > 0) return 0;
  return carve(h, e, relief.water);
}

/** How far the ground reaches with water: out into the haze, where a river flows away between the panels. */
export const WATER_GROUND_RADIUS = 220;

/** The ring radii: few on the flat stage, close where the ground starts to roll, wider far away. */
export function groundRings(stage: number, outer = GROUND_RADIUS): number[] {
  const rings = [stage * 0.5, stage];
  let r = stage;
  while (r < outer) {
    r = Math.min(outer, r + 0.75 + (r - stage) * 0.09);
    rings.push(r);
  }
  return rings;
}

/** The ground as a polar grid, `segments` round. */
export function groundGeometry(relief: Relief, seed: number, segments = 192): BufferGeometry {
  const rings = groundRings(relief.stage, relief.water ? WATER_GROUND_RADIUS : GROUND_RADIUS);
  // The middle too at the ground's height (under water it is carved like the rest).
  const positions: number[] = [0, groundHeight(0, 0, relief, seed), 0];
  // Wet where the water laps: a band along its edge, wider at the sea's surf.
  const water = relief.water;
  const band = water ? (water.kind === 'sea' || water.kind === 'ocean' ? 4 : 1.4) : 0;
  const wet: number[] = [water && waterEdge(0, 0, { water, turn: relief.turn ?? 0, seed }) <= 0 ? 1 : 0];
  for (const r of rings) {
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      positions.push(x, groundHeight(x, z, relief, seed), z);
      if (water) {
        const e = waterEdge(x, z, { water, turn: relief.turn ?? 0, seed });
        const t = Math.min(1, Math.max(0, e / (band * (0.7 + 0.6 * fbm2(x * 0.3, z * 0.3, seed + 3, 2)))));
        wet.push(1 - t * t * (3 - 2 * t));
      }
    }
  }
  const index: number[] = [];
  const at = (ring: number, s: number) => 1 + ring * segments + (s % segments);
  // Wound to face up.
  for (let s = 0; s < segments; s++) index.push(0, at(0, s), at(0, s + 1));
  for (let ring = 0; ring + 1 < rings.length; ring++) {
    for (let s = 0; s < segments; s++) {
      const a = at(ring, s);
      const b = at(ring, s + 1);
      const c = at(ring + 1, s);
      const d = at(ring + 1, s + 1);
      index.push(a, c, b, b, c, d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  if (water) g.setAttribute('wet', new Float32BufferAttribute(wet, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** The ground's material: lit and shadowed like the studio floor, its colour painted from noise. */
export function groundMaterial(kind: GroundKind, seed: number, stage: number): MeshStandardMaterial {
  const look = GROUND_LOOKS[kind];
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.name = `akriti-set-ground-${kind}`;
  const defines: Record<string, string> = {};
  if (look.cracks) defines.SET_CRACKS = '';
  if (look.scuffs) defines.SET_SCUFFS = '';
  if (look.ripples) defines.SET_RIPPLES = '';
  if (look.blades) defines.SET_BLADES = '';
  if (look.litter) defines.SET_LITTER = '';
  if (look.slabs) defines.SET_SLABS = '';
  m.defines = defines;
  const uniforms = {
    uA: { value: new Color(look.a) },
    uB: { value: new Color(look.b) },
    uC: { value: new Color(look.c) },
    uMark: { value: new Color(look.mark) },
    uStage: { value: stage },
    uSeed: { value: (seed % 997) * 1.37 },
  };
  // Dry where the ground has no water.
  (m as unknown as { defaultAttributeValues: Record<string, number[]> }).defaultAttributeValues = { wet: [0] };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSetWorld;\nattribute float wet;\nvarying float vWet;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSetWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWet = wet;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSetWorld;
varying float vWet;
uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; uniform vec3 uMark;
uniform float uStage; uniform float uSeed;
${GLSL_NOISE}`,
      )
      .replace('#include <map_fragment>', GROUND_COLOUR);
  };
  return m;
}

/** The ground's colour, painted in the fragment shader. */
const GROUND_COLOUR = /* glsl */ `
{
  vec2 p = vSetWorld.xz + vec2(uSeed, uSeed * 0.7);
  float r = length(vSetWorld.xz);
  float big = sFbm(p * 0.09);
  float mid = sFbm(p * 0.5 + 3.1);
  float fine = sNoise(p * 7.0);
  vec3 col = mix(uA, uB, smoothstep(0.32, 0.68, big));
  col = mix(col, uC, smoothstep(0.52, 0.78, mid) * 0.7);
  col *= 0.9 + 0.2 * fine;
  float near = 1.0 - smoothstep(uStage, uStage + 10.0, r);
#ifdef SET_CRACKS
  vec2 cells = sCells(p * 1.2);
  float crack = 1.0 - smoothstep(0.0, 0.05, cells.y - cells.x);
  col = mix(col, uMark, crack * smoothstep(0.42, 0.62, mid) * 0.75);
#endif
#ifdef SET_SCUFFS
  // Scuffs: short drags of feet, each patch its own way (no long swirls).
  vec2 sc = p * 0.8;
  vec2 si = floor(sc);
  float ang = sHash(si + 11.0) * 6.2832;
  vec2 q = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * (fract(sc) - 0.5);
  float inCell = 1.0 - smoothstep(0.2, 0.45, length(fract(sc) - 0.5));
  float scuff = sNoise(q * vec2(2.0, 14.0) + si * 3.7) * inCell * step(0.35, sHash(si + 2.0));
  col = mix(col, uMark, smoothstep(0.5, 0.75, scuff) * (0.12 + 0.3 * near));
  vec2 g = p * 1.7;
  vec2 gi = floor(g);
  float h = sHash(gi + 7.3);
  vec2 d = fract(g) - 0.5 - (vec2(sHash(gi + 3.1), sHash(gi + 5.9)) - 0.5) * 0.5;
  float fa = h * 6.2832;
  d = mat2(cos(fa), -sin(fa), sin(fa), cos(fa)) * d;
  float print = 1.0 - smoothstep(0.05, 0.08, length(d * vec2(1.0, 0.42)));
  col = mix(col, uMark, print * step(0.78, h) * near * 0.22);
#endif
#ifdef SET_RIPPLES
  float rip = sin(dot(p, vec2(0.8, 0.6)) * 7.0 + sNoise(p * 0.6) * 6.0);
  col *= 0.95 + 0.05 * rip;
#endif
#ifdef SET_BLADES
  col = mix(col, uMark, smoothstep(0.62, 0.92, sNoise(p * vec2(15.0, 43.0))) * 0.35);
  col = mix(col, uC, smoothstep(0.6, 0.9, sNoise(p * vec2(31.0, 11.0) + 4.0)) * 0.25);
#endif
#ifdef SET_LITTER
  // Fallen leaves: a small oval in most cells, turned every way, some dry and pale, some dark.
  for (int k = 0; k < 2; k++) {
    vec2 lc = p * (3.2 + float(k) * 2.3) + float(k) * 17.0;
    vec2 li = floor(lc);
    float lh = sHash(li + 1.7);
    vec2 ld = fract(lc) - 0.5 - (vec2(sHash(li + 2.3), sHash(li + 4.1)) - 0.5) * 0.6;
    float la = lh * 6.2832;
    ld = mat2(cos(la), -sin(la), sin(la), cos(la)) * ld;
    float leaf = 1.0 - smoothstep(0.15, 0.19, length(ld * vec2(1.0, 2.4)));
    vec3 lcol = mix(uMark, uC, sHash(li + 9.0) * 0.8);
    col = mix(col, lcol, leaf * step(0.25, lh) * 0.75);
  }
#endif
#ifdef SET_SLABS
  // Paving: slabs 1.2 by 0.8 m in courses, each course set half a slab over, each slab its own shade, the joints dark.
  vec2 sp = vSetWorld.xz * vec2(1.0 / 1.2, 1.0 / 0.8);
  sp.x += 0.5 * mod(floor(sp.y), 2.0);
  vec2 cell = floor(sp);
  vec2 sf = fract(sp);
  float edge = min(min(sf.x, 1.0 - sf.x) * 1.2, min(sf.y, 1.0 - sf.y) * 0.8);
  float joint = 1.0 - smoothstep(0.004, 0.02, edge);
  float tone = sHash(cell + 3.3);
  col = mix(col, mix(uA, uB, tone), 0.6) * (0.94 + 0.1 * sHash(cell + 7.1));
  // A faint grain in each slab, running its own way.
  col = mix(col, uC, smoothstep(0.55, 0.85, sNoise((sf + cell * 1.7) * vec2(2.0, 9.0))) * 0.25);
  col = mix(col, uMark, joint * 0.75);
#endif
  // Darker where it is wet.
  col *= 1.0 - 0.38 * vWet;
  diffuseColor.rgb *= col;
}
`;

/** The ground's broad colour at a point (for the 3D model, which cannot carry the shader): its patches, without the fine marks. */
export function groundColourAt(x: number, z: number, kind: GroundKind, seed: number): Color {
  const look = GROUND_LOOKS[kind];
  const big = fbm2(x * 0.09 + 3, z * 0.09, seed + 40, 4);
  const mid = fbm2(x * 0.5 + 3.1, z * 0.5, seed + 41, 3);
  const t = Math.min(1, Math.max(0, (big - 0.32) / 0.36));
  const c = new Color(look.a).lerp(new Color(look.b), t * t * (3 - 2 * t));
  const u = Math.min(1, Math.max(0, (mid - 0.52) / 0.26));
  return c.lerp(new Color(look.c), u * u * (3 - 2 * u) * 0.7);
}
