import { BackSide, Color, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { HOURS, sunDirection } from '../../data/sets/hours';
import type { SceneSet } from '../../types/set';
import { GLSL_NOISE } from './noise';

/**
 * The sky (Phase 15): a dome round the camera, painted in its shader from the
 * hour — its colour from the zenith down to the haze at the horizon, the sun
 * (or moon) where the key light comes from, clouds in long brushed streaks
 * lit from the sun's side, and stars at night. It is drawn first, behind everything.
 */

export const SKY_RADIUS = 250;

export function skyGeometry(): SphereGeometry {
  return new SphereGeometry(1, 48, 24);
}

function skyUniforms() {
  return {
    uZenith: { value: new Color() },
    uHorizon: { value: new Color() },
    uSunDir: { value: new Vector3(0, 1, 0) },
    uGlow: { value: new Color() },
    uDisc: { value: new Color() },
    uCloudLit: { value: new Color() },
    uCloudShade: { value: new Color() },
    uClouds: { value: 0 },
    uStars: { value: 0 },
    uSunSize: { value: 0.02 },
    uSeed: { value: 0 },
    uMoon: { value: 0 },
  };
}
type SkyUniforms = ReturnType<typeof skyUniforms>;

export function skyMaterial(): ShaderMaterial {
  const m = new ShaderMaterial({
    name: 'akriti-set-sky',
    side: BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: skyUniforms(),
    vertexShader: /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + position * ${SKY_RADIUS.toFixed(1)}, 1.0);
}`,
    fragmentShader: /* glsl */ `
varying vec3 vDir;
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunDir; uniform vec3 uGlow; uniform vec3 uDisc;
uniform vec3 uCloudLit; uniform vec3 uCloudShade;
uniform float uClouds; uniform float uStars; uniform float uSunSize; uniform float uSeed; uniform float uMoon;
${GLSL_NOISE}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float up = pow(clamp(h, 0.0, 1.0), 0.38);
  vec3 col = mix(uHorizon, uZenith, up);
  float cosA = dot(d, uSunDir);
  float glow = pow(max(cosA, 0.0), 5.0) * 0.45 + pow(max(cosA, 0.0), 40.0) * 0.35;
  col = mix(col, uGlow, clamp(glow * (1.0 - up * 0.5), 0.0, 1.0));
  // Rays when the sun is low: streaks fanning out from it through the air (not from the moon).
  float low = (1.0 - smoothstep(0.05, 0.3, uSunDir.y)) * (1.0 - uMoon);
  if (low > 0.0 && cosA > 0.0) {
    vec3 t1 = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0)) + vec3(1e-4));
    vec3 t2 = cross(t1, uSunDir);
    float ang = atan(dot(d, t1), dot(d, t2));
    float streak = smoothstep(0.45, 0.95, sNoise(vec2(ang * 9.0, uSeed)) * 0.6 + sNoise(vec2(ang * 23.0, uSeed + 7.0)) * 0.4);
    col += uGlow * streak * low * pow(cosA, 6.0) * 0.22 * smoothstep(-0.02, 0.1, h);
  }
  // The stars, then the sun or moon; the clouds pass in front of them.
  if (uStars > 0.0 && h > 0.0) {
    // A star is a point near its cell's centre, not the whole cell.
    vec3 g = d * 420.0;
    vec3 cell = floor(g);
    float s = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    float point = 1.0 - smoothstep(0.08, 0.22, length(fract(g) - 0.5));
    float star = step(1.0 - 0.012 * uStars, s) * point * smoothstep(0.02, 0.3, h);
    col += vec3(0.85, 0.88, 1.0) * star * (0.45 + 0.55 * fract(s * 97.0));
  }
  float off = 1.0 - cosA;
  float size = 1.0 - cos(uSunSize);
  float disc = 1.0 - smoothstep(size * 0.75, size, off);
  vec3 discCol = uDisc;
  if (uMoon > 0.5) discCol *= 0.82 + 0.18 * sNoise(d.xy * 900.0 + d.z * 300.0);
  col = mix(col, discCol, disc);
  if (uClouds > 0.0 && h > 0.0) {
    vec2 uv = d.xz / (h + 0.12) * 0.55 + uSeed;
    vec2 streak = uv * vec2(0.7, 2.1);
    float n = sFbm(streak);
    float cover = smoothstep(1.02 - uClouds, 1.2 - uClouds, n);
    vec2 toSun = normalize(uSunDir.xz + vec2(1e-4)) * 0.18;
    float lit = clamp(0.55 + (n - sFbm(streak + toSun * vec2(0.7, 2.1))) * 6.0, 0.0, 1.0);
    vec3 cloud = mix(uCloudShade, uCloudLit, lit);
    cloud = mix(cloud, uHorizon, 1.0 - smoothstep(0.0, 0.3, h));
    cover *= smoothstep(0.0, 0.1, h) * (1.0 - 0.5 * smoothstep(0.5, 0.95, h));
    col = mix(col, cloud, cover);
  }
  if (h < 0.0) col = uHorizon;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  return m;
}

/**
 * Sets the sky's uniforms for a set's hour, sun direction and seed. `horizon`:
 * the air's colour at the horizon (see `airHorizon`); `dust`: how much dust
 * hangs in the air, which greys the sky a little all the way up.
 */
export function updateSky(m: ShaderMaterial, set: SceneSet, horizon: Color = new Color(HOURS[set.hour].horizon), dust = 0): void {
  const hour = HOURS[set.hour];
  const u = m.uniforms as SkyUniforms;
  u.uZenith.value.set(hour.zenith).lerp(horizon, Math.min(0.3, dust * 0.25 * (0.5 + set.haze)));
  u.uHorizon.value.copy(horizon);
  u.uGlow.value.set(hour.sun.colour);
  u.uDisc.value.set(hour.disc);
  u.uCloudLit.value.set(hour.cloudLit);
  u.uCloudShade.value.set(hour.cloudShade);
  const [x, y, z] = sunDirection(set.hour, set.sunFrom);
  u.uSunDir.value.set(x, y, z);
  u.uClouds.value = hour.clouds;
  u.uStars.value = hour.stars;
  u.uSunSize.value = set.hour === 'night' ? 0.018 : 0.014;
  u.uMoon.value = set.hour === 'night' ? 1 : 0;
  u.uSeed.value = (set.seed % 101) * 0.73;
}
