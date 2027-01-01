import { BackSide, Color, CylinderGeometry, ShaderMaterial } from 'three';

/**
 * The air (Phase 15): a veil of dust standing round the plain at the foot of
 * the backdrop, thickest at the ground and fading upwards, seen edge-on (from
 * above it all but vanishes), so the painted panels rise out of a haze as
 * they do in a painting rather than standing on the ground's edge.
 */

export const VEIL_RADIUS = 27;
const VEIL_HEIGHT = 6;

export function veilGeometry(): CylinderGeometry {
  const g = new CylinderGeometry(VEIL_RADIUS, VEIL_RADIUS, VEIL_HEIGHT, 96, 1, true);
  g.translate(0, VEIL_HEIGHT / 2 - 0.8, 0);
  return g;
}

export function veilMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'akriti-set-veil',
    side: BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: { uColour: { value: new Color() }, uAmount: { value: 0.5 } },
    vertexShader: /* glsl */ `
varying float vUp;
varying vec3 vWorld;
void main() {
  vUp = uv.y;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `
uniform vec3 uColour; uniform float uAmount;
varying float vUp;
varying vec3 vWorld;
void main() {
  vec3 view = normalize(vWorld - cameraPosition);
  float edgeOn = pow(1.0 - abs(view.y), 3.0);
  float a = uAmount * pow(1.0 - vUp, 1.6) * edgeOn;
  gl_FragColor = vec4(uColour, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}
