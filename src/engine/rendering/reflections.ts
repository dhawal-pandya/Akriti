import {
  BackSide,
  BufferAttribute,
  Color,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  Vector3,
  type Material,
  type MeshStandardMaterial,
  type Object3D,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { LightingPreset } from '../../data/defaults/lighting';

/**
 * What metals reflect (Phase 9). Gold and steel are mostly reflection: with
 * nothing around them to reflect, they render as flat brown and grey paint.
 * Each light preset gets a small surrounding scene built in code (no image is
 * downloaded): its sky above and ground below, a softbox where each of its
 * lights is, and a few strips overhead, as in a lit studio or pandal, so
 * edges catch a glint. It is turned into an environment map and given only
 * to metal materials, so skin, hair and cloth look exactly as before.
 */

/** Metalness from which a material counts as metal and is given reflections. */
export const METAL_FROM = 0.5;
/** Clear coat from which a material counts as polished (set stones) and is given reflections. */
export const POLISHED_FROM = 0.5;

const RADIUS = 10;

/** A softbox: a bright panel at `dir` (from the scene centre), facing it. */
function softbox(dir: [number, number, number], colour: string, intensity: number, w: number, h: number): Mesh {
  const c = new Color(colour).multiplyScalar(intensity);
  const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: c, side: BackSide, toneMapped: false }));
  const d = new Vector3(...dir).normalize();
  m.position.copy(d.multiplyScalar(RADIUS * 0.8));
  m.lookAt(0, 0, 0);
  m.rotateY(Math.PI); // the back side faces the centre
  m.name = 'softbox';
  return m;
}

/** The surrounding scene for a light preset (exported for tests). */
export function reflectionScene(preset: LightingPreset): Scene {
  const scene = new Scene();
  // Sky to ground: a large sphere with a vertical gradient (vertex colours).
  const sphere = new SphereGeometry(RADIUS, 32, 16);
  // Dim surroundings and bright panels: gold reads as gold by its contrast
  // (dark between the highlights), not by a bright sky all round.
  const sky = new Color(preset.hemisphere.sky).multiplyScalar(0.12 + 0.08 * preset.hemisphere.intensity);
  const ground = new Color(preset.hemisphere.ground).multiplyScalar(0.12);
  const horizon = sky.clone().lerp(ground, 0.5);
  const pos = sphere.getAttribute('position');
  const colours = new Float32Array(pos.count * 3);
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / RADIUS;
    if (y >= 0) c.copy(horizon).lerp(sky, Math.min(1, y * 1.6));
    else c.copy(horizon).lerp(ground, Math.min(1, -y * 3));
    c.toArray(colours, i * 3);
  }
  sphere.setAttribute('color', new BufferAttribute(colours, 3));
  const dome = new Mesh(sphere, new MeshBasicMaterial({ vertexColors: true, side: BackSide, toneMapped: false }));
  dome.name = 'dome';
  scene.add(dome);

  const { key, fill, rim } = preset;
  if (key.intensity > 0) scene.add(softbox(key.position, key.colour, 2.4 * key.intensity, 4, 3));
  if (fill) scene.add(softbox(fill.position, fill.colour, 2 * fill.intensity, 3, 2.5));
  if (rim) scene.add(softbox(rim.position, rim.colour, 2 * rim.intensity, 1.5, 5));
  // Strips overhead, as from a lighting rig: long thin highlights on rounded gold.
  const top = new Color(preset.hemisphere.sky).getHexString();
  for (const x of [-3, 0, 3]) scene.add(softbox([x, 6, 0.5], `#${top}`, 0.9 * preset.hemisphere.intensity, 0.6, 6));
  return scene;
}

function disposeScene(scene: Scene) {
  scene.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    (m.material as Material).dispose();
  });
}

/** An environment map for metals under a light preset. The caller disposes it. */
export function reflectionMap(gl: WebGLRenderer, preset: LightingPreset): Texture {
  const pmrem = new PMREMGenerator(gl);
  const scene = reflectionScene(preset);
  const target = pmrem.fromScene(scene, 0.02, 0.1, RADIUS * 2, { size: 128 });
  disposeScene(scene);
  pmrem.dispose();
  target.texture.name = `akriti-reflections-${preset.id}`;
  return target.texture;
}

/** Metals and polished stones: what reflections are for (a loaded model keeps both: metalness, and clear coat via KHR_materials_clearcoat). */
export const reflects = (m: Material): m is MeshStandardMaterial => {
  const s = m as MeshStandardMaterial & { clearcoat?: number };
  return typeof s.metalness === 'number' && (s.metalness >= METAL_FROM || (s.clearcoat ?? 0) >= POLISHED_FROM);
};

/** Gives reflections to metals and polished stones (others are left alone); null takes them away. */
export function reflectOn(materials: Iterable<Material>, map: Texture | null, intensity = 1): void {
  for (const m of materials) {
    if (!reflects(m)) continue;
    if (m.envMap !== map) {
      m.envMap = map;
      m.needsUpdate = true;
    }
    m.envMapIntensity = intensity;
  }
}

/** Every material under an object (for a loaded model). */
export function materialsUnder(root: Object3D): Material[] {
  const out = new Set<Material>();
  root.traverse((o) => {
    const m = (o as Mesh).material;
    if (!m) return;
    for (const x of Array.isArray(m) ? m : [m]) out.add(x);
  });
  return [...out];
}
