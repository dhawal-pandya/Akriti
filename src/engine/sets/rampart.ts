import {
  BoxGeometry,
  BufferAttribute,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
  type Mesh,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RampartDef } from '../../data/sets/sets';
import { BATTLE_BUILDERS } from '../attachments/battleBuilders';
import { Batch } from '../attachments/propBuilders';
import type { HallMeshes } from './hall';
import { fbm2 } from './noise';

/**
 * A fortress's rampart behind the figures (Roadmap 2, Phase 15.9): Lanka's,
 * as Valmiki has Hanuman describe it to Rama (Yuddha Kanda 3.11–18): a great
 * rampart of gold set at intervals with gems, coral, cat's-eyes and pearls;
 * gates fitted with strong doors and huge bars, iron shataghnis kept at them;
 * a draw-bridge over the moat at each gate, the chief one with gold pillars
 * and pedestals. The wall stands on a footing of dark stone, crenellated with
 * lotus-bud merlons, round bastions along it with pavilions and pennants; the
 * gate tower is white like a cloud, tiered like a gopuram to a gold vault, its
 * gateway arched in gold, its doors thrown open for the sortie (42.33–36). A
 * torana stands at the bridge's end. Built in the backdrop's frame (turned
 * with it): +Z towards the default camera, the wall's face across x at
 * z = −back. Like a court's hall it takes shadows but casts none.
 */

/** Down to here the footings go, under the ground's lowest rolling (m). */
const FOOT = -3.5;
/** The stone footing's top, where the gold begins (m). */
const PLINTH = 1.6;
/** How far a bastion rises above the wall's walkway (m). */
const BASTION_RISE = 1.8;
/** The bridge's deck and the gateway's floor (m). */
const DECK = 0.3;

export interface RampartBastion {
  x: number;
  z: number;
  r: number;
}

export interface RampartPlan {
  /** The wall's runs along its face either side of the gate tower: from x to x. */
  runs: [number, number][];
  bastions: RampartBastion[];
  /** The gate tower: its middle (x), half its width, its front and rear faces (z), its portal's top and its crown (y). */
  tower: { x: number; half: number; front: number; rear: number; portal: number; top: number };
  /** The gateway: half its width, the arch's springing and crown (y), front to rear as the tower. */
  gateway: { half: number; spring: number; crown: number };
  /** The bridge over the moat, from the tower's front forward: its half width, its near end (z). */
  bridge: { half: number; from: number; to: number } | null;
}

const round = (v: number) => Math.round(v * 1000) / 1000;

/** Where everything stands. */
export function rampartPlan(d: RampartDef): RampartPlan {
  const gw = d.gate.width / 2;
  const half = gw + 4.6;
  const front = -d.back + 2.6;
  const rear = -d.back - d.thick - 1;
  const portal = d.height + 3.6;
  const tower = { x: d.gate.at, half, front, rear, portal, top: Math.max(portal + 6, d.gate.tower) };
  const runs: [number, number][] = [
    [-d.half, d.gate.at - half],
    [d.gate.at + half, d.half],
  ];
  const bastions: RampartBastion[] = [];
  const r = 2.8;
  for (const s of [-1, 1]) {
    for (let j = 0; ; j++) {
      const x = d.gate.at + s * (half + 5 + d.spacing * j);
      if (Math.abs(x) > d.half - d.spacing * 0.5) break;
      bastions.push({ x: round(x), z: -d.back, r });
    }
    bastions.push({ x: s * d.half, z: -d.back, r: r + 0.4 });
  }
  const bridge = d.bridge ? { half: d.bridge.width / 2, from: front, to: round(front + d.bridge.length) } : null;
  const crown = d.gate.height;
  return { runs, bastions, tower, gateway: { half: gw, spring: crown - gw, crown }, bridge };
}

/** A point in the world taken into the backdrop's frame (turned by −turn degrees). */
function intoBackdrop(x: number, z: number, turn: number): [number, number] {
  const t = (turn * Math.PI) / 180;
  return [x * Math.cos(t) - z * Math.sin(t), x * Math.sin(t) + z * Math.cos(t)];
}

/**
 * Where a crowd's copy may stand (world x, z): not in the wall or a bastion,
 * nor behind the wall, but in the open gateway and on the bridge, yes; with
 * the height it stands at there (the bridge's deck, the gateway's floor), or
 * null for the ground's own.
 */
export function rampartGround(d: RampartDef, turn: number): { clear: (x: number, z: number) => boolean; floor: (x: number, z: number) => number | null } {
  const plan = rampartPlan(d);
  const onBridge = (lx: number, lz: number) => !!plan.bridge && Math.abs(lx - plan.tower.x) < plan.bridge.half - 0.5 && lz > plan.bridge.from && lz < plan.bridge.to;
  const inGateway = (lx: number, lz: number) => Math.abs(lx - plan.tower.x) < plan.gateway.half - 0.6 && lz <= plan.tower.front && lz > plan.tower.rear;
  return {
    clear: (x, z) => {
      const [lx, lz] = intoBackdrop(x, z, turn);
      if (inGateway(lx, lz)) return true;
      if (lz < -d.back + 0.8) return false;
      if (Math.abs(lx - plan.tower.x) < plan.tower.half + 0.6 && lz < plan.tower.front + 0.6) return false;
      return !plan.bastions.some((b) => Math.hypot(lx - b.x, lz - b.z) < b.r + 0.7);
    },
    floor: (x, z) => {
      const [lx, lz] = intoBackdrop(x, z, turn);
      return onBridge(lx, lz) || inGateway(lx, lz) ? DECK : null;
    },
  };
}

const at = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const UP = new Vector3(0, 1, 0);

/** A box from `min` to `max`, cut into cells about `cell` m across (so its weathering has vertices to lie on). */
function box(min: [number, number, number], max: [number, number, number], cell = 0): BoxGeometry {
  const s = [max[0] - min[0], max[1] - min[1], max[2] - min[2]] as const;
  const seg = (v: number) => (cell > 0 ? Math.max(1, Math.min(120, Math.ceil(v / cell))) : 1);
  const g = new BoxGeometry(s[0], s[1], s[2], seg(s[0]), seg(s[1]), seg(s[2]));
  g.translate((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
  return g;
}

/** Weathers a built mesh in its vertex colours: darker at its foot, streaked down from its top, mottled. */
function weather(mesh: Mesh, seed: number): void {
  const g = mesh.geometry;
  const p = g.getAttribute('position');
  const colours = new Float32Array(p.count * 3);
  for (let v = 0; v < p.count; v++) {
    const x = p.getX(v);
    const y = p.getY(v);
    const z = p.getZ(v);
    const t = Math.min(1, Math.max(0, (y - FOOT) / 6));
    const foot = 0.72 + 0.28 * t * t * (3 - 2 * t);
    const streak = 1 - 0.16 * Math.max(0, fbm2((x + z) * 0.45, y * 0.05, seed, 3));
    const mottle = 0.93 + 0.07 * fbm2((x - z) * 1.1, y * 1.1, seed + 9, 2);
    const k = foot * streak * mottle;
    colours.set([k, k, k], v * 3);
  }
  g.setAttribute('color', new BufferAttribute(colours, 3));
}

/** A lotus-bud merlon (its foot at the origin, its face towards +Z). */
function merlonGeometry(): BufferGeometry {
  const body = new BoxGeometry(0.74, 0.95, 0.5).translate(0, 0.475, 0);
  const bud = new ConeGeometry(0.37, 0.62, 10).translate(0, 0.95 + 0.31, 0);
  const tip = new SphereGeometry(0.09, 8, 6).translate(0, 1.62, 0);
  const m = mergeGeometries([body.toNonIndexed(), bud.toNonIndexed(), tip.toNonIndexed()].map((g) => (g.deleteAttribute('uv'), g)))!;
  return m;
}

/** A miniature pavilion on a tier's cornice (a gopuram's kuta): a cell under a little dome. */
function kutaGeometry(): BufferGeometry {
  const cell = new BoxGeometry(0.66, 0.7, 0.66).translate(0, 0.35, 0);
  const dome = new SphereGeometry(0.4, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.7, 0);
  const tip = new ConeGeometry(0.08, 0.3, 6).translate(0, 1.22, 0);
  return mergeGeometries([cell.toNonIndexed(), dome.toNonIndexed(), tip.toNonIndexed()].map((g) => (g.deleteAttribute('uv'), g)))!;
}

/** A scroll: an architrave's end rolled up, a short drum across its face (radius, length along z). */
function scroll(r: number, length: number): BufferGeometry {
  return new CylinderGeometry(r, r, length, 16).rotateX(Math.PI / 2);
}

/** A pot finial (kalasha): a gold pot and its point, `s` m tall. */
function kalasha(b: Batch, m: Material, x: number, y: number, z: number, s: number): void {
  b.add(new SphereGeometry(0.3 * s, 10, 8), m, at(x, y + 0.3 * s, z));
  b.add(new CylinderGeometry(0.1 * s, 0.18 * s, 0.2 * s, 10), m, at(x, y + 0.66 * s, z));
  b.add(new ConeGeometry(0.12 * s, 0.34 * s, 10), m, at(x, y + 0.93 * s, z));
}

/** A pennant on a pole: the pole's foot at (x, y, z), flying towards +x. */
function pennant(b: Batch, pole: Material, x: number, y: number, z: number, h: number): Matrix4 {
  b.add(new CylinderGeometry(0.045, 0.06, h, 6), pole, at(x, y + h / 2, z));
  return at(x, y + h - 0.12, z);
}

/** The rampart as meshes: the merlons, gems, pavilions and pennants instanced, the rest one mesh a material. */
export function rampartMeshes(d: RampartDef, light: boolean, seed = 7): HallMeshes {
  const plan = rampartPlan(d);
  const gold = new MeshStandardMaterial({ color: d.gold, roughness: 0.46, metalness: 0.62, vertexColors: true });
  const gilt = new MeshStandardMaterial({ color: new Color(d.gold).multiplyScalar(1.08), roughness: 0.3, metalness: 0.9 });
  const stone = new MeshStandardMaterial({ color: d.stone, roughness: 0.92, metalness: 0, vertexColors: true });
  const white = new MeshStandardMaterial({ color: d.white, roughness: 0.82, metalness: 0, vertexColors: true });
  const whitePlain = new MeshStandardMaterial({ color: new Color(d.white).multiplyScalar(0.92), roughness: 0.82, metalness: 0 });
  // A niche's shadowed back: the white in shade, not a hole.
  const niche = new MeshStandardMaterial({ color: new Color(d.white).multiplyScalar(0.48), roughness: 0.9, metalness: 0 });
  const wood = new MeshStandardMaterial({ color: '#3a2618', roughness: 0.82, metalness: 0 });
  const iron = new MeshStandardMaterial({ color: '#2d2c2b', roughness: 0.5, metalness: 0.8 });
  const gems = new MeshStandardMaterial({ roughness: 0.22, metalness: 0.1 });
  const cloth = new MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: DoubleSide });
  const materials: Material[] = [gold, gilt, stone, white, whitePlain, niche, wood, iron, gems, cloth];
  const meshes: Object3D[] = [];
  const geometries: BufferGeometry[] = [];
  const noPick = () => undefined;
  const b = new Batch();
  const face = -d.back;
  const back = face - d.thick;
  const top = d.height;
  const { tower: T, gateway: G } = plan;

  // Instanced details, gathered as they are placed.
  const merlons: Matrix4[] = [];
  const gemSpots: { m: Matrix4; c: Color }[] = [];
  const kutas: Matrix4[] = [];
  const flags: { m: Matrix4; c: Color; size: number }[] = [];
  const gemColours = d.gems.map((c) => new Color(c));
  const bannerColours = d.banners.map((c) => new Color(c));
  let gemCount = 0;
  const gem = (x: number, y: number, z: number, n: [number, number, number]) => {
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(...n));
    gemSpots.push({ m: new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(1, 1, 0.55)), c: gemColours[gemCount++ % gemColours.length]! });
  };
  const merlon = (x: number, y: number, z: number, facing: number) => merlons.push(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(UP, facing), new Vector3(1, 1, 1)));
  let flagCount = 0;
  const flag = (m: Matrix4, size: number) => flags.push({ m, c: bannerColours[flagCount++ % bannerColours.length]!, size });

  // ---- The wall's runs, and its returns at the ends -------------------------------------------
  const runAlongX = (x0: number, x1: number) => {
    if (x1 - x0 < 0.5) return;
    b.add(box([x0, FOOT, back], [x1, PLINTH - 0.5, face + 0.45], 1.4), stone);
    b.add(box([x0, PLINTH - 0.5, back], [x1, PLINTH, face + 0.25], 1.4), stone);
    b.add(box([x0, PLINTH, back], [x1, top, face], 1.1), gold);
    // A moulding at the gold's foot, pilasters, the gem frieze under a projecting cornice.
    b.add(box([x0, PLINTH, face], [x1, PLINTH + 0.32, face + 0.18]), gilt);
    for (let x = x0 + 1.25; x < x1 - 0.6; x += 2.5) b.add(box([x - 0.28, PLINTH + 0.32, face], [x + 0.28, top - 1.35, face + 0.14], 1.2), gold);
    b.add(box([x0, top - 1.35, face], [x1, top - 1.0, face + 0.42]), gilt);
    b.add(box([x0, top - 2.25, face], [x1, top - 2.1, face + 0.1]), gilt);
    b.add(box([x0, top - 2.75, face], [x1, top - 2.6, face + 0.1]), gilt);
    if (!light) for (let x = x0 + 0.5; x < x1 - 0.2; x += 0.85) gem(x, top - 2.43, face + 0.06, [0, 0, 1]);
    // The parapet and its merlons; a lower parapet along the walkway's inner edge.
    b.add(box([x0, top, face - 0.55], [x1, top + 0.55, face]), gold);
    for (let x = x0 + 0.62; x < x1 - 0.3; x += 1.24) merlon(x, top + 0.55, face - 0.27, 0);
    b.add(box([x0, top, back], [x1, top + 0.8, back + 0.4]), gold);
  };
  for (const [x0, x1] of plan.runs) runAlongX(x0, x1);
  for (const s of [-1, 1]) {
    // The wall turns back at each end, its outer face towards the side.
    const x0 = s > 0 ? d.half - d.thick / 2 : -d.half - d.thick / 2;
    const x1 = x0 + d.thick;
    const z0 = face - 34;
    b.add(box([x0, FOOT, z0], [x1, PLINTH, face], 1.4), stone);
    b.add(box([x0, PLINTH, z0], [x1, top, face - 0.5], 1.1), gold);
    const outer = s > 0 ? x1 : x0;
    b.add(box([Math.min(outer, outer + s * 0.42), top - 1.35, z0], [Math.max(outer, outer + s * 0.42), top - 1.0, face - 0.5]), gilt);
    for (let z = face - 1.2; z > z0 + 0.3; z -= 1.24) merlon(outer - s * 0.27, top, z, (s * Math.PI) / 2);
  }

  // ---- The bastions: round, on stone footings, crowned with merlons, a pavilion and a pennant ---
  for (const bs of plan.bastions) {
    const h = top + BASTION_RISE;
    b.add(new CylinderGeometry(bs.r + 0.4, bs.r + 0.55, PLINTH - FOOT, 32, 4), stone, at(bs.x, (FOOT + PLINTH) / 2, bs.z));
    b.add(new CylinderGeometry(bs.r, bs.r + 0.08, h - PLINTH, 32, 10), gold, at(bs.x, (PLINTH + h) / 2, bs.z));
    b.add(new CylinderGeometry(bs.r + 0.16, bs.r + 0.16, 0.3, 32), gilt, at(bs.x, PLINTH + 0.15, bs.z));
    b.add(new CylinderGeometry(bs.r + 0.4, bs.r + 0.4, 0.34, 32), gilt, at(bs.x, h - 1.15, bs.z));
    b.add(new CylinderGeometry(bs.r + 0.06, bs.r + 0.06, 0.14, 32), gilt, at(bs.x, h - 2.35, bs.z));
    const ring = Math.round((2 * Math.PI * bs.r) / 1.24);
    for (let k = 0; k < ring; k++) {
      const a = (k / ring) * Math.PI * 2;
      const [sx, cz] = [Math.sin(a), Math.cos(a)];
      merlon(bs.x + sx * (bs.r - 0.25), h, bs.z + cz * (bs.r - 0.25), a);
      // Gems round the front of it, under the cornice.
      if (!light && cz > -0.2) gem(bs.x + sx * (bs.r + 0.1), h - 1.75, bs.z + cz * (bs.r + 0.1), [sx, 0, cz]);
    }
    if (!light) {
      // A guards' pavilion (chhatri, 3.16's buildings on the rampart): four gold posts, a slab, a white dome, a pot.
      for (const [px, pz] of [
        [-0.95, -0.95],
        [0.95, -0.95],
        [-0.95, 0.95],
        [0.95, 0.95],
      ] as const)
        b.add(new CylinderGeometry(0.1, 0.12, 2.1, 8), gilt, at(bs.x + px, h + 1.05, bs.z + pz));
      b.add(new BoxGeometry(2.7, 0.22, 2.7), white, at(bs.x, h + 2.2, bs.z));
      b.add(new SphereGeometry(1.28, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), white, at(bs.x, h + 2.31, bs.z));
      kalasha(b, gilt, bs.x, h + 3.55, bs.z, 0.9);
      flag(pennant(b, gilt, bs.x + bs.r * 0.62, h, bs.z + bs.r * 0.35, 5.2), 1);
    }
  }

  // ---- The gate tower: the portal, its golden arch, the doors thrown open; the tiers, the vault ---
  const W = T.half * 2;
  const depth = T.front - T.rear;
  {
    // The portal: a block pierced by the arched gateway (an outline extruded front to back).
    const s = new Shape();
    s.moveTo(-T.half, FOOT);
    s.lineTo(-G.half, FOOT);
    s.lineTo(-G.half, G.spring);
    s.absarc(0, G.spring, G.half, Math.PI, 0, true);
    s.lineTo(G.half, FOOT);
    s.lineTo(T.half, FOOT);
    s.lineTo(T.half, T.portal);
    s.lineTo(-T.half, T.portal);
    s.closePath();
    const portal = new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 20 });
    b.add(portal, white, at(T.x, 0, T.rear));
    // Its footing, either side of the gateway; the gateway's floor.
    for (const sx of [-1, 1]) {
      const [x0, x1] = sx < 0 ? [T.x - T.half - 0.35, T.x - G.half] : [T.x + G.half, T.x + T.half + 0.35];
      b.add(box([x0, FOOT, T.rear], [x1, PLINTH, T.front + 0.35], 1.4), stone);
    }
    b.add(box([T.x - G.half, FOOT, T.rear], [T.x + G.half, DECK, T.front + 0.1]), stone);
    // Gold bands round the portal, white pilasters up its face, its top a cornice lined with little pavilions.
    for (const y of [PLINTH, T.portal - 0.4]) b.add(box([T.x - T.half - 0.12, y, T.rear - 0.12], [T.x + T.half + 0.12, y + 0.4, T.front + 0.12]), gilt);
    b.add(box([T.x - T.half - 0.12, T.portal - 2.2, T.front], [T.x + T.half + 0.12, T.portal - 2.0, T.front + 0.16]), gilt);
    for (const px of [-T.half + 0.5, -G.half - 3.9, G.half + 3.9, T.half - 0.5]) b.add(box([T.x + px - 0.4, PLINTH + 0.4, T.front], [T.x + px + 0.4, T.portal - 2.2, T.front + 0.22], 1), white);
    if (!light) {
      for (let px = -T.half + 0.9; px <= T.half - 0.8; px += 1.7) kutas.push(at(T.x + px, T.portal, T.front - 0.2));
      for (let px = -T.half + 1.2; px <= T.half - 1; px += 1.15) gem(T.x + px, T.portal - 1.1, T.front + 0.03, [0, 0, 1]);
    }
    // The golden arch (torana) framing the gateway: jambs, a double arch, a lintel with upturned ends and pots.
    const fz = T.front + 0.16;
    for (const sx of [-1, 1]) b.add(box([T.x + sx * G.half - 0.34, DECK, fz - 0.16], [T.x + sx * G.half + 0.34, G.spring, fz + 0.22]), gilt);
    const inner = new TorusGeometry(G.half + 0.02, 0.3, 10, 36, Math.PI);
    b.add(inner, gilt, at(T.x, G.spring, fz));
    b.add(new TorusGeometry(G.half + 0.85, 0.18, 8, 36, Math.PI), gilt, at(T.x, G.spring, fz + 0.02));
    const lintel = G.crown + 1.55;
    b.add(box([T.x - G.half - 1.6, lintel, fz - 0.2], [T.x + G.half + 1.6, lintel + 0.5, fz + 0.3]), gilt);
    // Its ends rolled into scrolls (as a torana's architraves' are).
    for (const sx of [-1, 1]) b.add(scroll(0.36, 0.56), gilt, at(T.x + sx * (G.half + 1.6), lintel + 0.25, fz + 0.05));
    for (const dx of [-1.8, 0, 1.8]) kalasha(b, gilt, T.x + dx, lintel + 0.5, fz + 0.05, dx === 0 ? 1.3 : 0.9);
    // Niches either side of the arch, above the jambs.
    if (!light)
      for (const sx of [-1, 1]) {
        const nx = T.x + sx * (G.half + 2.4);
        b.add(box([nx - 0.6, G.spring - 1.2, T.front], [nx + 0.6, G.spring + 1.3, T.front + 0.04]), niche);
        b.add(box([nx - 0.78, G.spring + 1.3, T.front], [nx + 0.78, G.spring + 1.5, T.front + 0.14]), gilt);
      }
    // The doors, thrown open inward against the passage's walls: planks, iron bands and spikes against elephants.
    const leafW = G.half - 0.05;
    const leafH = G.spring + 0.4;
    const hingeZ = -d.back - 0.6;
    for (const sx of [-1, 1]) {
      // Swung back into the city (−z), each leaf against its side of the passage.
      const swing = new Matrix4().makeRotationY(-sx * 1.35);
      const hinge = at(T.x + sx * (G.half - 0.25), DECK, hingeZ);
      const leaf = (g: BufferGeometry, m: Material, local: Matrix4) => b.add(g, m, hinge.clone().multiply(swing).multiply(local));
      leaf(new BoxGeometry(leafW, leafH, 0.32), wood, at((-sx * leafW) / 2, leafH / 2, 0));
      for (const y of [0.7, leafH * 0.5, leafH - 0.7]) leaf(new BoxGeometry(leafW, 0.16, 0.38), iron, at((-sx * leafW) / 2, y, 0));
      if (!light)
        for (let row = 0; row < 4; row++)
          for (let col = 0; col < 3; col++) {
            const lx = -sx * (leafW * (0.2 + 0.3 * col));
            leaf(new ConeGeometry(0.07, 0.34, 6).rotateX(Math.PI / 2), iron, at(lx, 1.6 + row * 1.2, 0.33));
          }
    }
    // The huge bar that locks them (3.11), lifted off and laid along the passage.
    b.add(box([T.x + G.half - 0.75, DECK, T.rear + 1], [T.x + G.half - 0.3, DECK + 0.45, hingeZ - 1]), wood);
    // Shataghnis kept at the gate (3.13): spiked iron logs racked on the portal's parapet.
    if (!light) {
      const log = BATTLE_BUILDERS.shataghni!();
      for (const dx of [-3.4, -1.15, 1.15, 3.4]) b.addObject(log, new Matrix4().compose(new Vector3(T.x + dx + 0.5, T.portal + 0.35, T.front - 0.6), new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2), new Vector3(1.35, 1.35, 1.35)));
    }

    // The tiers, narrowing upward like a gopuram: white, each under a gold cornice lined with little pavilions.
    const tiers = 4;
    const rise = (T.top - 3 - T.portal) / tiers;
    let y = T.portal;
    let tw = W * 0.9;
    let td = depth * 0.78;
    const mid = (T.front + T.rear) / 2;
    for (let k = 0; k < tiers; k++) {
      b.add(box([T.x - tw / 2, y, mid - td / 2], [T.x + tw / 2, y + rise - 0.36, mid + td / 2], 1), white);
      b.add(box([T.x - tw / 2 - 0.3, y + rise - 0.36, mid - td / 2 - 0.3], [T.x + tw / 2 + 0.3, y + rise, mid + td / 2 + 0.3]), gilt);
      if (!light) {
        // A row of shaded niches on its front and back, a pavilion every so often along its cornice.
        const n = Math.max(2, Math.floor(tw / 1.9));
        for (let i = 0; i < n; i++) {
          const nx = T.x - tw / 2 + (tw * (i + 0.5)) / n;
          for (const fzz of [mid + td / 2, mid - td / 2 - 0.04]) b.add(box([nx - 0.26, y + rise * 0.22, fzz], [nx + 0.26, y + rise * 0.22 + Math.min(1.3, rise * 0.5), fzz + 0.04]), niche);
          for (const kz of [mid + td / 2 - 0.1, mid - td / 2 + 0.1]) kutas.push(at(nx, y + rise, kz));
        }
        for (const sx of [-1, 1]) kutas.push(at(T.x + sx * (tw / 2 - 0.1), y + rise, mid));
      }
      y += rise;
      tw *= 0.82;
      td *= 0.8;
    }
    // The crowning vault (a wagon roof, its axis across), gold, pots along its ridge, a great pennant.
    const vr = Math.min(td / 2 + 0.3, 2.6);
    // Half a cylinder, its curve up once laid across.
    const vault = new CylinderGeometry(vr, vr, tw + 0.6, 24, 1, false, 0, Math.PI);
    vault.rotateZ(Math.PI / 2);
    b.add(vault, gilt, at(T.x, y, mid));
    for (const sx of [-1, 1]) b.add(new TorusGeometry(vr * 0.55, 0.12, 6, 20, Math.PI), gilt, new Matrix4().makeTranslation(T.x + sx * (tw / 2 + 0.32), y + 0.15, mid).multiply(new Matrix4().makeRotationY(Math.PI / 2)));
    const pots = 5;
    for (let i = 0; i < pots; i++) kalasha(b, gilt, T.x - tw / 2 + (tw * (i + 0.5)) / pots, y + vr - 0.1, mid, 1.1);
    if (!light) flag(pennant(b, gilt, T.x + tw / 2 + 0.2, y + 0.6, mid, 7), 1.8);
  }

  // ---- The bridge over the moat: stone on piers, gold pillars on pedestals along it, a torana at its end ---
  if (plan.bridge) {
    const { half: bh, from, to } = plan.bridge;
    b.add(box([T.x - bh, DECK - 0.55, from], [T.x + bh, DECK, to], 1.2), stone);
    for (let z = from + 2; z < to - 1; z += 2.8) b.add(box([T.x - bh + 0.3, FOOT, z - 0.6], [T.x + bh - 0.3, DECK - 0.55, z + 0.6]), stone);
    for (const sx of [-1, 1]) {
      const kx = T.x + sx * (bh - 0.2);
      b.add(box([kx - 0.2, DECK, from], [kx + 0.2, DECK + 0.32, to]), stone);
      const posts: number[] = [];
      for (let z = from + 1.2; z <= to - 0.4; z += 2.2) posts.push(z);
      for (const z of posts) {
        b.add(new BoxGeometry(0.58, 0.5, 0.58), stone, at(kx, DECK + 0.57, z));
        b.add(new CylinderGeometry(0.12, 0.15, 1.5, 10), gilt, at(kx, DECK + 1.57, z));
        b.add(new SphereGeometry(0.17, 10, 8), gilt, at(kx, DECK + 2.4, z));
      }
      if (!light) b.add(box([kx - 0.05, DECK + 1.9, posts[0]!], [kx + 0.05, DECK + 1.98, posts.at(-1)!]), gilt);
    }
    // The torana at the bridge's end (42.17's golden arches): two posts and three architraves with curling ends.
    const tz = to - 0.5;
    const span = bh + 1.3;
    for (const sx of [-1, 1]) {
      b.add(box([T.x + sx * (bh + 0.25) - 0.24, DECK, tz - 0.24], [T.x + sx * (bh + 0.25) + 0.24, DECK + 6.6, tz + 0.24]), gilt);
      b.add(box([T.x + sx * (bh + 0.25) - 0.42, DECK, tz - 0.42], [T.x + sx * (bh + 0.25) + 0.42, DECK + 0.5, tz + 0.42]), stone);
    }
    for (const [k, y] of [DECK + 5.0, DECK + 5.75, DECK + 6.5].entries()) {
      const sp = span - k * 0.2;
      b.add(box([T.x - sp, y, tz - 0.17], [T.x + sp, y + 0.28, tz + 0.17]), gilt);
      for (const sx of [-1, 1]) b.add(scroll(0.24, 0.4), gilt, at(T.x + sx * sp, y + 0.14, tz));
    }
    kalasha(b, gilt, T.x, DECK + 6.84, tz, 1.2);
    for (const sx of [-1, 1]) kalasha(b, gilt, T.x + sx * (bh + 0.25), DECK + 6.84, tz, 0.9);
  }

  // ---- Built: one mesh a material, the gold, stone and white weathered ---------------------------
  const built = b.build();
  for (const mesh of [...built.children] as Mesh[]) {
    if ((mesh.material as MeshStandardMaterial).vertexColors && !mesh.geometry.getAttribute('color')) weather(mesh, seed);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.name = 'akriti-set-hall';
    mesh.userData.label = 'Rampart';
    mesh.raycast = noPick;
    meshes.push(mesh);
    geometries.push(mesh.geometry);
  }
  // The shataghnis came in their own materials (shared with the weapon): not ours to dispose.

  const instanced = (label: string, geometry: BufferGeometry, material: Material, list: { m: Matrix4; c?: Color }[]) => {
    if (!list.length) return;
    const mesh = new InstancedMesh(geometry, material, list.length);
    list.forEach((s, i) => {
      mesh.setMatrixAt(i, s.m);
      if (s.c) mesh.setColorAt(i, s.c);
    });
    mesh.name = 'akriti-set-hall';
    mesh.userData.label = label;
    mesh.receiveShadow = true;
    mesh.raycast = noPick;
    mesh.computeBoundingSphere();
    meshes.push(mesh);
    geometries.push(geometry);
  };
  instanced('Rampart: merlons', merlonGeometry(), gilt, merlons.map((m) => ({ m })));
  instanced('Rampart: gems', new SphereGeometry(0.15, 10, 8), gems, gemSpots);
  instanced('Gate tower: pavilions', kutaGeometry(), whitePlain, kutas.map((m) => ({ m })));
  if (flags.length) {
    const s = new Shape();
    s.moveTo(0, 0);
    s.lineTo(2.3, -0.4);
    s.lineTo(0, -1.0);
    s.closePath();
    const g = new ShapeGeometry(s);
    instanced(
      'Rampart: pennants',
      g,
      cloth,
      flags.map((f) => ({ m: f.m.clone().multiply(new Matrix4().makeScale(f.size, f.size, f.size)).multiply(new Matrix4().makeRotationY(-0.35)), c: f.c })),
    );
  }

  return {
    meshes,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const m of meshes) if (m instanceof InstancedMesh) m.dispose();
    },
  };
}
