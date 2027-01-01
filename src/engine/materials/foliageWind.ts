import { Float32BufferAttribute, MathUtils, Vector3, type BufferGeometry, type MeshStandardMaterial } from 'three';
import type { Wind } from '../../types/figure';

/**
 * Wind in the leaves (Phase 15.5): the scene's wind, a frozen moment like the hair's and the
 * cloth's, leans trees and bushes downwind and ruffles their leaves, the windward leaves turned
 * over to show their paler undersides.
 *
 * Each vertex of a tree or bush carries how far it may move (`windSway`: its lean in metres at
 * full wind, growing with its height above the foot, and its leaf's flutter). A small patch to the
 * material moves it by the scene's wind as it is drawn, so the forest's trees, drawn many times
 * over, lean each in the world's wind whichever way they are turned. The model export moves the
 * vertices the same way ({@link windShift}), so a downloaded model leans as shown.
 */

export const SWAY_ATTRIBUTE = 'windSway';

/** The scene's wind in the world (its direction times its strength, 1 a gale): one for every swaying material. */
export const SCENE_WIND = { value: new Vector3() };

/** Sets the scene's wind; true if it changed. */
export function setSceneWind(wind: Wind | null | undefined): boolean {
  const a = MathUtils.degToRad(wind?.direction ?? 0);
  const s = wind?.strength ?? 0;
  const next = new Vector3(Math.sin(a) * s, 0, Math.cos(a) * s);
  if (next.distanceToSquared(SCENE_WIND.value) < 1e-10) return false;
  SCENE_WIND.value.copy(next);
  return true;
}

export interface Sway {
  /** Where the sway starts (m, along +Y in the geometry's own space): nothing below it moves. */
  foot: number;
  /** The height its top stands at: the lean grows with the square of the height between. */
  top: number;
  /** How far the top leans at full wind (m). */
  lean: number;
  /** How far a leaf flutters at full wind (m): 0 for wood. */
  flutter?: number;
}

/** Gives a geometry its sway, from each vertex's height. */
export function swayFromHeight<G extends BufferGeometry>(g: G, sway: Sway): G {
  const pos = g.getAttribute('position');
  if (!pos) return g;
  const out = new Float32Array(pos.count * 2);
  const span = Math.max(1e-3, sway.top - sway.foot);
  for (let i = 0; i < pos.count; i++) {
    const u = MathUtils.clamp((pos.getY(i) - sway.foot) / span, 0, 1);
    out[i * 2] = sway.lean * u * u;
    // Leaves flutter everywhere, less near the ground where the wind is slower.
    out[i * 2 + 1] = (sway.flutter ?? 0) * (0.35 + 0.65 * u);
  }
  g.setAttribute(SWAY_ATTRIBUTE, new Float32BufferAttribute(out, 2));
  return g;
}

// The ruffle: smooth, the same in the shader and here, from the vertex's own position.
const ruffleA = (x: number, y: number, z: number) => Math.sin(x * 5.3 + y * 3.1 + z * 1.7) * Math.cos(z * 4.7 - y * 2.3 + x * 0.9);
const ruffleB = (x: number, y: number, z: number) => Math.sin(y * 6.1 + z * 2.9 - x * 3.7);

/**
 * How far the wind moves a vertex, in the world: `local` its position in its own geometry (for
 * its ruffle), `lean` and `flutter` its sway, `wind` the scene's wind. As the shader moves it.
 */
export function windShift(local: Vector3, lean: number, flutter: number, wind: Vector3, out: Vector3): Vector3 {
  const s = Math.hypot(wind.x, wind.z);
  out.set(0, 0, 0);
  if (s < 1e-6 || (lean <= 0 && flutter <= 0)) return out;
  const dx = wind.x / s;
  const dz = wind.z / s;
  const a = ruffleA(local.x, local.y, local.z);
  const b = ruffleB(local.x, local.y, local.z);
  const along = lean * s + flutter * s * (0.55 + 0.45 * a);
  const across = flutter * s * 0.5 * b;
  out.set(dx * along - dz * across, flutter * s * 0.3 * (a + 0.3), dz * along + dx * across);
  return out;
}

const VERTEX_HEAD = /* glsl */ `
attribute vec2 windSway;
uniform vec3 uSceneWind;
varying float vAkritiFlip;
`;

const VERTEX_BODY = /* glsl */ `
vAkritiFlip = 0.0;
{
  float akritiS = length( uSceneWind.xz );
  if ( akritiS > 1e-6 && ( windSway.x > 0.0 || windSway.y > 0.0 ) ) {
    vec2 akritiD = uSceneWind.xz / akritiS;
    vec3 p = position;
    float akritiA = sin( p.x * 5.3 + p.y * 3.1 + p.z * 1.7 ) * cos( p.z * 4.7 - p.y * 2.3 + p.x * 0.9 );
    float akritiB = sin( p.y * 6.1 + p.z * 2.9 - p.x * 3.7 );
    float akritiAlong = windSway.x * akritiS + windSway.y * akritiS * ( 0.55 + 0.45 * akritiA );
    float akritiAcross = windSway.y * akritiS * 0.5 * akritiB;
    vec3 akritiShift = vec3( akritiD.x * akritiAlong - akritiD.y * akritiAcross, windSway.y * akritiS * 0.3 * ( akritiA + 0.3 ), akritiD.y * akritiAlong + akritiD.x * akritiAcross );
    mat3 akritiM = mat3( modelMatrix );
    #ifdef USE_INSTANCING
    akritiM = akritiM * mat3( instanceMatrix );
    #endif
    transformed += inverse( akritiM ) * akritiShift;
    // Some leaves turned over by the wind, more in a stronger wind.
    vAkritiFlip = windSway.y > 0.0 ? smoothstep( 0.1, 0.9, akritiA * 0.5 + 0.5 ) * min( 1.0, akritiS * 1.6 ) : 0.0;
  }
}
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform vec3 uSceneWind;
varying float vAkritiFlip;
`;

// The leaves facing into the wind, turned over, show their undersides: paler and greyer.
const FRAGMENT_BODY = /* glsl */ `
if ( vAkritiFlip > 0.0 ) {
  vec3 akritiW = normalize( ( viewMatrix * vec4( uSceneWind, 0.0 ) ).xyz );
  float akritiWindward = smoothstep( -0.2, 0.7, dot( normalize( vNormal ), -akritiW ) );
  vec3 akritiGrey = vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) );
  vec3 akritiUnder = mix( diffuseColor.rgb, akritiGrey, 0.35 ) * 1.5 + 0.02;
  diffuseColor.rgb = mix( diffuseColor.rgb, akritiUnder, 0.6 * vAkritiFlip * akritiWindward );
}
`;

/**
 * Makes a material sway with the scene's wind (keeping any patch it already has). `leaves`: its
 * leaves turn over on the windward side. Geometry without a sway stays still.
 */
export function windSway<T extends MeshStandardMaterial>(material: T, leaves = false): T {
  const before = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    shader.uniforms.uSceneWind = SCENE_WIND;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_BODY}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`);
    if (leaves) shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${FRAGMENT_BODY}`);
  };
  material.customProgramCacheKey = () => `${key()}|akriti-wind${leaves ? '-leaves' : ''}`;
  // Where a geometry has no sway, it stands still (not whatever the attribute's slot last held).
  (material as unknown as { defaultAttributeValues: Record<string, number[]> }).defaultAttributeValues = {
    ...((material as unknown as { defaultAttributeValues?: Record<string, number[]> }).defaultAttributeValues ?? {}),
    [SWAY_ATTRIBUTE]: [0, 0],
  };
  return material;
}
