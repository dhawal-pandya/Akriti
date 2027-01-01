import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, SRGBColorSpace, CanvasTexture, Vector3, type Object3D, type ShaderMaterial, type Texture } from 'three';
import { SCENE_WIND, SWAY_ATTRIBUTE, windShift } from '../materials/foliageWind';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SET_GROUP } from '../rendering/capture';
import type { GroundKind } from '../../types/set';
import { groundColourAt } from './ground';

/**
 * A set in the 3D model (Phase 15): the ground with its colours in its
 * vertices, the painted panels as picture cut-outs under the hour's light,
 * and what lies about as plain meshes. The sky, the haze and the dust are
 * drawn by shaders a model cannot carry, and are left out.
 */

/** Pebbles smaller than this (m) are left out of the model: they are many, and too small to matter there. */
const SMALLEST_PEBBLE = 0.045;
const _local = new Vector3();
const _shift = new Vector3();
/** The widest a panel's picture is in the model (px): a smaller file, still sharp. */
const PANEL_WIDTH = 2048;

const shown = (o: Object3D | null): boolean => {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
};

/** True for anything in the set (the rest of the export leaves these alone). */
export function inSet(o: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (p.name === SET_GROUP) return true;
  return false;
}

function groundMesh(o: Mesh): Mesh {
  const { ground, seed } = o.userData as { ground: GroundKind; seed: number };
  const g = (o.geometry as BufferGeometry).clone();
  g.applyMatrix4(o.matrixWorld);
  const p = g.getAttribute('position');
  const colours = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) groundColourAt(p.getX(i), p.getZ(i), ground, seed).toArray(colours, i * 3);
  g.setAttribute('color', new Float32BufferAttribute(colours, 3));
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  m.name = `ground-${ground}`;
  const mesh = new Mesh(g, m);
  mesh.name = 'Ground';
  return mesh;
}

/** A copy of a panel's picture no wider than PANEL_WIDTH. */
function smaller(map: Texture): Texture {
  const src = map.image as HTMLCanvasElement;
  const k = Math.min(1, PANEL_WIDTH / src.width);
  const c = document.createElement('canvas');
  c.width = Math.round(src.width * k);
  c.height = Math.round(src.height * k);
  c.getContext('2d')?.drawImage(src, 0, 0, c.width, c.height);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function panelMesh(o: Mesh, index: number): Mesh {
  const source = o.material as ShaderMaterial;
  const g = (o.geometry as BufferGeometry).clone();
  g.applyMatrix4(o.matrixWorld);
  const light = (source.uniforms.uLight!.value as Color).clone().multiplyScalar(1.18);
  const m = new MeshBasicMaterial({ map: smaller(source.uniforms.map!.value as Texture), color: new Color(Math.min(1, light.r), Math.min(1, light.g), Math.min(1, light.b)), alphaTest: 0.5, side: DoubleSide, transparent: source.transparent });
  m.name = source.transparent ? 'set-smoke' : 'set-panel';
  const mesh = new Mesh(g, m);
  mesh.name = source.transparent ? `Smoke ${index}` : `Backdrop ${index}`;
  return mesh;
}

/** The water's surface, coloured by its depth as drawn (its foam and ripples are the viewport's). */
function waterMesh(o: Mesh): Mesh {
  const g = (o.geometry as BufferGeometry).clone();
  g.applyMatrix4(o.matrixWorld);
  for (const name of ['shore', 'crest']) if (g.getAttribute(name)) g.deleteAttribute(name);
  const source = o.material as MeshStandardMaterial;
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: source.roughness, metalness: 0 });
  m.name = 'set-water';
  const mesh = new Mesh(g, m);
  mesh.name = 'Water';
  return mesh;
}

/** Every instance of a scattered kind as one mesh, coloured as drawn. */
function scatterMesh(o: InstancedMesh): Mesh | null {
  const pebbles = o.name === 'akriti-set-pebbles';
  const base = pebbles ? new IcosahedronGeometry(1, 0) : (o.geometry as BufferGeometry).clone();
  if (pebbles) base.scale(1, 0.55, 1);
  const n = base.getAttribute('position').count;
  const own = base.getAttribute('color');
  const parts: BufferGeometry[] = [];
  const m = new Matrix4();
  const tint = new Color();
  // The material's own colour too (a court's stone; white for what is painted in its vertices).
  const source = o.material as MeshStandardMaterial;
  const own3 = source.color ?? new Color(1, 1, 1);
  for (let i = 0; i < o.count; i++) {
    o.getMatrixAt(i, m);
    if (pebbles && Math.cbrt(Math.abs(m.determinant())) < SMALLEST_PEBBLE) continue;
    const g = base.clone();
    g.applyMatrix4(m.clone().premultiply(o.matrixWorld));
    // A forest's trees lean in the scene's wind as drawn.
    const sway = base.getAttribute(SWAY_ATTRIBUTE);
    if (sway && SCENE_WIND.value.lengthSq() > 1e-10) {
      const at = g.getAttribute('position');
      const from = base.getAttribute('position');
      for (let v = 0; v < n; v++) {
        windShift(_local.fromBufferAttribute(from, v), sway.getX(v), sway.getY(v), SCENE_WIND.value, _shift);
        at.setXYZ(v, at.getX(v) + _shift.x, at.getY(v) + _shift.y, at.getZ(v) + _shift.z);
      }
    }
    if (g.getAttribute(SWAY_ATTRIBUTE)) g.deleteAttribute(SWAY_ATTRIBUTE);
    if (o.instanceColor) o.getColorAt(i, tint);
    else tint.setRGB(1, 1, 1);
    tint.multiply(own3);
    const colours = new Float32Array(n * 3);
    for (let v = 0; v < n; v++) {
      colours[v * 3] = (own ? own.getX(v) : 1) * tint.r;
      colours[v * 3 + 1] = (own ? own.getY(v) : 1) * tint.g;
      colours[v * 3 + 2] = (own ? own.getZ(v) : 1) * tint.b;
    }
    g.setAttribute('color', new Float32BufferAttribute(colours, 3));
    if (g.getAttribute('uv')) g.deleteAttribute('uv');
    parts.push(g.index ? g.toNonIndexed() : g);
  }
  base.dispose();
  if (!parts.length) return null;
  const merged = mergeGeometries(parts);
  if (!merged) return null;
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: source.roughness, metalness: source.metalness ?? 0, side: source.side, flatShading: source.flatShading });
  mat.name = o.name.replace('akriti-set-', 'set-');
  const mesh = new Mesh(merged, mat);
  mesh.name = typeof o.userData.label === 'string' ? o.userData.label : ({ 'akriti-set-pebbles': 'Stones', 'akriti-set-grass': 'Grass', 'akriti-set-arrows': 'Spent arrows', 'akriti-set-rocks': 'Rocks', 'akriti-set-branches': 'Broken branches' }[o.name] ?? o.name);
  return mesh;
}

/** A part of the set built in 3D (a court's hall): as drawn, placed in the world. */
function builtMesh(o: Mesh): Mesh {
  const g = (o.geometry as BufferGeometry).clone().applyMatrix4(o.matrixWorld);
  const source = o.material as MeshStandardMaterial;
  // Weathered in its vertices' colours (a rampart's gold): kept.
  const mat = new MeshStandardMaterial({ color: source.color, roughness: source.roughness, metalness: source.metalness, vertexColors: !!source.vertexColors && !!g.getAttribute('color') });
  mat.name = o.name.replace('akriti-set-', 'set-');
  const mesh = new Mesh(g, mat);
  mesh.name = typeof o.userData.label === 'string' ? o.userData.label : o.name;
  return mesh;
}

/** The set as meshes for the model, or null with no set shown. */
export function bakeSet(scene: Object3D): { root: Group; meshes: number; vertices: number } | null {
  const set = scene.getObjectByName(SET_GROUP);
  if (!set || !shown(set)) return null;
  set.updateMatrixWorld(true);
  const root = new Group();
  root.name = typeof set.userData.setName === 'string' ? `Set: ${set.userData.setName}` : 'Set';
  let panels = 0;
  set.traverse((o) => {
    if (!shown(o)) return;
    let mesh: Mesh | null = null;
    if (o instanceof InstancedMesh) mesh = scatterMesh(o);
    else if (o instanceof Mesh && o.name === 'akriti-set-ground') mesh = groundMesh(o);
    else if (o instanceof Mesh && o.name === 'akriti-set-water') mesh = waterMesh(o);
    else if (o instanceof Mesh && (o.name === 'akriti-set-panel' || o.name === 'akriti-set-smoke')) mesh = panelMesh(o, ++panels);
    // (A flame's glow is light, not a thing: left out.)
    else if (o instanceof Mesh && o.name === 'akriti-set-hall' && !(o.material as { isShaderMaterial?: boolean }).isShaderMaterial) mesh = builtMesh(o);
    if (mesh) root.add(mesh);
  });
  let vertices = 0;
  root.traverse((o) => {
    if (o instanceof Mesh) vertices += (o.geometry as BufferGeometry).getAttribute('position').count;
  });
  return { root, meshes: root.children.length, vertices };
}
