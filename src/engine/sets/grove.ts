import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RockShape } from '../../data/assets/rocks';
import type { SetDef } from '../../data/sets/sets';
import { TREE_MAP, type TreeId } from '../../data/sets/trees';
import { rockGeometry } from '../attachments/battleBuilders';
import { groundHeight } from './ground';
import { rng } from './noise';
import { waterEdge } from './water';
import { treeParts, type TreeDetail, type TreeParts } from './trees';
import { leafLighting } from '../attachments/sceneryBuilders';
import { windSway } from '../materials/foliageWind';

/**
 * A set's forest (Phase 15.5): real trees and heaps of boulders standing in
 * the middle distance, between the stage and the painted panels, so the
 * figures stand in a clearing with the forest round them. Placed from the
 * set's seed and turned with its backdrop; each tree of a species is one of a
 * few built once (light detail) and drawn many times over, a draw for its
 * wood, its crown's cores and its leaves. A lighter set (phones) has fewer.
 */

export interface GroveItem {
  x: number;
  y: number;
  z: number;
  /** Turn about the vertical (radians). */
  turn: number;
  size: number;
  /** A shade for its colour, 0–1. */
  shade: number;
  variant: number;
}

export interface GroveTree extends GroveItem {
  species: TreeId;
  /** The front rank is drawn finer than the trees behind it. */
  detail: Extract<TreeDetail, 'mid' | 'light'>;
}

/** How deep the forest's front rank is (m): its trees are drawn finer. */
export const FRONT_RANK = 7;

export interface GrovePlan {
  trees: GroveTree[];
  boulders: GroveItem[];
}

/** How many trees of a species are built for a set, and how many heaps of boulders. */
export const TREE_VARIANTS = 2;
export const PILE_VARIANTS = 3;
/** The share of the forest a lighter set keeps. */
export const LIGHT_SHARE = 0.35;

const DEG = Math.PI / 180;

/** A species' crown radius at its middle height (m): how far apart its trees stand. */
const crownOf = (id: TreeId) => {
  const sp = TREE_MAP.get(id)!;
  return sp.spread * ((sp.height[0] + sp.height[1]) / 2);
};

/** Where the forest stands, from the set's seed, turned by `turn` degrees; `avoid`: where figures stand (x, z). */
export function grovePlan(def: SetDef, seed: number, turn: number, light: boolean, avoid: readonly (readonly [number, number])[]): GrovePlan {
  const plan: GrovePlan = { trees: [], boulders: [] };
  const grove = def.grove;
  if (!grove) return plan;
  const rand = rng(seed * 13 + 7);
  const placed: { x: number; z: number; r: number }[] = [];
  // A tree stands far enough out that its crown does not reach over the clearing (the stage).
  const spot = (crown = 0) => {
    const from = Math.min(grove.to - 2, Math.max(grove.from, def.stage + crown * 1.15 + 0.5));
    const r = Math.sqrt(from ** 2 + rand() * (grove.to ** 2 - from ** 2));
    const a = grove.arc ? grove.arc.at + (rand() - 0.5) * grove.arc.width : rand() * 360;
    const angle = (a + turn) * DEG;
    return { x: Math.sin(angle) * r, z: Math.cos(angle) * r };
  };
  // On dry ground, a tree's crown reaching a little way over the water at most.
  const relief = { ...def, turn };
  const dry = (x: number, z: number, r: number) => !def.water || waterEdge(x, z, { water: def.water, turn, seed }) > Math.max(1.5, r * 0.45);
  const clear = (x: number, z: number, r: number) =>
    dry(x, z, r) && placed.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > ((p.r + r) * 0.62) ** 2) && avoid.every(([ax, az]) => (ax - x) ** 2 + (az - z) ** 2 > (r * 0.5 + 1.5) ** 2);
  // The largest first, so the small ones fill round them.
  const kinds = [...grove.trees].sort((a, b) => crownOf(b.species) - crownOf(a.species));
  for (const { species, count } of kinds) {
    const want = light ? Math.max(count ? 1 : 0, Math.round(count * LIGHT_SHARE)) : count;
    const r = crownOf(species);
    let made = 0;
    for (let tries = 0; made < want && tries < want * 40; tries++) {
      const { x, z } = spot(r);
      const size = 0.85 + rand() * 0.3;
      const spin = rand() * Math.PI * 2;
      const shade = rand();
      const variant = light ? 0 : Math.floor(rand() * TREE_VARIANTS);
      if (!clear(x, z, r * size)) continue;
      placed.push({ x, z, r: r * size });
      const detail = !light && Math.hypot(x, z) < grove.from + r * 0.6 + FRONT_RANK ? 'mid' : 'light';
      plan.trees.push({ species, x, z, y: groundHeight(x, z, relief, seed) - 0.05, turn: spin, size, shade, variant, detail });
      made++;
    }
  }
  const piles = light ? Math.round((grove.boulders ?? 0) * LIGHT_SHARE) : (grove.boulders ?? 0);
  for (let made = 0, tries = 0; made < piles && tries < piles * 40; tries++) {
    const { x, z } = spot();
    const size = 0.7 + rand() * 0.8;
    const spin = rand() * Math.PI * 2;
    const shade = rand();
    const variant = Math.floor(rand() * PILE_VARIANTS);
    if (!clear(x, z, 3 * size)) continue;
    placed.push({ x, z, r: 3 * size });
    plan.boulders.push({ x, z, y: groundHeight(x, z, relief, seed) - 0.3 * size, turn: spin, size, shade, variant });
    made++;
  }
  return plan;
}

// ---- The geometry, built once ----------------------------------------------------------------

const TREES = new Map<string, TreeParts>();

/** A species' forest tree, one of its few, built once and kept. */
export function groveTree(species: TreeId, variant: number, detail: GroveTree['detail'] = 'light'): TreeParts {
  const key = `${species}:${variant}:${detail}`;
  let parts = TREES.get(key);
  if (!parts) {
    parts = treeParts(TREE_MAP.get(species)!, 11 + variant * 17, detail);
    TREES.set(key, parts);
  }
  return parts;
}

const PILES = new Map<number, BufferGeometry>();

/**
 * A heap of granite boulders weathered round (Hampi's): a great one bedded in the ground, others
 * leaning on it and resting on top, one perhaps balanced at the summit. About 6 m across.
 */
export function boulderPile(variant: number): BufferGeometry {
  let g = PILES.get(variant);
  if (g) return g;
  const rand = rng(401 + variant * 37);
  // Rounded blocks, not balls: squared a little, broader than high, each its own shape, tilted.
  const rock = (centre: [number, number, number], size: [number, number, number], seed: number, tilt: number): BufferGeometry => {
    const g = rockGeometry({ centre: [0, 0, 0], size, squareness: 3.2 + rand() * 1.2, taper: 0.08, lumps: 0.1, chips: 3, seed, kind: 'tor', detail: 5, faces: {} } satisfies RockShape);
    g.rotateZ(tilt);
    g.rotateY(rand() * Math.PI * 2);
    return g.translate(...centre);
  };
  const base = 3.6 + rand() * 1.4;
  // The great one bedded deep in the ground.
  const parts = [rock([0, base * 0.22, 0], [base * 1.25, base * 0.72, base * 0.95], variant * 10 + 1, (rand() - 0.5) * 0.15)];
  const around = 2 + Math.floor(rand() * 3);
  for (let k = 0; k < around; k++) {
    const a = (k / around) * Math.PI * 2 + rand() * 0.8;
    const s = base * (0.38 + 0.3 * rand());
    const d = base * 0.62 + s * 0.25;
    // Leaning in on it.
    parts.push(rock([Math.cos(a) * d, s * 0.25, Math.sin(a) * d], [s * (1 + 0.4 * rand()), s * 0.7, s * 0.85], variant * 10 + 2 + k, (rand() - 0.5) * 0.5));
  }
  // One resting on top, off its middle; on one heap a second balanced on that.
  const top = base * (0.42 + 0.2 * rand());
  parts.push(rock([(rand() - 0.5) * base * 0.35, base * 0.52 + top * 0.3, (rand() - 0.5) * base * 0.3], [top * 1.2, top * 0.8, top], variant * 10 + 8, (rand() - 0.5) * 0.35));
  if (variant === 0) parts.push(rock([0.3, base * 0.52 + top * 0.82, 0.1], [top * 0.7, top * 0.62, top * 0.6], variant * 10 + 9, 0.2));
  g = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  PILES.set(variant, g);
  return g;
}

/**
 * Soft dark rounds on the ground, one under each crown: the shade the trees cast, where the
 * studio's shadows do not reach. Laid on the ground's relief, a hand's breadth above it.
 */
function shadeGeometry(rounds: readonly { x: number; z: number; r: number }[], heightAt: (x: number, z: number) => number, clearing: number): BufferGeometry {
  // Each round a polar grid, so its darkness fades smoothly to its edge; none of it on the clearing,
  // where the figures' own shadows fall.
  const RINGS = 7;
  const SIDES = 28;
  const pos: number[] = [];
  const col: number[] = [];
  const vertex = (x: number, z: number, r: number, ring: number, side: number) => {
    const d = ring / RINGS;
    const a = (side / SIDES) * Math.PI * 2;
    const px = x + Math.cos(a) * d * r;
    const pz = z + Math.sin(a) * d * r;
    const off = Math.hypot(px, pz);
    const fade = Math.min(1, Math.max(0, (off - clearing) / 3));
    pos.push(px, heightAt(px, pz) + 0.1, pz);
    col.push(0, 0, 0, 0.42 * (1 - d) ** 1.2 * fade * fade * (3 - 2 * fade));
  };
  for (const { x, z, r } of rounds)
    for (let ring = 0; ring < RINGS; ring++)
      for (let side = 0; side < SIDES; side++) {
        // Two triangles between this ring and the next, wound to face up.
        for (const [k, s] of [[ring, side], [ring + 1, side + 1], [ring + 1, side], [ring, side], [ring, side + 1], [ring + 1, side + 1]] as const) vertex(x, z, r, k, s);
      }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 4));
  return g;
}

// ---- The draws ----------------------------------------------------------------------------------

const UP = new Vector3(0, 1, 0);

function placeAll(mesh: InstancedMesh, list: readonly GroveItem[], tint: (i: GroveItem) => Color, at?: (i: GroveItem) => Vector3, scale?: (i: GroveItem) => Vector3) {
  const m = new Matrix4();
  const q = new Quaternion();
  list.forEach((item, k) => {
    q.setFromAxisAngle(UP, item.turn);
    m.compose(at ? at(item) : new Vector3(item.x, item.y, item.z), q, scale ? scale(item) : new Vector3().setScalar(item.size));
    mesh.setMatrixAt(k, m);
    mesh.setColorAt(k, tint(item));
  });
  mesh.count = list.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.raycast = () => undefined;
}

export interface GroveMeshes {
  meshes: (InstancedMesh | Mesh)[];
  dispose(): void;
}

/**
 * The forest's draws; `sun`: the direction the light comes from, for the shade under each crown
 * (the studio's shadows cover the figures, not the forest round them).
 */
export function groveMeshes(plan: GrovePlan, sun: readonly [number, number, number], heightAt: (x: number, z: number) => number, clearing: number): GroveMeshes {
  const meshes: (InstancedMesh | Mesh)[] = [];
  const materials = {
    wood: windSway(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })),
    cores: windSway(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })),
    leaves: windSway(leafLighting(new MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, side: DoubleSide })), true),
    stone: new MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }),
    shade: new MeshBasicMaterial({ color: 0x000000, vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }),
  };
  const groups = new Map<string, GroveTree[]>();
  for (const t of plan.trees) {
    const key = `${t.species}:${t.variant}:${t.detail}`;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  for (const [key, list] of groups) {
    const [species, v, detail] = key.split(':') as [TreeId, string, GroveTree['detail']];
    const parts = groveTree(species, Number(v), detail);
    const name = TREE_MAP.get(species)!.name;
    for (const part of ['wood', 'cores', 'leaves'] as const) {
      // (A palm has no crown to fill.)
      if (!parts[part].getAttribute('position')) continue;
      const mesh = new InstancedMesh(parts[part], materials[part], list.length);
      placeAll(mesh, list, (t) => new Color(1, 1, 1).multiplyScalar(0.86 + 0.24 * t.shade));
      mesh.name = 'akriti-set-trees';
      mesh.userData.label = `Trees: ${name} (${part})`;
      meshes.push(mesh);
    }
  }
  if (plan.boulders.length) {
    for (let v = 0; v < PILE_VARIANTS; v++) {
      const list = plan.boulders.filter((b) => b.variant === v);
      if (!list.length) continue;
      const mesh = new InstancedMesh(boulderPile(v), materials.stone, list.length);
      placeAll(mesh, list, (b) => new Color(1, 1, 1).multiplyScalar(0.85 + 0.25 * b.shade));
      mesh.name = 'akriti-set-boulders';
      mesh.userData.label = 'Boulders';
      meshes.push(mesh);
    }
  }
  // The shade under each crown, thrown away from the sun (and short when it is high).
  if (plan.trees.length) {
    const [sx, sy, sz] = sun;
    const flat = Math.hypot(sx, sz) || 1;
    const rounds = plan.trees.map((t) => {
      const reach = crownOf(t.species) * t.size;
      const height = groveTree(t.species, t.variant, t.detail).height * t.size * 0.55;
      const throwBy = Math.min(reach * 1.3, (height * flat) / Math.max(0.15, sy));
      return { x: t.x - (sx / flat) * throwBy, z: t.z - (sz / flat) * throwBy, r: reach * 1.15 };
    });
    const shade = new Mesh(shadeGeometry(rounds, heightAt, clearing), materials.shade);
    shade.raycast = () => undefined;
    shade.name = 'akriti-set-tree-shade';
    shade.renderOrder = 2;
    meshes.push(shade);
  }
  return {
    meshes,
    dispose() {
      for (const m of meshes) {
        // The trees' and heaps' geometry is kept for the next forest; the shade's is its own.
        if (m.name === 'akriti-set-tree-shade') m.geometry.dispose();
        m.dispose();
      }
      for (const mat of Object.values(materials)) mat.dispose();
    },
  };
}
