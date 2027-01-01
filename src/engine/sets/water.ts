import { BufferGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3, type Mesh } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WATER_LOOKS, type WaterDef, type WaterKind } from '../../data/sets/waters';
import { fbm2, GLSL_NOISE, rng } from './noise';

/**
 * Water in a set (Phase 15.5): where it lies, the bed carved under it, its surface and what grows
 * in it. A river, a lake, the sea or an ocean, placed by the set's data and turned with its
 * backdrop. The surface is drawn at the water's level wherever the ground dips below it (the
 * ground hides it elsewhere): coloured by its depth, foaming at the shore, rippled, the sky in it
 * at a low angle, the sun glinting. An ocean's swells are frozen, as the wind is.
 */

const DEG = Math.PI / 180;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** How deep each water runs away from its shore (m), and over how far it deepens. */
const DEPTH: Record<WaterKind, number> = { river: 2.2, lake: 1.8, sea: 3.5, ocean: 3.5, moat: 2.6 };
/** The bank's slope up from the water (m of rise per m). */
const BANK = 0.35;
/** The height of an ocean's frozen swells at full waves (m). */
const SWELL = 0.32;

/** What a set's water needs of it: the water, the backdrop's turn (degrees), its seed. */
export interface WaterPlace {
  water: WaterDef;
  turn: number;
  seed: number;
}

const shelf = (w: WaterDef) => (w.kind === 'river' ? (w.width ?? 20) * 0.3 : w.kind === 'moat' ? (w.width ?? 6) * 0.2 : 9);

/**
 * How far a point is from the water's shore (m): negative in the water, positive on land. The
 * shore wanders a little, from the seed.
 */
export function waterEdge(x: number, z: number, p: WaterPlace): number {
  const w = p.water;
  const a = (w.at + p.turn) * DEG;
  const along = x * Math.sin(a) + z * Math.cos(a);
  const across = x * Math.cos(a) - z * Math.sin(a);
  switch (w.kind) {
    case 'river': {
      // Its near bank never closer than its distance: the river bends away from the stage, not into it.
      const width = (w.width ?? 20) * (0.85 + 0.3 * fbm2(across * 0.02 + 5, 1.3, p.seed + 71, 3));
      const bend = (w.width ?? 20) * 0.9 * Math.max(0, fbm2(across * 0.011 + 2, 4.7, p.seed + 41, 3) - 0.42);
      return Math.abs(along - (w.distance + bend + width / 2)) - width / 2;
    }
    case 'lake': {
      const r = (w.width ?? 30) / 2;
      const dx = along - (w.distance + r);
      const ang = Math.atan2(across, dx);
      const edge = r * (0.82 + 0.18 * fbm2(Math.cos(ang) * 1.6 + 3, Math.sin(ang) * 1.6 + 8, p.seed + 53, 3));
      return Math.hypot(dx, across * 0.9) - edge;
    }
    case 'sea':
      return w.distance + 5 * fbm2(across * 0.025 + 1, 2.2, p.seed + 17, 3) - along;
    case 'moat': {
      // Dug straight along its rampart, its ends squared off.
      const width = w.width ?? 6;
      return Math.max(Math.abs(along - (w.distance + width / 2)) - width / 2, Math.abs(across) - (w.length ?? 100) / 2);
    }
    case 'ocean':
      return w.distance > 0 ? w.distance * (0.9 + 0.2 * fbm2(Math.atan2(x, z) * 2 + 9, 1, p.seed + 29, 3)) - Math.hypot(x, z) : -Math.hypot(x, z) - 1;
  }
}

/**
 * The ground cut down by the water: a bed under it, deepening from the shore, banks sloping down
 * to it, and the land beside it lying low (a river's plain), so a rise does not hide it.
 */
export function carve(h: number, e: number, w: WaterDef): number {
  const lip = w.level - 0.04;
  if (e <= 0) return lip - DEPTH[w.kind] * smooth(0, shelf(w), -e);
  return Math.min(h * smooth(1, 16, e), lip + BANK * e);
}

// ---- The surface ------------------------------------------------------------------------------

/** Frozen swells (m) at a point: the sea's and the ocean's, calm at the shore and round the figures. */
function swell(x: number, z: number, e: number, w: WaterDef, stage: number): number {
  if (w.kind !== 'sea' && w.kind !== 'ocean') return 0;
  const amp = SWELL * w.waves * smooth(0, 8, -e) * (w.kind === 'ocean' ? smooth(stage * 0.5, stage * 1.8, Math.hypot(x, z)) : 1);
  if (amp <= 0) return 0;
  // Rollers a few metres apart, peaked at their crests (a wave is sharper on top than in its trough).
  const roll = (k: number, dx: number, dz: number, phase: number) => {
    const s = 0.5 + 0.5 * Math.sin((x * dx + z * dz) * k + phase);
    return s * s * 2 - 0.66;
  };
  return amp * (0.55 * roll(1.05, 0.8, 0.6, 1.1) + 0.3 * roll(1.6, -0.35, 0.94, 2.3) + 0.15 * roll(2.7, 0.95, -0.3, 0.4));
}

/** The rings of the surface: close near the stage, wider far off, out to the horizon for a sea. */
function surfaceRings(stage: number, outer: number): number[] {
  const rings = [stage * 0.5, stage];
  let r = stage;
  while (r < outer) {
    r = Math.min(outer, r + 0.6 + (r - stage) * 0.08);
    rings.push(r);
  }
  return rings;
}

/**
 * The water's surface as a polar grid at its level, only where there is water: each vertex
 * coloured by the depth under it, with how far it is from the shore (`shore`, for the foam) and
 * how high its swell rides (`crest`).
 */
export function waterGeometry(p: WaterPlace, stage: number, bedAt: (x: number, z: number) => number, light: boolean): BufferGeometry {
  const w = p.water;
  const look = WATER_LOOKS[w.look];
  const open = w.kind === 'sea' || w.kind === 'ocean';
  const rings = surfaceRings(stage, open ? 340 : 220);
  const segments = light ? 112 : 224;
  const positions: number[] = [];
  const colours: number[] = [];
  const shore: number[] = [];
  const crest: number[] = [];
  const shallow = new Color(look.shallow);
  const deep = new Color(look.deep);
  const c = new Color();
  const amp = Math.max(1e-3, SWELL * w.waves);
  const add = (x: number, z: number) => {
    const e = waterEdge(x, z, p);
    const s = swell(x, z, e, w, stage);
    positions.push(x, w.level + s, z);
    const depth = Math.hypot(x, z) > 95 ? 4 : w.level - bedAt(x, z);
    c.copy(shallow).lerp(deep, smooth(0.05, 2.4, depth));
    colours.push(c.r, c.g, c.b);
    shore.push(e);
    crest.push(s / amp);
  };
  add(0, 0);
  for (const r of rings) {
    for (let k = 0; k < segments; k++) {
      const a = (k / segments) * Math.PI * 2;
      add(Math.sin(a) * r, Math.cos(a) * r);
    }
  }
  const index: number[] = [];
  const at = (ring: number, k: number) => 1 + ring * segments + (k % segments);
  // Only the triangles over the water or its shore.
  const wet = (...v: number[]) => v.some((i) => shore[i]! < 1.5);
  for (let k = 0; k < segments; k++) if (wet(0, at(0, k), at(0, k + 1))) index.push(0, at(0, k), at(0, k + 1));
  for (let ring = 0; ring + 1 < rings.length; ring++) {
    for (let k = 0; k < segments; k++) {
      const a = at(ring, k);
      const b = at(ring, k + 1);
      const cc = at(ring + 1, k);
      const d = at(ring + 1, k + 1);
      if (wet(a, b, cc, d)) index.push(a, cc, b, b, cc, d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new Float32BufferAttribute(colours, 3));
  g.setAttribute('shore', new Float32BufferAttribute(shore, 1));
  g.setAttribute('crest', new Float32BufferAttribute(crest, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export interface WaterUniforms {
  uZenith: { value: Color };
  uHorizon: { value: Color };
  uFoam: { value: Color };
  /** How rippled the surface is. */
  uRipple: { value: number };
  /** Surf: foam in bands off a shore, on the swells' crests. */
  uSurf: { value: number };
  /** How much sky it shows. */
  uReflect: { value: number };
}

const VERTEX_HEAD = /* glsl */ `
attribute float shore;
attribute float crest;
varying float vShore;
varying float vCrest;
varying vec3 vWaterWorld;
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uFoam;
uniform float uRipple;
uniform float uSurf;
uniform float uReflect;
varying float vShore;
varying float vCrest;
varying vec3 vWaterWorld;
${GLSL_NOISE}
`;

// Foam at the shore's edge, broken by noise; in a sea, bands of surf off the shore; on an ocean, its crests.
const FOAM = /* glsl */ `
float akritiN = sFbm( vWaterWorld.xz * 0.55 );
float akritiFoam = 1.0 - smoothstep( 0.0, 0.25 + 0.9 * akritiN, -vShore );
akritiFoam += uSurf * smoothstep( 0.82, 0.97, sin( -vShore * 1.25 + akritiN * 4.0 ) ) * ( 1.0 - smoothstep( 1.0, 14.0, -vShore ) ) * smoothstep( 0.4, 0.7, sFbm( vWaterWorld.xz * 0.2 + 3.0 ) );
akritiFoam += uSurf * smoothstep( 0.5, 0.95, vCrest + ( akritiN - 0.5 ) * 0.6 );
akritiFoam = clamp( akritiFoam, 0.0, 1.0 ) * smoothstep( 0.25, 0.55, sNoise( vWaterWorld.xz * 3.1 ) + akritiN * 0.5 );
diffuseColor.rgb = mix( diffuseColor.rgb, uFoam, akritiFoam );
`;

// Ripples: the slope of a few crossing wavelets and fine noise, frozen, tipping the normal.
const RIPPLES = /* glsl */ `
{
  vec2 p = vWaterWorld.xz;
  vec2 g = vec2( 0.0 );
  g += 0.45 * vec2( 0.8, 0.6 ) * cos( dot( p, vec2( 0.8, 0.6 ) ) * 3.1 + 0.7 + sNoise( p * 0.4 ) * 3.0 );
  g += 0.35 * vec2( -0.5, 0.86 ) * cos( dot( p, vec2( -0.5, 0.86 ) ) * 5.3 + 2.1 + sNoise( p * 0.5 + 4.0 ) * 3.0 );
  g += 0.25 * vec2( 0.95, -0.3 ) * cos( dot( p, vec2( 0.95, -0.3 ) ) * 8.9 + 4.0 );
  g += 0.2 * vec2( 0.3, 0.95 ) * cos( dot( p, vec2( 0.3, 0.95 ) ) * 13.7 + 1.3 );
  g += ( vec2( sNoise( p * 4.0 + 3.1 ), sNoise( p * 4.0 + 7.7 ) ) - 0.5 ) * 0.5;
  normal = normalize( normal + ( viewMatrix * vec4( -g.x * uRipple, 0.0, -g.y * uRipple, 0.0 ) ).xyz );
}
`;

// The sky in the water: more of it the lower the angle (Fresnel), the horizon's colour at a graze.
const SKY = /* glsl */ `
{
  float c = clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
  float fres = pow( 1.0 - c, 5.0 );
  vec3 sky = mix( uZenith, uHorizon, pow( 1.0 - c, 1.5 ) );
  outgoingLight = mix( outgoingLight, sky, clamp( 0.04 + 0.85 * fres, 0.0, 0.8 ) * uReflect * ( 1.0 - akritiFoam ) );
}
`;

/** The water's material, lit as the ground is; its sky colours and surf in `userData.uniforms`. */
export function waterMaterial(w: WaterDef): MeshStandardMaterial {
  const look = WATER_LOOKS[w.look];
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: look.roughness, metalness: 0 });
  m.name = 'set-water';
  const uniforms: WaterUniforms = {
    uZenith: { value: new Color('#3370c0') },
    uHorizon: { value: new Color('#cadbea') },
    uFoam: { value: new Color(look.foam) },
    uRipple: { value: ({ river: 0.05, lake: 0.03, sea: 0.09, ocean: 0.06, moat: 0.025 } satisfies Record<WaterKind, number>)[w.kind] + 0.14 * w.waves },
    uSurf: { value: w.kind === 'sea' ? 0.9 : w.kind === 'ocean' ? 0.6 + 0.4 * w.waves : 0 },
    uReflect: { value: look.reflect },
  };
  m.userData.uniforms = uniforms;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShore = shore;\nvCrest = crest;\nvWaterWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FOAM}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${RIPPLES}`)
      .replace('#include <opaque_fragment>', `${SKY}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'akriti-water';
  return m;
}

// ---- What grows in it -------------------------------------------------------------------------

export interface Floating {
  x: number;
  z: number;
  y: number;
  turn: number;
  size: number;
  shade: number;
  /** 0 a pad, 1 a flower open, 2 a bud. */
  kind: 0 | 1 | 2;
}

export interface WaterPlan {
  lotus: Floating[];
  reeds: Floating[];
}

const clearOf = (x: number, z: number, avoid: readonly (readonly [number, number])[], r: number) => avoid.every(([ax, az]) => (x - ax) ** 2 + (z - az) ** 2 > r * r);

/** A point in the water or along its bank, `e` (m from the shore) within [lo, hi]; null if none is found. */
function findSpot(p: WaterPlace, rand: () => number, lo: number, hi: number, reach: number, near: number): [number, number] | null {
  for (let tries = 0; tries < 400; tries++) {
    const r = near + Math.sqrt(rand()) * (reach - near);
    const a = rand() * Math.PI * 2;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    const e = waterEdge(x, z, p);
    if (e >= lo && e <= hi) return [x, z];
  }
  return null;
}

/**
 * Where the lotuses float (in colonies in the shallows: pads, flowers open, buds on their stems)
 * and the reeds stand (along the banks), from the seed; `avoid`: where figures stand.
 */
export function waterPlan(p: WaterPlace, stage: number, groundAt: (x: number, z: number) => number, light: boolean, avoid: readonly (readonly [number, number])[]): WaterPlan {
  const w = p.water;
  const rand = rng(p.seed * 13 + 5);
  const share = light ? 0.4 : 1;
  const reach = w.kind === 'sea' || w.kind === 'ocean' ? 40 : 60;
  const plan: WaterPlan = { lotus: [], reeds: [] };
  const lotus = Math.round((w.lotus ?? 0) * share);
  const colonies = Math.max(1, Math.round(lotus / 28));
  for (let c = 0; c < colonies && lotus > 0; c++) {
    const centre = findSpot(p, rand, -shelf(w) * 0.9, -1.2, reach, stage);
    if (!centre) break;
    const spread = 1.5 + rand() * 3;
    for (let i = 0; i < Math.round(lotus / colonies); i++) {
      // Gaussian round the colony's heart.
      const rr = spread * Math.sqrt(-2 * Math.log(1 - rand() * 0.999));
      const a = rand() * Math.PI * 2;
      const x = centre[0] + Math.sin(a) * rr;
      const z = centre[1] + Math.cos(a) * rr;
      if (waterEdge(x, z, p) > -0.4 || !clearOf(x, z, avoid, 1)) continue;
      const roll = rand();
      const kind: 0 | 1 | 2 = roll < 0.8 ? 0 : roll < 0.92 ? 1 : 2;
      plan.lotus.push({ x, z, y: w.level, turn: rand() * Math.PI * 2, size: kind === 0 ? 0.2 + rand() * 0.22 : 0.85 + rand() * 0.35, shade: rand(), kind });
    }
  }
  const reeds = Math.round((w.reeds ?? 0) * share);
  for (let i = 0; i < reeds; i++) {
    const spot = findSpot(p, rand, -0.9, 1.4, reach, stage + 1);
    if (!spot || !clearOf(spot[0], spot[1], avoid, 1.5)) continue;
    const y = Math.max(w.level, groundAt(spot[0], spot[1])) - 0.03;
    plan.reeds.push({ x: spot[0], z: spot[1], y, turn: rand() * Math.PI * 2, size: 0.7 + rand() * 0.6, shade: rand(), kind: 0 });
  }
  return plan;
}

const paint = (g: BufferGeometry, colour: (y: number, r: number) => Color): BufferGeometry => {
  const pos = g.getAttribute('position');
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const c = colour(pos.getY(i), Math.hypot(pos.getX(i), pos.getZ(i)));
    out.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new Float32BufferAttribute(out, 3));
  if (g.getAttribute('uv')) g.deleteAttribute('uv');
  return g;
};

/** A lotus pad, a metre across at size 1 (scaled down): round, notched to its heart, its rim turned up a little. */
function padGeometry(): BufferGeometry {
  const g = new CircleGeometry(0.5, 22, 0.18, Math.PI * 2 - 0.36).rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i));
    pos.setY(i, 0.012 + 0.09 * r * r * r);
  }
  g.computeVertexNormals();
  const heart = new Color('#2f4d22');
  const rim = new Color('#5d7a35');
  return paint(g, (_y, r) => heart.clone().lerp(rim, Math.min(1, r * 2)));
}

/**
 * A petal: a pointed oval along +Z, its midline curving up from near level at its foot to `lift`
 * radians at its tip (a cup), its sides raised a little (cupped across).
 */
function petal(length: number, width: number, lift: number): BufferGeometry {
  const rows = 6;
  const positions: number[] = [];
  const index: number[] = [];
  let y = 0;
  let z = 0;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    if (j > 0) {
      const angle = 0.25 + lift * t;
      y += Math.sin(angle) * (length / rows);
      z += Math.cos(angle) * (length / rows);
    }
    const half = width * Math.sin(Math.PI * (0.08 + 0.92 * t)) * (1 - 0.3 * t);
    for (const s of [-1, 0, 1]) positions.push(s * half, y + Math.abs(s) * half * 0.35, z);
  }
  for (let j = 0; j < rows; j++) {
    for (let s = 0; s < 2; s++) {
      const a = j * 3 + s;
      index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A lotus in flower, about 20 cm across on a stem, its seed head gold in the middle. */
function flowerGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const foot = new Color('#fbe9ec');
  const tip = new Color('#d9577a');
  const rings: [number, number, number, number][] = [
    [9, 0.1, 0.045, 1.0],
    [8, 0.085, 0.04, 1.25],
    [6, 0.065, 0.032, 1.45],
  ];
  rings.forEach(([n, len, wid, lift], ring) => {
    for (let k = 0; k < n; k++) {
      const p = petal(len, wid, lift);
      paint(p, (y) => foot.clone().lerp(tip, Math.min(1, Math.max(0, y / len)) ** 1.3));
      p.rotateY((k / n) * Math.PI * 2 + ring * 0.35);
      parts.push(p.translate(0, 0.3 + ring * 0.006, 0));
    }
  });
  parts.push(paint(new CylinderGeometry(0.022, 0.016, 0.02, 10).translate(0, 0.31, 0), () => new Color('#d8b640')));
  parts.push(paint(new CylinderGeometry(0.004, 0.005, 0.3, 5).translate(0, 0.15, 0), () => new Color('#4d6a2c')));
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!;
}

/** A lotus bud on its stem, closed, pink at its point. */
function budGeometry(): BufferGeometry {
  const bud = new SphereGeometry(0.035, 10, 8).scale(1, 1.7, 1);
  const pos = bud.getAttribute('position');
  // Drawn to a point at its top.
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > 0) {
      const k = 1 - 0.6 * (y / 0.06);
      pos.setX(i, pos.getX(i) * k);
      pos.setZ(i, pos.getZ(i) * k);
    }
  }
  bud.computeVertexNormals();
  const foot = new Color('#c9dca6');
  const tip = new Color('#d14f72');
  paint(bud, (y) => foot.clone().lerp(tip, Math.min(1, Math.max(0, (y + 0.02) / 0.08))));
  const stem = paint(new CylinderGeometry(0.004, 0.005, 0.45, 5).translate(0, 0.225, 0), () => new Color('#4d6a2c'));
  return mergeGeometries([bud.translate(0, 0.49, 0).toNonIndexed(), stem.toNonIndexed()])!;
}

/** A clump of reeds, about 1.3 m at size 1: tapering blades bowing out, green with straw tips. */
function reedGeometry(): BufferGeometry {
  const rand = rng(91);
  const positions: number[] = [];
  const colours: number[] = [];
  const index: number[] = [];
  const base = new Color('#4b5f2c');
  const tip = new Color('#b3a468');
  for (let b = 0; b < 16; b++) {
    const a = rand() * Math.PI * 2;
    const h = 0.8 + rand() * 0.7;
    const bow = 0.15 + rand() * 0.35;
    const w = 0.012 + rand() * 0.01;
    const ox = Math.sin(a) * rand() * 0.12;
    const oz = Math.cos(a) * rand() * 0.12;
    const start = positions.length / 3;
    for (let j = 0; j <= 5; j++) {
      const t = j / 5;
      const out = bow * t * t;
      const x = ox + Math.sin(a) * out;
      const z = oz + Math.cos(a) * out;
      const half = w * (1 - t);
      positions.push(x - Math.cos(a) * half, h * t, z + Math.sin(a) * half, x + Math.cos(a) * half, h * t, z - Math.sin(a) * half);
      const c = base.clone().lerp(tip, t * t * (0.5 + rand() * 0.5));
      colours.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
    for (let j = 0; j < 5; j++) {
      const v = start + j * 2;
      index.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new Float32BufferAttribute(colours, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export interface WaterMeshes {
  meshes: (Mesh | InstancedMesh)[];
  dispose(): void;
}

/** What grows in the water as a few instanced draws: pads, flowers, buds, reeds. */
export function waterLifeMeshes(plan: WaterPlan): WaterMeshes {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0, side: DoubleSide });
  const meshes: InstancedMesh[] = [];
  const geometries: BufferGeometry[] = [];
  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const tint = new Color();
  const add = (label: string, geometry: BufferGeometry, items: Floating[]) => {
    geometries.push(geometry);
    if (!items.length) return;
    const mesh = new InstancedMesh(geometry, material, items.length);
    items.forEach((it, i) => {
      m.compose(new Vector3(it.x, it.y, it.z), q.setFromAxisAngle(up, it.turn), new Vector3(it.size, it.size, it.size));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, tint.setScalar(0.82 + 0.3 * it.shade));
    });
    mesh.name = 'akriti-set-water-life';
    mesh.userData.label = label;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.raycast = () => null;
    meshes.push(mesh);
  };
  add('Lotus pads', padGeometry(), plan.lotus.filter((l) => l.kind === 0));
  add('Lotus flowers', flowerGeometry(), plan.lotus.filter((l) => l.kind === 1));
  add('Lotus buds', budGeometry(), plan.lotus.filter((l) => l.kind === 2));
  add('Reeds', reedGeometry(), plan.reeds);
  return {
    meshes,
    dispose() {
      for (const g of geometries) g.dispose();
      material.dispose();
    },
  };
}
