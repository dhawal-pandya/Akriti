import { BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, IcosahedronGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GROUND_LOOKS } from '../../data/sets/grounds';
import type { SetDef } from '../../data/sets/sets';
import type { GroundKind } from '../../types/set';
import { groundHeight } from './ground';
import { fbm2, rng } from './noise';

/**
 * What lies about on a set's ground (Phase 15): stones, tufts of grass and
 * spent arrows, each kind one instanced draw. Placed from the seed, kept off
 * the spots where figures stand, resting on the ground's relief.
 */

export interface Placement {
  x: number;
  y: number;
  z: number;
  /** Turn about the vertical (radians). */
  turn: number;
  /** Lean from upright (radians). */
  lean: number;
  size: number;
  /** A shade for its colour, 0–1. */
  shade: number;
}

export interface ScatterPlan {
  pebbles: Placement[];
  grass: Placement[];
  arrows: Placement[];
}

/** How far from a figure's feet each kind keeps (m). */
const CLEAR = { pebbles: 0.3, grass: 0.5, arrows: 0.9 };

const clearOf = (x: number, z: number, avoid: readonly (readonly [number, number])[], r: number) => avoid.every(([ax, az]) => (x - ax) ** 2 + (z - az) ** 2 > r * r);

/** Where everything lies, from the set's seed; `avoid`: where figures stand (x, z). */
export function scatterPlan(def: SetDef, seed: number, avoid: readonly (readonly [number, number])[]): ScatterPlan {
  const rand = rng(seed * 7 + 3);
  const reach = def.stage + 14;
  const plan: ScatterPlan = { pebbles: [], grass: [], arrows: [] };
  for (let i = 0; i < def.scatter.pebbles; i++) {
    // Thickest round the figures, thinning outwards.
    const r = 0.6 + Math.pow(rand(), 0.8) * reach;
    const a = rand() * Math.PI * 2;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    const size = 0.02 + Math.pow(rand(), 2.5) * 0.13;
    const turn = rand() * Math.PI * 2;
    const shade = rand();
    if (!clearOf(x, z, avoid, CLEAR.pebbles + size)) continue;
    plan.pebbles.push({ x, z, y: groundHeight(x, z, def, seed) - size * 0.2, turn, lean: 0, size, shade });
  }
  for (let i = 0; i < def.scatter.grass; i++) {
    const r = def.stage * 0.55 + Math.sqrt(rand()) * (reach + 10 - def.stage * 0.55);
    const a = rand() * Math.PI * 2;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    const size = 0.18 + rand() * 0.3;
    const turn = rand() * Math.PI * 2;
    const shade = rand();
    // Grass grows in patches, and little of it where the fighting is.
    const patch = fbm2(x * 0.12 + 40, z * 0.12, seed + 21, 3);
    if (patch < 0.48 + (r < def.stage ? 0.12 : 0) || !clearOf(x, z, avoid, CLEAR.grass)) continue;
    plan.grass.push({ x, z, y: groundHeight(x, z, def, seed) - 0.02, turn, lean: 0, size, shade });
  }
  for (let i = 0; i < def.scatter.arrows; i++) {
    const r = 1.2 + Math.sqrt(rand()) * (def.stage + 4);
    const a = rand() * Math.PI * 2;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    const lying = rand() < 0.3;
    const lean = lying ? Math.PI / 2 - 0.04 : 0.35 + rand() * 0.6;
    const turn = rand() * Math.PI * 2;
    const shade = rand();
    if (!clearOf(x, z, avoid, CLEAR.arrows)) continue;
    plan.arrows.push({ x, z, y: groundHeight(x, z, def, seed) + (lying ? 0.008 : -0.18), turn, lean, size: 1, shade });
  }
  return plan;
}

/** A stone: a squashed, knocked-about ball. */
function pebbleGeometry(): BufferGeometry {
  const g = new IcosahedronGeometry(1, 1);
  const p = g.getAttribute('position');
  const rand = rng(91);
  const seen = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    const k = seen.get(key) ?? 0.8 + rand() * 0.35;
    seen.set(key, k);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.55, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** A tuft: blades leaning out from a point, darker at the root. */
function tuftGeometry(): BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const blades = 7;
  const rand = rng(57);
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + rand() * 0.6;
    const lean = 0.25 + rand() * 0.45;
    const h = 0.7 + rand() * 0.3;
    const w = 0.045;
    const ox = Math.cos(a + Math.PI / 2) * w;
    const oz = Math.sin(a + Math.PI / 2) * w;
    const tx = Math.cos(a) * lean;
    const tz = Math.sin(a) * lean;
    positions.push(-ox, 0, -oz, ox, 0, oz, tx, h, tz);
    colours.push(0.55, 0.55, 0.5, 0.55, 0.55, 0.5, 1.15, 1.1, 0.95);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new Float32BufferAttribute(colours, 3));
  g.computeVertexNormals();
  return g;
}

/** A spent arrow, 80 cm, point down: a reed shaft, an iron head, fletching at the tail. */
function arrowGeometry(): BufferGeometry {
  const paint = (g: BufferGeometry, hex: string) => {
    const c = new Color(hex);
    const n = g.getAttribute('position').count;
    g.setAttribute('color', new Float32BufferAttribute(new Array(n).fill(0).flatMap(() => [c.r, c.g, c.b]), 3));
    return g.toNonIndexed();
  };
  const shaft = new CylinderGeometry(0.0055, 0.0055, 0.8, 4, 1, true);
  shaft.translate(0, 0.4, 0);
  const head = new ConeGeometry(0.012, 0.06, 4);
  head.rotateX(Math.PI);
  head.translate(0, -0.03, 0);
  const vane = (turn: number) => {
    const v = new PlaneGeometry(0.03, 0.12);
    v.translate(0.016, 0.7, 0);
    v.rotateY(turn);
    return v;
  };
  const parts = [paint(shaft, '#9a7a50'), paint(head, '#55575c'), paint(vane(0), '#e6dccb'), paint(vane(Math.PI / 2), '#e6dccb'), paint(vane(Math.PI), '#c9b89a'), paint(vane(-Math.PI / 2), '#c9b89a')];
  for (const p of parts) p.deleteAttribute('uv');
  const g = mergeGeometries(parts.map((p) => (p.getAttribute('normal') ? p : (p.computeVertexNormals(), p))))!;
  return g;
}

const UP = new Vector3(0, 1, 0);

function place(mesh: InstancedMesh, list: Placement[], tint: (p: Placement) => Color) {
  const m = new Matrix4();
  const q = new Quaternion();
  const lean = new Quaternion();
  const s = new Vector3();
  const axis = new Vector3();
  list.forEach((p, i) => {
    q.setFromAxisAngle(UP, p.turn);
    if (p.lean) {
      axis.set(1, 0, 0).applyQuaternion(q);
      lean.setFromAxisAngle(axis, p.lean);
      q.premultiply(lean);
    }
    s.setScalar(p.size);
    m.compose(new Vector3(p.x, p.y, p.z), q, s);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, tint(p));
  });
  mesh.count = list.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
}

export interface ScatterMeshes {
  meshes: InstancedMesh[];
  dispose(): void;
}

/** The scatter's draws: one per kind. */
export function scatterMeshes(plan: ScatterPlan, ground: GroundKind): ScatterMeshes {
  const look = GROUND_LOOKS[ground];
  const stone = new Color(look.stone);
  const dry = new Color('#a39a62');
  const green = new Color('#6f7f3c');
  const pebbles = new InstancedMesh(pebbleGeometry(), new MeshStandardMaterial({ roughness: 0.95, metalness: 0, flatShading: true }), Math.max(1, plan.pebbles.length));
  place(pebbles, plan.pebbles, (p) => stone.clone().multiplyScalar(0.7 + 0.5 * p.shade));
  pebbles.receiveShadow = true;
  const grass = new InstancedMesh(tuftGeometry(), new MeshStandardMaterial({ roughness: 1, metalness: 0, side: DoubleSide, vertexColors: true }), Math.max(1, plan.grass.length));
  place(grass, plan.grass, (p) => dry.clone().lerp(green, p.shade));
  grass.receiveShadow = true;
  const arrows = new InstancedMesh(arrowGeometry(), new MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: DoubleSide, vertexColors: true }), Math.max(1, plan.arrows.length));
  place(arrows, plan.arrows, (p) => new Color(1, 1, 1).multiplyScalar(0.8 + 0.25 * p.shade));
  arrows.castShadow = true;
  arrows.receiveShadow = true;
  const meshes = [pebbles, grass, arrows];
  for (const mesh of meshes) mesh.raycast = () => undefined;
  pebbles.name = 'akriti-set-pebbles';
  grass.name = 'akriti-set-grass';
  arrows.name = 'akriti-set-arrows';
  return {
    meshes,
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        (mesh.material as MeshStandardMaterial).dispose();
        mesh.dispose();
      }
    },
  };
}
