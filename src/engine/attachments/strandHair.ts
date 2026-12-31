import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial, Vector3 } from 'three';

/**
 * Strand hair rendering (Phase 5.8): every strand is a ribbon that turns to
 * face the camera in the vertex shader, shaded with the Kajiya–Kay model
 * (light scattered round the strand's direction), so the highlight slides
 * along the hair as the view turns. One draw call per head of hair.
 */

const vertex = /* glsl */ `
attribute vec3 aTangent;
attribute float aSide;
attribute float aT;
attribute float aWidth;
uniform float uWidth;
uniform float uTaper;
varying vec3 vT;
varying vec3 vView;
varying float vt;
#include <skinning_pars_vertex>
void main() {
  vec3 transformed = position;
  vec3 tangent = aTangent;
  // Strands skinned to a body's skeleton (its fur, Phase 13.7): carried with the skin round their roots.
  #ifdef USE_SKINNING
    #include <skinbase_vertex>
    mat4 akritiSkin = skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW;
    tangent = ( bindMatrixInverse * akritiSkin * bindMatrix * vec4( tangent, 0.0 ) ).xyz;
    #include <skinning_vertex>
  #endif
  vec4 wp = modelMatrix * vec4(transformed, 1.0);
  vec3 T = normalize(mat3(modelMatrix) * tangent);
  vec3 V = normalize(cameraPosition - wp.xyz);
  vec3 side = cross(T, V);
  float sl = length(side);
  side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);
  wp.xyz += side * aSide * uWidth * aWidth * (1.0 - uTaper * aT);
  vT = T;
  vView = V;
  vt = aT;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const fragment = /* glsl */ `
uniform vec3 uColor;
uniform float uGloss;
uniform float uRoot;
uniform vec3 uKey;
uniform vec3 uFill;
varying vec3 vT;
varying vec3 vView;
varying float vt;
float kk(vec3 T, vec3 V, vec3 L, float shift, float power) {
  vec3 Ts = normalize(T + shift * cross(T, V));
  float tl = dot(Ts, L);
  float tv = dot(Ts, V);
  float s = sqrt(max(0.0, 1.0 - tl * tl)) * sqrt(max(0.0, 1.0 - tv * tv)) - tl * tv;
  return pow(max(0.0, s), power);
}
void main() {
  vec3 T = normalize(vT);
  vec3 V = normalize(vView);
  vec3 L = normalize(uKey);
  vec3 F = normalize(uFill);
  float tl = dot(T, L);
  float diffuse = 0.35 + 0.65 * sqrt(max(0.0, 1.0 - tl * tl));
  float tf = dot(T, F);
  float fill = 0.25 * sqrt(max(0.0, 1.0 - tf * tf));
  vec3 base = uColor * mix(uRoot, 1.0, smoothstep(0.0, 0.35, vt));
  vec3 col = base * (0.32 + 0.75 * diffuse + fill);
  col += uGloss * vec3(0.2) * kk(T, V, L, 0.08, 80.0);
  col += uGloss * base * 0.7 * kk(T, V, L, -0.12, 18.0);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Shared per colour: the material is cheap, but each head needs its own colour. */
export function strandMaterial(colour: string): ShaderMaterial {
  const m = new ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    side: DoubleSide,
    uniforms: {
      uColor: { value: new Color(colour) },
      uWidth: { value: 1 },
      // How much a strand thins to its tip (0.8: to a fifth of its width).
      uTaper: { value: 0.8 },
      uGloss: { value: 1 },
      // How dark a strand is at its root (shade among the hair): 0.45 for hair; lighter for fur over skin of its colour.
      uRoot: { value: 0.45 },
      // The studio's key and fill lights (Viewport.tsx), world directions.
      uKey: { value: new Vector3(2.2, 4.2, 3).normalize() },
      uFill: { value: new Vector3(-3, 2.5, -2.5).normalize() },
    },
  });
  m.name = 'strand-hair';
  return m;
}

/**
 * A mesh of `count` ribbons of `n` points each. `update` takes the strand
 * points (item frame, count × n × 3) and rewrites the ribbons in place.
 * `gloss` scales the highlights (1 for the hair of the head).
 */
export function strandMesh(count: number, n: number, width: number, widths: Float32Array, colour: string, gloss = 1, root = 0.45): { mesh: Mesh; update: (points: Float32Array) => void } {
  const verts = count * n * 2;
  const g = new BufferGeometry();
  const position = new BufferAttribute(new Float32Array(verts * 3), 3);
  const tangent = new BufferAttribute(new Float32Array(verts * 3), 3);
  const side = new Float32Array(verts);
  const t = new Float32Array(verts);
  const w = new Float32Array(verts);
  const index = new Uint32Array(count * (n - 1) * 6);
  let q = 0;
  for (let s = 0; s < count; s++)
    for (let k = 0; k < n; k++) {
      const v = (s * n + k) * 2;
      side[v] = -1;
      side[v + 1] = 1;
      t[v] = t[v + 1] = k / (n - 1);
      w[v] = w[v + 1] = widths[s] ?? 1;
      if (k < n - 1) {
        index.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], q);
        q += 6;
      }
    }
  g.setAttribute('position', position);
  g.setAttribute('aTangent', tangent);
  g.setAttribute('aSide', new BufferAttribute(side, 1));
  g.setAttribute('aT', new BufferAttribute(t, 1));
  g.setAttribute('aWidth', new BufferAttribute(w, 1));
  g.setIndex(new BufferAttribute(index, 1));
  // The layout, for the model export (which thins the ribbons' points where they run straight).
  g.userData.ribbons = { count, n };
  const material = strandMaterial(colour);
  material.uniforms.uWidth!.value = width;
  material.uniforms.uGloss!.value = gloss;
  material.uniforms.uRoot!.value = root;
  const mesh = new Mesh(g, material);
  mesh.name = 'strand-hair';
  mesh.frustumCulled = false;
  const update = (points: Float32Array) => {
    const P = position.array as Float32Array;
    const Tn = tangent.array as Float32Array;
    for (let s = 0; s < count; s++)
      for (let k = 0; k < n; k++) {
        const i = (s * n + k) * 3;
        const a = (s * n + Math.max(0, k - 1)) * 3;
        const b = (s * n + Math.min(n - 1, k + 1)) * 3;
        const tx = points[b]! - points[a]!;
        const ty = points[b + 1]! - points[a + 1]!;
        const tz = points[b + 2]! - points[a + 2]!;
        const v = (s * n + k) * 6;
        for (const o of [0, 3]) {
          P[v + o] = points[i]!;
          P[v + o + 1] = points[i + 1]!;
          P[v + o + 2] = points[i + 2]!;
          Tn[v + o] = tx;
          Tn[v + o + 1] = ty;
          Tn[v + o + 2] = tz;
        }
      }
    position.needsUpdate = true;
    tangent.needsUpdate = true;
    g.computeBoundingSphere();
  };
  return { mesh, update };
}
