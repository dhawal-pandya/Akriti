import { Color, type Material, type MeshStandardMaterial } from 'three';

/**
 * A short coat's texture, drawn in the shader (Phase 14): the hair lies in
 * one direction (back along the body, down the legs), so the surface is
 * finely streaked along that flow. The streaks bend the light a little
 * (a bump taken from the shader's own derivatives, so nothing is
 * downloaded), and fade out where they would be finer than a pixel, so the
 * coat does not shimmer at a distance. A coarser, faint mottling keeps the
 * colour from looking painted on.
 *
 * It reads the vertices' rest positions (the skin's own space), so the
 * streaks stay on the skin as the creature moves.
 */

const VERTEX_DECL = 'varying vec3 akritiCoatPos;\n';
const LIE_VERTEX_DECL = 'attribute vec3 akritiLie;\nvarying vec3 akritiCoatLie;\n';
const SCALE_VERTEX_DECL = 'attribute vec3 akritiScale;\nvarying vec3 akritiScaleUv;\n';
const MARK_VERTEX_DECL = 'attribute vec3 akritiMark;\nvarying vec3 akritiMarkUv;\n';
const FRAGMENT_DECL = /* glsl */ `
varying vec3 akritiCoatPos;
#ifdef AKRITI_LIE
varying vec3 akritiCoatLie;
#endif
uniform float akritiCoatBump;
uniform float akritiLegTop;
float akritiHash( vec3 p ) {
  p = fract( p * 0.3183099 + 0.1 );
  p *= 17.0;
  return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}
float akritiNoise( vec3 x ) {
  vec3 i = floor( x );
  vec3 f = fract( x );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( akritiHash( i ), akritiHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( akritiHash( i + vec3( 0, 1, 0 ) ), akritiHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( akritiHash( i + vec3( 0, 0, 1 ) ), akritiHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( akritiHash( i + vec3( 0, 1, 1 ) ), akritiHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
// The way the hair lies: back along the body, down the legs (or, given per vertex, also along a tail or a trunk).
vec3 akritiFlow( vec3 p ) {
#ifdef AKRITI_LIE
  return normalize( akritiCoatLie );
#endif
  float leg = smoothstep( akritiLegTop, akritiLegTop - 0.2 * max( 1.0, akritiLegTop ), p.y );
  return normalize( mix( vec3( 0.0, -0.35, -1.0 ), vec3( 0.0, -1.0, 0.0 ), leg ) );
}
#ifdef AKRITI_SCALES
varying vec3 akritiScaleUv;
// A serpent's scales (Phase 16), from where a point lies on the body: x along it (in scales, towards the tail),
// y round it (in rows), z how far it is the belly. On the back, overlapping scales in rows offset by half,
// each a rounded diamond whose free rear edge stands proud over the next; on the belly, broad plates across it.
// edge: 1 in the seams between scales (darker), 0 on a scale.
float akritiScaleHeight( vec3 s, out float edge ) {
  float row = floor( s.y );
  vec2 f = fract( vec2( s.x + 0.5 * mod( row, 2.0 ), s.y ) ) - 0.5;
  float d = abs( f.x ) * 0.95 + abs( f.y ) * 1.05;
  float on = 1.0 - smoothstep( 0.36, 0.5, d );
  float back = on * ( 0.45 + 0.55 * ( f.x + 0.5 ) );
  float g = fract( s.x * 0.85 );
  float plate = smoothstep( 0.0, 0.8, g ) * ( 1.0 - smoothstep( 0.9, 1.0, g ) );
  edge = mix( 1.0 - on, 1.0 - smoothstep( 0.0, 0.06, g ) * ( 1.0 - smoothstep( 0.94, 1.0, g ) ), s.z );
  return mix( back, plate, s.z );
}
float akritiScaleTint( vec3 s ) {
  float row = floor( s.y );
  vec2 cell = floor( vec2( s.x + 0.5 * mod( row, 2.0 ), s.y ) );
  return akritiHash( vec3( cell, 3.7 ) );
}
#define AKRITI_FINE 1.0
float akritiStreaks( vec3 p ) {
  float e;
  return akritiScaleHeight( akritiScaleUv, e );
}
#ifdef AKRITI_MARK
varying vec3 akritiMarkUv;
uniform vec3 akritiMarkPale;
uniform vec3 akritiMarkRing;
// A cobra's spectacles on the back of its hood, drawn here so they are sharp however near: two eyes, each a dark
// spot in a pale ring edged with dark, joined behind by a pale curve edged with dark. m: along the hood (0 at the
// head, 1 at its end), across it (-1 to 1). Returns how pale, how dark.
vec2 akritiSpectacles( vec2 m ) {
  float d = length( vec2( ( m.x - 0.5 ) * 2.2, abs( m.y ) - 0.38 ) );
  float ring = abs( d - 0.2 );
  float curve = abs( m.x - ( 0.66 - 0.35 * m.y * m.y ) ) * 2.2 + max( 0.0, abs( m.y ) - 0.4 ) * 3.0;
  float line = min( ring, curve );
  float fw = max( fwidth( m.x ) * 2.2 + fwidth( m.y ), 1e-4 );
  float pale = 1.0 - smoothstep( 0.05 - fw, 0.05 + fw, line );
  float dark = max( 1.0 - smoothstep( 0.085 - fw, 0.085 + fw, line ), 1.0 - smoothstep( 0.1 - fw, 0.1 + fw, d ) );
  return vec2( pale, dark );
}
#endif
#elif defined( AKRITI_HIDE )
// A hide's creases: across the lie (rings round the legs, the trunk), broken up, over a finer net of cracks.
#define AKRITI_FINE 60.0
float akritiStreaks( vec3 p ) {
  vec3 f = akritiFlow( p );
  vec3 a = normalize( cross( f, abs( f.y ) > 0.9 ? vec3( 1, 0, 0 ) : vec3( 0, 1, 0 ) ) );
  vec3 b = cross( f, a );
  vec3 q = vec3( dot( p, f ) * 55.0, dot( p, a ) * 9.0, dot( p, b ) * 9.0 );
  float ridge = 1.0 - abs( akritiNoise( q ) * 2.0 - 1.0 );
  float net = 1.0 - abs( akritiNoise( p * 60.0 ) * 2.0 - 1.0 );
  return ridge * ridge * 0.7 + net * net * 0.3;
}
#else
// Streaks: long along the flow, fine across it.
#define AKRITI_FINE 380.0
float akritiStreaks( vec3 p ) {
  vec3 f = akritiFlow( p );
  vec3 a = normalize( cross( f, abs( f.y ) > 0.9 ? vec3( 1, 0, 0 ) : vec3( 0, 1, 0 ) ) );
  vec3 b = cross( f, a );
  vec3 q = vec3( dot( p, f ) * 70.0, dot( p, a ) * 380.0, dot( p, b ) * 380.0 );
  return akritiNoise( q ) * 0.65 + akritiNoise( q * 2.1 + 7.0 ) * 0.35;
}
#endif
vec3 akritiPerturb( vec3 pos, vec3 n, vec2 dh, float face ) {
  vec3 sx = normalize( dFdx( pos ) );
  vec3 sy = normalize( dFdy( pos ) );
  vec3 r1 = cross( sy, n );
  vec3 r2 = cross( n, sx );
  float det = dot( sx, r1 ) * face;
  vec3 grad = sign( det ) * ( dh.x * r1 + dh.y * r2 );
  return normalize( abs( det ) * n - grad );
}
`;

const NORMAL_PATCH = /* glsl */ `
{
  // Fades out once a streak is finer than a couple of pixels.
#ifdef AKRITI_SCALES
  float akritiFine = length( fwidth( akritiScaleUv.xy ) ) * 0.55;
#else
  float akritiFine = length( fwidth( akritiCoatPos ) ) * AKRITI_FINE;
#endif
  float akritiFade = 1.0 - smoothstep( 0.25, 0.9, akritiFine );
  if ( akritiFade > 0.0 ) {
    // The streaks' height (m), and its slope across the screen in metres, not pixels.
    float h = akritiStreaks( akritiCoatPos ) * akritiCoatBump * akritiFade;
    vec2 slope = vec2( dFdx( h ) / max( length( dFdx( vViewPosition ) ), 1e-6 ), dFdy( h ) / max( length( dFdy( vViewPosition ) ), 1e-6 ) );
    normal = akritiPerturb( - vViewPosition, normal, slope, faceDirection );
  }
}
`;

const COLOUR_PATCH = /* glsl */ `
#ifdef AKRITI_MARK
{
  vec2 akritiSpec = akritiSpectacles( akritiMarkUv.xy ) * akritiMarkUv.z;
  diffuseColor.rgb = mix( mix( diffuseColor.rgb, akritiMarkRing, akritiSpec.y ), akritiMarkPale, akritiSpec.x );
}
#endif
#ifdef AKRITI_SCALES
{
  // Each scale a shade lighter or darker than the next, the seams between them darker, fading with distance like the bump.
  float akritiEdge;
  akritiScaleHeight( akritiScaleUv, akritiEdge );
  float akritiNear = 1.0 - smoothstep( 0.25, 0.9, length( fwidth( akritiScaleUv.xy ) ) * 0.55 );
  diffuseColor.rgb *= 1.0 - akritiNear * ( 0.28 * akritiEdge - 0.07 * ( akritiScaleTint( akritiScaleUv ) - 0.5 ) );
}
#else
diffuseColor.rgb *= 0.93 + 0.12 * akritiNoise( akritiCoatPos * 24.0 ) + 0.04 * akritiNoise( akritiCoatPos * 90.0 );
#endif
`;

const coated = new WeakSet<Material>();

/** A coat's texture: hair (streaks along its lie), a hide (creases across it) or scales (a serpent's, from an `akritiScale` attribute); its depth (m); where the legs begin (m up, the lie turning down them). */
export interface CoatTexture {
  kind: 'hair' | 'hide' | 'scales';
  bump: number;
  legTop: number;
  /** A mark drawn from an `akritiMark` attribute (a cobra's spectacles), its colours in the material's `userData.akritiMark`. */
  mark?: boolean;
}

const HORSE_HAIR: CoatTexture = { kind: 'hair', bump: 0.00012, legTop: 0.95 };

/** The lie of the hair at a rest point, as the shader has it without a per-vertex lie: back along the body, down the legs. */
export function defaultLie(y: number, legTop: number): [number, number, number] {
  const e0 = legTop;
  const e1 = legTop - 0.2 * Math.max(1, legTop);
  const t = Math.max(0, Math.min(1, (y - e0) / (e1 - e0)));
  const leg = t * t * (3 - 2 * t);
  const v: [number, number, number] = [0, -0.35 + (-1 + 0.35) * leg, -1 + leg];
  const n = Math.hypot(...v);
  return [v[0] / n, v[1] / n, v[2] / n];
}

/**
 * Gives a material the coat's streaks (or a hide's creases) and mottling
 * (once). With `lie`, its geometry gives the hair's lie per vertex (an
 * `akritiLie` attribute, in rest space): along a tail, down a trunk.
 */
export function withCoatShading<M extends MeshStandardMaterial>(m: M, texture: CoatTexture = HORSE_HAIR, lie = false): M {
  if (coated.has(m)) return m;
  coated.add(m);
  const before = m.onBeforeCompile;
  const beforeKey = m.customProgramCacheKey();
  const uniform = { value: texture.bump };
  const legTop = { value: texture.legTop };
  const scales = texture.kind === 'scales';
  const mark = scales && !!texture.mark;
  const markPale = { value: new Color('#ffffff') };
  const markRing = { value: new Color('#000000') };
  if (mark) m.userData.akritiMark = { pale: markPale.value, ring: markRing.value };
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    shader.uniforms.akritiCoatBump = uniform;
    shader.uniforms.akritiLegTop = legTop;
    if (mark) {
      shader.uniforms.akritiMarkPale = markPale;
      shader.uniforms.akritiMarkRing = markRing;
    }
    shader.vertexShader =
      VERTEX_DECL +
      (lie ? LIE_VERTEX_DECL : '') +
      (scales ? SCALE_VERTEX_DECL : '') +
      (mark ? MARK_VERTEX_DECL : '') +
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nakritiCoatPos = position;${lie ? '\nakritiCoatLie = akritiLie;' : ''}${scales ? '\nakritiScaleUv = akritiScale;' : ''}${mark ? '\nakritiMarkUv = akritiMark;' : ''}`);
    shader.fragmentShader = ((texture.kind === 'hide' ? '#define AKRITI_HIDE\n' : '') + (scales ? '#define AKRITI_SCALES\n' : '') + (mark ? '#define AKRITI_MARK\n' : '') + (lie ? '#define AKRITI_LIE\n' : '') + FRAGMENT_DECL + shader.fragmentShader)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL_PATCH}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOUR_PATCH}`);
  };
  m.customProgramCacheKey = () => `${beforeKey}|akriti-coat-${texture.kind}${lie ? '-lie' : ''}${mark ? '-mark' : ''}`;
  m.needsUpdate = true;
  return m;
}
