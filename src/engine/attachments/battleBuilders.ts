import { Box3, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3, type Group as GroupT, type Object3D } from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PEAK, ROCK_SHAPES, type RockFace, type RockKind, type RockShape } from '../../data/assets/rocks';
import type { Vec3 } from '../../types/pose';
import { fbm3, rng } from '../sets/noise';
import { HOLD_SURFACES } from '../../data/presets/handShapes';
import { ASSET_MATERIALS, mat } from './assetKit';
import { WEAPON_BUILDERS } from './weaponBuilders';
import { CORE, FOLIAGE, leaves, merged, type Clump } from './sceneryBuilders';
import { swayFromHeight, windSway } from '../materials/foliageWind';

/**
 * The vanaras' weapons and the field after a battle (Phase 15.3): stones, boulders, a slab, a
 * mountain's peak, uprooted trees, and the wreckage a battle leaves. Procedural, from fixed seeds,
 * so each is the same every time it is built.
 *
 * A rock is a lumpy, rounded (or squared-off) mass with faces chipped off it, in the colours of
 * its stone: mottled and grained, darker in its hollows, the chipped faces paler (fresh stone),
 * lichen on the faces turned up. The faces a hand rests on are exactly flat, at the points the
 * catalogue gives (`rocks.ts`), so an open hand lies on them as it is posed.
 */

/** One vertex-coloured material for every rock (its colours are in the geometry). */
export const STONE = Object.assign(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), { name: 'stone' });

interface Palette {
  dark: string;
  light: string;
  fresh: string;
  lichen: string | null;
  lichenWarm: string | null;
}

const PALETTES: Record<RockKind, Palette> = {
  /** Grey-buff granite, the rock of the south's hills. */
  granite: { dark: '#5b554d', light: '#a29a8c', fresh: '#b9b1a2', lichen: '#8d9560', lichenWarm: '#b7a46a' },
  /** Red laterite. */
  laterite: { dark: '#5e3522', light: '#9a6246', fresh: '#b07656', lichen: '#7d7a4a', lichenWarm: null },
  /** A clod of earth, as it comes up with a tree's roots. */
  earth: { dark: '#3d2c1e', light: '#7e5f3f', fresh: '#6b5036', lichen: null, lichenWarm: null },
  /** Granite weathered round in the sun and rain, warm buff and rose: the boulders heaped on Hampi's hills. */
  tor: { dark: '#4a372d', light: '#a47e66', fresh: '#b8917a', lichen: '#5f604a', lichenWarm: '#8c7b55' },
};

const v = (a: Vec3) => new Vector3(...a);
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * A rock's geometry (item frame), non-indexed so chipped faces keep their crisp edges: each
 * triangle lying wholly on a flat face takes the face's normal, the rest are smooth.
 */
export function rockGeometry(shape: RockShape): BufferGeometry {
  const rand = rng(shape.seed * 7919 + 1);
  const ico = new IcosahedronGeometry(1, shape.detail);
  ico.deleteAttribute('normal');
  ico.deleteAttribute('uv');
  const g = mergeVertices(ico);
  ico.dispose();
  const pos = g.getAttribute('position');
  const n = pos.count;
  const c = v(shape.centre);
  const half = v(shape.size).multiplyScalar(0.5);
  const e = shape.squareness;
  const seed = shape.seed;
  const turn = ((shape.turn ?? 0) * Math.PI) / 180;
  const Z = new Vector3(0, 0, 1);
  const P: Vector3[] = [];
  /** How far each point stands out of the rock's mean surface (its hollows darker). */
  const swell: number[] = [];
  for (let i = 0; i < n; i++) {
    const u = new Vector3().fromBufferAttribute(pos, i).normalize();
    // The (super)ellipsoid's radius that way.
    const rho = Math.pow(Math.abs(u.x / half.x) ** e + Math.abs(u.y / half.y) ** e + Math.abs(u.z / half.z) ** e, -1 / e);
    const low = fbm3(u.x * 1.5 + 3, u.y * 1.5, u.z * 1.5, seed, 3) - 0.5;
    const fine = fbm3(u.x * 5, u.y * 5, u.z * 5 + 7, seed + 1, 3) - 0.5;
    const k = 1 + shape.lumps * (1.5 * low + 0.45 * fine);
    swell.push((k - 1) / Math.max(1e-6, shape.lumps));
    const p = u.multiplyScalar(rho * k);
    // Narrower towards the top (a crag), from its base where it has one.
    const bottom = shape.base !== undefined ? shape.base - c.y : -half.y;
    const t = Math.min(1, Math.max(0, (p.y - bottom) / (half.y - bottom)));
    const s = 1 - shape.taper * t ** 1.25;
    p.x *= s;
    p.z *= s;
    // Turned in the item's frame (a slab lifted on palms turned in).
    P.push(p.applyAxisAngle(Z, turn).add(c));
  }

  /** Which flat face each point lies on (−1: none). */
  const on = new Int32Array(n).fill(-1);
  const planes: { at: Vector3; normal: Vector3; hand: boolean }[] = [];
  const clip = (at: Vector3, normal: Vector3, hand: boolean) => {
    const id = planes.push({ at, normal, hand }) - 1;
    for (let i = 0; i < n; i++) {
      const d = P[i]!.clone().sub(at).dot(normal);
      if (d > -1e-5) {
        P[i]!.addScaledVector(normal, -d);
        on[i] = id;
      }
    }
  };

  // The base's way down (the rock's own, turned with it).
  const baseNormal = new Vector3(0, -1, 0).applyAxisAngle(Z, turn);
  // Chipped faces, away from where the hands go.
  const hands = Object.values(shape.faces).filter(Boolean) as RockFace[];
  for (let k = 0, tries = 0; k < shape.chips && tries < shape.chips * 20; tries++) {
    const a = rand() * Math.PI * 2;
    const z = rand() * 2 - 1;
    const normal = new Vector3(Math.sqrt(1 - z * z) * Math.cos(a), z, Math.sqrt(1 - z * z) * Math.sin(a));
    if (hands.some((f) => normal.dot(v(f.normal)) > 0.6)) continue;
    if (shape.base !== undefined && normal.dot(baseNormal) > 0.6) continue;
    let support = -Infinity;
    for (const p of P) support = Math.max(support, p.clone().sub(c).dot(normal));
    const depth = support * (0.03 + 0.08 * rand());
    clip(c.clone().addScaledVector(normal, support - depth), normal, false);
    k++;
  }

  // A level, broken base.
  if (shape.base !== undefined) clip(c.clone().add(new Vector3(0, shape.base - c.y, 0).applyAxisAngle(Z, turn)), baseNormal, false);

  // The faces hands rest on: the surface near each face's point (a palm wide, a few centimetres
  // deep) swelled out to its plane, so the face is there wherever the rock's lumps fall, then cut flat.
  for (const f of hands) {
    const at = v(f.at);
    const normal = v(f.normal).normalize();
    for (const p of P) {
      const d = p.clone().sub(at).dot(normal);
      if (d >= 0 || d < -0.06) continue;
      const lateral = p.clone().sub(at).addScaledVector(normal, -d).length();
      const w = (1 - smoothstep(0.075, 0.11, lateral)) * (1 - smoothstep(0.035, 0.06, -d));
      if (w > 0) p.addScaledVector(normal, (-d + 0.002) * w);
    }
    clip(at, normal, true);
  }

  // A stone in the fist: kept within the ball the fingers close on, except on its free side.
  if (shape.within) {
    const { radius, free } = shape.within;
    for (const p of P) {
      const d = p.clone().sub(c);
      if (d.y < free && d.length() > radius) p.copy(c).addScaledVector(d.normalize(), radius);
    }
  }

  for (let i = 0; i < n; i++) pos.setXYZ(i, P[i]!.x, P[i]!.y, P[i]!.z);
  g.computeVertexNormals();
  const nrm = g.getAttribute('normal');

  // Colours: mottled and grained, darker in the hollows and underneath, chipped faces paler, lichen on top.
  const pal = PALETTES[shape.kind];
  const dark = new Color(pal.dark);
  const light = new Color(pal.light);
  const fresh = new Color(pal.fresh);
  const lichen = pal.lichen ? new Color(pal.lichen) : null;
  const warm = pal.lichenWarm ? new Color(pal.lichenWarm) : null;
  let minY = Infinity;
  for (const p of P) minY = Math.min(minY, p.y);
  const height = shape.size[1];
  const col = new Float32Array(n * 3);
  const cc = new Color();
  for (let i = 0; i < n; i++) {
    const p = P[i]!;
    const mottle = fbm3(p.x * 6, p.y * 6, p.z * 6, seed + 3, 3);
    const grain = fbm3(p.x * 60, p.y * 60, p.z * 60, seed + 4, 2);
    cc.copy(dark).lerp(light, Math.min(1, Math.max(0, 0.15 + 0.75 * mottle + 0.45 * (grain - 0.5))));
    const plane = on[i]! >= 0 ? planes[on[i]!]! : null;
    if (plane && !plane.hand) cc.lerp(fresh, 0.4);
    // Hollows and the underside in shadow of the soil.
    const hollow = plane ? 0 : Math.max(0, -swell[i]!);
    cc.multiplyScalar(1 - 0.22 * Math.min(1, hollow) - 0.18 * (1 - smoothstep(0, 0.18, (p.y - minY) / height)));
    const up = nrm.getY(i);
    if (lichen && up > 0.3 && !plane) {
      const patch = fbm3(p.x * 9 + 11, p.y * 9, p.z * 9, seed + 5, 3);
      const amount = smoothstep(0.56, 0.66, patch) * smoothstep(0.3, 0.6, up);
      cc.lerp(warm && fbm3(p.x * 3, p.y * 3, p.z * 3, seed + 6, 2) > 0.55 ? warm : lichen, 0.75 * amount);
    }
    col[i * 3] = cc.r;
    col[i * 3 + 1] = cc.g;
    col[i * 3 + 2] = cc.b;
  }
  g.setAttribute('color', new BufferAttribute(col, 3));

  // Crisp faces: a triangle wholly on one flat face takes its normal.
  const index = g.index!;
  const faceOf = new Int32Array(index.count / 3);
  for (let t = 0; t < index.count / 3; t++) {
    const [a, b, d] = [index.getX(t * 3), index.getX(t * 3 + 1), index.getX(t * 3 + 2)];
    const fa = on[a]!;
    faceOf[t] = fa >= 0 && fa === on[b] && fa === on[d] ? fa : -1;
  }
  const flat = g.toNonIndexed();
  g.dispose();
  const fn = flat.getAttribute('normal');
  for (let t = 0; t < faceOf.length; t++) {
    const id = faceOf[t]!;
    if (id < 0) continue;
    const nn = planes[id]!.normal;
    for (let j = 0; j < 3; j++) fn.setXYZ(t * 3 + j, nn.x, nn.y, nn.z);
  }
  return flat;
}

/** A rock as a mesh, its colours kept as built. */
function rockMesh(shape: RockShape): Mesh {
  const mesh = new Mesh(rockGeometry(shape), STONE);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.akritiKeepAttributes = true;
  return mesh;
}

/** Bushes and small trees clinging to a peak's ledges (the faces turned up). */
function peakGrowth(rock: BufferGeometry, seed: number): Mesh[] {
  const rand = rng(seed);
  const pos = rock.getAttribute('position');
  const nrm = rock.getAttribute('normal');
  const clumps: Clump[] = [];
  const p = new Vector3();
  const nn = new Vector3();
  for (let tries = 0; clumps.length < 9 && tries < 4000; tries++) {
    const i = Math.floor(rand() * pos.count);
    p.fromBufferAttribute(pos, i);
    nn.fromBufferAttribute(nrm, i);
    // Ledges on the flanks, not the base and not under the hands.
    if (nn.y < 0.45 || p.y < 0.25 || p.y > 1.25) continue;
    if (clumps.some((c) => c.centre.distanceTo(p) < 0.22)) continue;
    const r = 0.07 + rand() * 0.07;
    clumps.push({ centre: p.clone().addScaledVector(nn, r * 0.5), radii: new Vector3(r * 1.2, r * 0.8, r * 1.1) });
  }
  const cores = merged(
    clumps.map((c) => ({ geometry: new SphereGeometry(1, 10, 7), at: c.centre, size: c.radii.clone().multiplyScalar(0.88) })),
    CORE,
  );
  const foliage = new Mesh(leaves(clumps, { density: 1300, height: 1.5 }, rand), FOLIAGE);
  foliage.castShadow = true;
  foliage.receiveShadow = true;
  foliage.userData.akritiKeepAttributes = true;
  return [cores, foliage];
}

const rockItem = (shape: RockShape) => () => {
  const g = new Group();
  g.add(rockMesh(shape));
  return g;
};

/** A few field stones and a boulder sunk in the ground, as a battle leaves them: scenery, its origin on the ground. */
function fieldRocks(): GroupT {
  const g = new Group();
  const rand = rng(57);
  const pieces: [number, number, number, number][] = [
    // x, z, size, sunk (fraction of its height below ground)
    [0, 0, 0.62, 0.3],
    [0.55, 0.22, 0.24, 0.25],
    [-0.5, 0.3, 0.18, 0.2],
    [0.2, -0.48, 0.3, 0.3],
    [-0.35, -0.35, 0.12, 0.15],
  ];
  pieces.forEach(([x, z, size, sunk], i) => {
    const h = size * (0.7 + 0.2 * rand());
    const shape: RockShape = {
      ...ROCK_SHAPES.boulder,
      centre: [x, h * (0.5 - sunk), z],
      size: [size, h, size * (0.8 + 0.3 * rand())],
      faces: {},
      seed: 60 + i * 7,
      detail: size > 0.4 ? 18 : 10,
      chips: 6,
      base: 0,
    };
    g.add(rockMesh(shape));
  });
  return g;
}

// ---- Uprooted trees ---------------------------------------------------------------------------

/** Bark: vertex-coloured (its fissures darker); branches and roots plain. */
/** Bark: a standing tree's sways with the wind (a held tree's trunk has no sway and stays put). */
export const BARK = windSway(Object.assign(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), { name: 'bark' }));
const BRANCH = windSway(mat('#4a3a2c', 0.92));
/** Roots torn out of the ground: paler than the bark, earthy. */
const ROOT = mat('#86684b', 0.95);

/** A bark's colours, and how deep its fissures run (1 a sal's, 0 smooth). */
export interface BarkTones {
  dark: Color;
  light: Color;
  fissures?: number;
}

const SAL_BARK: BarkTones = { dark: new Color('#3a2f26'), light: new Color('#85715b') };

/**
 * A tube along a curve whose radius is `radius(point, u)` (u along it, 0 to 1), with bark: ridges
 * and fissures running along it, sunk into the radius and never standing out past it, so a hand round
 * it rests on its radius. Vertex-coloured, the fissures darker.
 */
export function barkTube(points: Vector3[], radius: (p: Vector3, u: number) => number, seed: number, segments = 90, radial = 16, tones: BarkTones = SAL_BARK): BufferGeometry {
  const curve = new CatmullRomCurve3(points, false, 'centripetal');
  const frames = curve.computeFrenetFrames(segments, false);
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const { dark, light } = tones;
  const deep = tones.fissures ?? 1;
  const c = new Color();
  const p = new Vector3();
  // How many fissures round it: more on a thick trunk (one count along it, so they run unbroken).
  const fissures = Math.round(7 + 35 * Math.max(0, radius(curve.getPointAt(0.5), 0.5) - 0.03));
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    curve.getPointAt(u, p);
    const r = radius(p, u);
    const N = frames.normals[i]!;
    const B = frames.binormals[i]!;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      // Fissures: long, wavering grooves, a few millimetres deep on a branch, over a centimetre
      // on a great trunk, and more of them round it.
      const wave = fbm3(Math.cos(a) * 2, Math.sin(a) * 2, p.y * 3, seed, 2);
      const groove = 0.5 + 0.5 * Math.sin(a * fissures + wave * 6);
      const depth = (Math.min(0.004, r * 0.09) * groove ** 3 + Math.max(0, r - 0.05) * 0.07 * groove ** 2) * deep;
      const rr = r - depth;
      const x = p.x + (N.x * Math.cos(a) + B.x * Math.sin(a)) * rr;
      const y = p.y + (N.y * Math.cos(a) + B.y * Math.sin(a)) * rr;
      const z = p.z + (N.z * Math.cos(a) + B.z * Math.sin(a)) * rr;
      pos.push(x, y, z);
      const tone = 0.55 + 0.35 * fbm3(x * 25, y * 6, z * 25, seed + 1, 3) - 0.45 * groove ** 3 * (0.3 + 0.7 * deep);
      c.copy(dark).lerp(light, Math.min(1, Math.max(0, tone)));
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < segments; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A tapering tube's geometry (branches, roots), merged with others of its material; a ring every `step` metres. */
export function limb(points: Vector3[], r0: number, r1: number, radial = 7, step = 0.05): BufferGeometry {
  const curve = new CatmullRomCurve3(points, false, 'centripetal');
  const segments = Math.max(step > 0.05 ? 3 : 6, Math.round(curve.getLength() / step));
  const geometry = new BufferGeometry();
  const frames = curve.computeFrenetFrames(segments, false);
  const pos: number[] = [];
  const idx: number[] = [];
  const p = new Vector3();
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    curve.getPointAt(u, p);
    const r = r0 + (r1 - r0) * u;
    const N = frames.normals[i]!;
    const B = frames.binormals[i]!;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      pos.push(p.x + (N.x * Math.cos(a) + B.x * Math.sin(a)) * r, p.y + (N.y * Math.cos(a) + B.y * Math.sin(a)) * r, p.z + (N.z * Math.cos(a) + B.z * Math.sin(a)) * r);
    }
  }
  for (let i = 0; i < segments; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return geometry;
}

const meshOf = (geometries: BufferGeometry[], material: MeshStandardMaterial, keep = false): Mesh => {
  const m = new Mesh(mergeGeometries(geometries)!, material);
  for (const g of geometries) g.dispose();
  m.castShadow = true;
  m.receiveShadow = true;
  if (keep) m.userData.akritiKeepAttributes = true;
  return m;
};

export interface TreeSpec {
  /** From the holding hand to the top of the crown, along the trunk (m). */
  length: number;
  /** From the holding hand back to the roots' crown (m). */
  roots: number;
  /** The trunk's radius at the roots' flare. */
  flare: number;
  branches: number;
  /** The crown's spread (m, radius). */
  spread: number;
  seed: number;
}

/** Where the hands take the tree: the trunk is the log hold's 40 cm from this far before the holding hand to this far past it. */
export const TREE_GRIP: readonly [number, number] = [-0.45, 1.0];

/**
 * A great tree torn up by its roots (Valmiki: Hanuman's *aśvakarṇa*, Nila's *sāla*), in a held
 * item's frame: the trunk's axis through the holding hand's palm, +Y along the trunk towards the
 * crown, the roots and the earth they tore out at the other end. Held overhead like a pillar, the
 * trunk lying across both palms; it is the log hold's 40 cm from just before the holding hand to a
 * metre past it, where the other hand goes.
 */
export function buildTree(spec: TreeSpec): GroupT {
  const rand = rng(spec.seed);
  const grip = HOLD_SURFACES.log.radius;
  const [g0, g1] = TREE_GRIP;
  const top = spec.length * 0.93;
  const base = -spec.roots;
  const bend = () => (rand() - 0.5) * 0.25;
  const trunkPoints = [
    new Vector3(0, base, 0),
    new Vector3(0, g0 - 0.6, 0),
    new Vector3(0, g0, 0),
    new Vector3(0, g1, 0),
    // (On the axis a little past the hands too, so the trunk runs straight under both.)
    new Vector3(0, g1 + 0.4, 0),
    new Vector3(bend(), g1 + (top - g1) * 0.4, bend()),
    new Vector3(bend() * 1.5, g1 + (top - g1) * 0.72, bend() * 1.5),
    new Vector3(bend(), top, bend()),
  ];
  // Thick at the roots' flare, the log hold's radius where the hands go, tapering to the crown.
  // (The bark's ridges stand at the hold's radius, a hair inside it: the fingers rest on them.)
  const ridge = grip - 0.003;
  const radius = (y: number) => {
    if (y < g0) return ridge + (spec.flare - ridge) * smoothstep(g0, base, y) ** 1.6 + 0.03 * smoothstep(g0, g0 - 0.8, y);
    if (y <= g1) return ridge;
    return ridge + (0.05 - ridge) * ((y - g1) / (top - g1)) ** 0.9;
  };
  const trunk = new Mesh(barkTube(trunkPoints, (p) => radius(p.y), spec.seed, 160, 56), BARK);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  trunk.userData.akritiKeepAttributes = true;
  const trunkCurve = new CatmullRomCurve3(trunkPoints, false, 'centripetal');
  const onTrunk = (y: number) => trunkCurve.getPointAt(Math.min(1, Math.max(0, (y - base) / (top - base))));

  // Great limbs spiralling round the upper trunk, boughs off them, a clump of leaves at each end.
  const branchGeoms: BufferGeometry[] = [];
  const clumps: Clump[] = [];
  const lowest = g1 + (top - g1) * 0.3;
  for (let k = 0; k < spec.branches; k++) {
    const f = k / Math.max(1, spec.branches - 1);
    const y = lowest + (top - lowest - 0.5) * f;
    const a = k * 2.4 + rand() * 0.6;
    const len = spec.spread * (1.1 - 0.5 * f) * (0.8 + 0.3 * rand());
    const out = new Vector3(Math.cos(a), 0, Math.sin(a));
    const start = onTrunk(y);
    const mid = start.clone().addScaledVector(out, len * 0.5).add(new Vector3(0, len * 0.35, 0));
    const end = start.clone().addScaledVector(out, len).add(new Vector3(0, len * (0.5 + 0.25 * rand()), 0));
    const r0 = Math.max(0.02, radius(y) * 0.55);
    branchGeoms.push(limb([start, mid, end], r0, 0.008, 9));
    const rc = spec.spread * (0.32 + 0.1 * rand()) * (1.1 - 0.35 * f);
    clumps.push({ centre: end.clone().add(new Vector3(0, rc * 0.15, 0)), radii: new Vector3(rc, rc * 0.7, rc * (0.85 + 0.2 * rand())) });
    for (let b = 0; b < 2; b++) {
      const from = start.clone().lerp(end, 0.45 + b * 0.2);
      const turn = a + (b ? 1 : -1) * (0.9 + rand() * 0.5);
      const bough = from.clone().addScaledVector(new Vector3(Math.cos(turn), 0.7, Math.sin(turn)).normalize(), len * (0.35 + 0.15 * rand()));
      branchGeoms.push(limb([from, from.clone().lerp(bough, 0.5).add(new Vector3(0, 0.08, 0)), bough], r0 * 0.45, 0.005, 6));
      const rb = rc * (0.55 + 0.15 * rand());
      clumps.push({ centre: bough.clone(), radii: new Vector3(rb, rb * 0.72, rb) });
    }
  }
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + rand();
    const rc = spec.spread * (0.36 + 0.08 * rand());
    clumps.push({ centre: onTrunk(top).add(new Vector3(Math.cos(a) * rc * 0.5, -rc * 0.3 + k * 0.15, Math.sin(a) * rc * 0.5)), radii: new Vector3(rc, rc * 0.75, rc) });
  }

  // The roots torn out: a sal's, a deep taproot and its laterals. A clod of earth round the trunk's
  // foot, the taproot snapped off below it, the laterals broken off short at its sides, fine roots
  // hanging from it all.
  const ballR = spec.flare * 1.9;
  const ballY = base - 0.22;
  const clods = new Group();
  clods.add(
    rockMesh({
      centre: [0, ballY, 0],
      size: [ballR * 2, 0.95, ballR * 1.85],
      squareness: 2.2,
      taper: 0,
      lumps: 0.3,
      chips: 5,
      seed: spec.seed * 13,
      kind: 'earth',
      detail: 14,
      faces: {},
    }),
  );
  const rootGeoms: BufferGeometry[] = [];
  const wavy = (from: Vector3, dir: Vector3, len: number, r0: number, r1: number, sides: number, wander = 0.22) => {
    const side = new Vector3().crossVectors(dir, Math.abs(dir.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)).normalize();
    const pts = [from.clone()];
    for (let j = 1; j <= 3; j++) pts.push(from.clone().addScaledVector(dir, (len * j) / 3).addScaledVector(side, (rand() - 0.5) * len * wander));
    rootGeoms.push(limb(pts, r0, r1, sides));
  };
  // The taproot, snapped a metre and more below.
  wavy(new Vector3(0, ballY - 0.3, 0), new Vector3((rand() - 0.5) * 0.3, -1, (rand() - 0.5) * 0.3).normalize(), 1.1 + rand() * 0.4, spec.flare * 0.3, spec.flare * 0.12, 9, 0.12);
  // Laterals broken off at the clod's sides: short, blunt, drooping a little.
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2 + rand() * 0.3;
    const out = new Vector3(Math.cos(a), -0.15 - rand() * 0.35, Math.sin(a)).normalize();
    const from = new Vector3(Math.cos(a) * ballR * 0.8, ballY + (rand() - 0.4) * 0.35, Math.sin(a) * ballR * 0.8);
    const r0 = 0.035 + rand() * 0.035;
    wavy(from, out, 0.15 + rand() * 0.3, r0, r0 * 0.6, 8, 0.15);
  }
  // Fine roots hanging from its underside and sides.
  for (let k = 0; k < 70; k++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * ballR * 0.95;
    const from = new Vector3(Math.cos(a) * d, ballY - 0.2 - 0.2 * (1 - d / ballR), Math.sin(a) * d);
    const dir = new Vector3(Math.cos(a) * 0.5 * (d / ballR), -1, Math.sin(a) * 0.5 * (d / ballR)).normalize();
    wavy(from, dir, 0.12 + rand() * 0.38, 0.006 + rand() * 0.008, 0.0015, 4, 0.4);
  }
  // Clods fallen into the roots.
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + rand();
    const d = ballR * (0.55 + rand() * 0.3);
    const size = 0.16 + rand() * 0.12;
    clods.add(
      rockMesh({
        centre: [Math.cos(a) * d, ballY - 0.42 - rand() * 0.1, Math.sin(a) * d],
        size: [size, size * 0.55, size * (0.8 + rand() * 0.3)],
        squareness: 2,
        taper: 0,
        lumps: 0.3,
        chips: 2,
        seed: spec.seed * 13 + k + 1,
        kind: 'earth',
        detail: 6,
        faces: {},
      }),
    );
  }

  const cores = merged(
    clumps.map((c) => ({ geometry: new SphereGeometry(1, 12, 8), at: c.centre, size: c.radii.clone().multiplyScalar(0.86) })),
    CORE,
  );
  const foliage = new Mesh(leaves(clumps, { density: 330, height: spec.length, leafScale: 1.5 }, rand), FOLIAGE);
  foliage.castShadow = true;
  foliage.receiveShadow = true;
  foliage.userData.akritiKeepAttributes = true;

  // Its crown streams in the wind from where the branches leave the trunk; the trunk, held, stays put.
  const branches = meshOf(branchGeoms, BRANCH);
  const sway = { foot: 0, top: spec.length * 1.1, lean: spec.length * 0.05 };
  swayFromHeight(branches.geometry, sway);
  swayFromHeight(cores.geometry, sway);
  swayFromHeight(foliage.geometry, { ...sway, flutter: 0.09 });

  const g = new Group();
  g.add(trunk, branches, meshOf(rootGeoms, ROOT), clods, cores, foliage);
  return g;
}

// ---- The rakshasas' shataghni -------------------------------------------------------------------

/** Black iron (Valmiki: *kālāyasa*), darker and rougher than a mace's forged iron. */
const BLACK_IRON = Object.assign(mat('#2e2c2b', 0.55, 0.85), { name: 'black-iron' });

/**
 * The *śataghnī*, "the hundred-killer" (Yuddha Kanda 3.13: "made of black iron, sharpened"): a heavy
 * log on a haft, bound with iron bands and studded all over with iron spikes, a spike crowning its
 * end. Held by the haft (the Grip's shaft) at the origin, +Y up the haft into the log; the other hand
 * below the first.
 */
function shataghni(): GroupT {
  const g = new Group();
  // The haft, a knob at its foot; the log swelling out of it.
  const profile = [
    [0, -0.3],
    [0.022, -0.29],
    [0.024, -0.265],
    [0.014, -0.24],
    [0.014, 0.26],
    [0.03, 0.34],
    [0.064, 0.48],
    [0.074, 0.62],
    [0.078, 1.2],
    [0.07, 1.3],
    [0.045, 1.35],
    [0, 1.37],
  ].map(([r, y]) => new Vector2(r!, y!));
  const log = new Mesh(new LatheGeometry(profile, 18), ASSET_MATERIALS.wood);
  log.castShadow = true;
  log.receiveShadow = true;
  g.add(log);
  // Iron bands.
  const bands: BufferGeometry[] = [];
  for (const [y, r] of [
    [0.45, 0.062],
    [0.82, 0.08],
    [1.24, 0.077],
  ] as const) {
    const t = new TorusGeometry(r, 0.009, 6, 28);
    t.rotateX(Math.PI / 2);
    t.translate(0, y, 0);
    bands.push(t);
  }
  // Spikes in staggered rings, pointing out; one crowning the end.
  const spike = new ConeGeometry(0.011, 0.075, 7);
  spike.translate(0, 0.0375, 0);
  const up = new Vector3(0, 1, 0);
  for (let ring = 0; ring < 9; ring++) {
    const y = 0.56 + ring * 0.085;
    for (let k = 0; k < 7; k++) {
      const a = ((k + (ring % 2) * 0.5) / 7) * Math.PI * 2;
      const out = new Vector3(Math.cos(a), 0.12, Math.sin(a)).normalize();
      const at = new Vector3(Math.cos(a) * 0.074, y, Math.sin(a) * 0.074);
      bands.push(spike.clone().applyMatrix4(new Matrix4().compose(at, new Quaternion().setFromUnitVectors(up, out), new Vector3(1, 1, 1))));
    }
  }
  bands.push(spike.clone().applyMatrix4(new Matrix4().makeTranslation(0, 1.36, 0)));
  const iron = new Mesh(mergeGeometries(bands.map((b) => (b.index ? b.toNonIndexed() : b)).map((b) => {
    b.deleteAttribute('uv');
    return b;
  }))!, BLACK_IRON);
  iron.castShadow = true;
  iron.receiveShadow = true;
  g.add(iron);
  // The haft's grip bound in cord.
  const cord = new Mesh(new CylinderGeometry(0.0145, 0.0145, 0.2, 12), ASSET_MATERIALS.rope);
  cord.position.y = -0.08;
  g.add(cord);
  return g;
}

// ---- The field after a battle (scenery: origin on the ground, +Y up) ----------------------------

/** Fresh-split wood, pale where a trunk snapped. */
const SPLIT = mat('#c8a87e', 0.85);

/** Splinters round a broken end: pale wedges standing out of the break along `dir`. */
function splinters(at: Vector3, dir: Vector3, radius: number, count: number, rand: () => number): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const up = new Vector3(0, 1, 0);
  const q = new Quaternion().setFromUnitVectors(up, dir.clone().normalize());
  for (let k = 0; k < count; k++) {
    const a = (k / count) * Math.PI * 2 + rand() * 0.5;
    const r = radius * (0.35 + 0.6 * rand());
    const h = radius * (0.5 + rand() * 2.2);
    const c = new ConeGeometry(radius * (0.12 + 0.12 * rand()), h, 4);
    c.translate(0, h / 2, 0);
    c.rotateZ((rand() - 0.5) * 0.5);
    const local = new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r).applyQuaternion(q).add(at);
    c.applyMatrix4(new Matrix4().compose(local, q, new Vector3(1, 1, 1)));
    c.deleteAttribute('uv');
    out.push(c.index ? c.toNonIndexed() : c);
  }
  return out;
}

/** A sal snapped by a blow: the stump and, beside it, its fallen top with its leaves withering. */
function brokenTree(): GroupT {
  const rand = rng(77);
  const g = new Group();
  // The stump: a buttressed foot, snapped 85 cm up.
  const stumpTop = 0.85;
  const stump = new Mesh(
    barkTube([new Vector3(0, -0.05, 0), new Vector3(0, 0.3, 0), new Vector3(0.01, stumpTop, 0)], (p) => 0.105 + 0.06 * smoothstep(0.25, -0.05, p.y), 78, 30, 20),
    BARK,
  );
  stump.userData.akritiKeepAttributes = true;
  // The fallen top, lying along the ground from the break, its broken end by the stump.
  const length = 3.1;
  const dir = new Vector3(1, 0, 0.35).normalize();
  const foot = new Vector3(0.18, 0.11, 0.05);
  const pts = [0, 0.3, 0.65, 1].map((f) => foot.clone().addScaledVector(dir, f * length).add(new Vector3(0, 0.02 * Math.sin(f * 3), (rand() - 0.5) * 0.08 * f)));
  const top = new Mesh(barkTube(pts, (_p, u) => 0.095 + (0.018 - 0.095) * u, 79, 60, 14), BARK);
  top.userData.akritiKeepAttributes = true;
  for (const m of [stump, top]) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  const breakGeoms: BufferGeometry[] = [...splinters(new Vector3(0.01, stumpTop, 0), new Vector3(0, 1, 0), 0.1, 11, rand), ...splinters(foot, dir.clone().negate(), 0.09, 8, rand)];
  // The pale faces of the breaks.
  const face = new CylinderGeometry(0.1, 0.1, 0.01, 18);
  face.translate(0.01, stumpTop, 0);
  face.deleteAttribute('uv');
  breakGeoms.push(face.toNonIndexed());
  // Branches of the fallen top, rising from where it lies; withered leaves on them.
  const branchGeoms: BufferGeometry[] = [];
  const clumps: Clump[] = [];
  const curve = new CatmullRomCurve3(pts);
  for (let k = 0; k < 6; k++) {
    const f = 0.35 + k * 0.11;
    const start = curve.getPointAt(f);
    const a = k * 2.2 + rand();
    const out = new Vector3(Math.cos(a) * 0.5, 0.75 + rand() * 0.4, Math.sin(a) * 0.5).normalize();
    const len = 0.45 + rand() * 0.4;
    const end = start.clone().addScaledVector(out, len);
    if (end.y < 0.15) end.y = 0.15 + rand() * 0.1;
    branchGeoms.push(limb([start, start.clone().lerp(end, 0.5).add(new Vector3(0, 0.05, 0)), end], 0.02, 0.004));
    const rc = 0.2 + rand() * 0.1;
    clumps.push({ centre: end.clone(), radii: new Vector3(rc, rc * 0.7, rc) });
  }
  const tipEnd = curve.getPointAt(1);
  clumps.push({ centre: tipEnd.clone().add(new Vector3(0.1, 0.18, 0)), radii: new Vector3(0.3, 0.22, 0.28) });
  const cores = merged(
    clumps.map((c) => ({ geometry: new SphereGeometry(1, 10, 7), at: c.centre, size: c.radii.clone().multiplyScalar(0.8) })),
    CORE,
  );
  const foliage = new Mesh(leaves(clumps, { density: 700, height: 1.2, leafScale: 1.25, tint: [1.5, 1.08, 0.6] }, rand), FOLIAGE);
  foliage.castShadow = true;
  foliage.userData.akritiKeepAttributes = true;
  g.add(stump, top, meshOf(breakGeoms, SPLIT), meshOf(branchGeoms, BRANCH), cores, foliage);
  return g;
}

/** Rests a group on the ground: its lowest point at y = 0. */
function onGround(o: Object3D): Object3D {
  o.updateMatrixWorld(true);
  const box = new Box3().setFromObject(o);
  o.position.y -= box.min.y;
  return o;
}

/**
 * A chariot's wheel broken in the fighting (Yuddha Kanda: chariots smashed on the field): twelve
 * spokes, a wooden felloe bound with an iron tyre, a sixth of the rim gone and its spokes snapped;
 * lying on the ground, propped on its hub.
 */
function brokenWheel(): GroupT {
  const rand = rng(91);
  const wood = ASSET_MATERIALS.wood;
  const wheel = new Group();
  const R = 0.56;
  const gap = Math.PI / 3;
  const rimGeom = new TorusGeometry(R, 0.034, 8, 48, Math.PI * 2 - gap);
  const tyre = new TorusGeometry(R + 0.03, 0.013, 6, 48, Math.PI * 2 - gap - 0.12);
  tyre.rotateZ(0.06);
  const spokes: BufferGeometry[] = [];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + 0.13;
    const broken = a > Math.PI * 2 - gap && a < Math.PI * 2;
    const len = broken ? R * (0.3 + 0.35 * rand()) : R - 0.02;
    const c = new CylinderGeometry(0.016, 0.02, len, 8);
    c.translate(0, len / 2 + 0.07, 0);
    c.rotateZ(a - Math.PI / 2);
    c.deleteAttribute('uv');
    spokes.push(c.index ? c.toNonIndexed() : c);
    if (broken) {
      const tip = new Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(len + 0.07);
      spokes.push(...splinters(tip, new Vector3(Math.cos(a), Math.sin(a), 0), 0.018, 3, rand));
    }
  }
  const hub = new CylinderGeometry(0.085, 0.1, 0.26, 18);
  hub.rotateX(Math.PI / 2);
  hub.deleteAttribute('uv');
  const parts: [BufferGeometry, MeshStandardMaterial][] = [
    [rimGeom, wood],
    [tyre, BLACK_IRON],
    [mergeGeometries(spokes)!, wood],
    [hub, wood],
  ];
  for (const [geometry, material] of parts) {
    const m = new Mesh(geometry, material);
    m.castShadow = true;
    m.receiveShadow = true;
    wheel.add(m);
  }
  // Iron bands round the hub.
  for (const z of [-0.1, 0.1]) {
    const band = new Mesh(new TorusGeometry(0.093, 0.01, 6, 24), BLACK_IRON);
    band.position.z = z;
    wheel.add(band);
  }
  // Lying almost flat, tipped up on the hub's end.
  wheel.rotation.set(-Math.PI / 2 + 0.2, 0, 0.1);
  const g = new Group();
  g.add(onGround(wheel));
  return g;
}

/** A shield dropped on the field, face up, one edge propped on a stone. */
function fallenShield(): GroupT {
  const shield = WEAPON_BUILDERS.shield!();
  shield.rotation.set(-Math.PI / 2 + 0.3, 0, 0.2);
  const g = new Group();
  g.add(onGround(shield));
  g.add(
    rockMesh({ ...ROCK_SHAPES.stone, centre: [0, 0.03, -0.2], size: [0.12, 0.08, 0.1], within: undefined, base: 0, seed: 97 }),
  );
  return g;
}

/**
 * A banner (*dhvaja*) fallen with its bearer: a bamboo pole 3 m long lying across the ground, its
 * gilt finial at the top, the pennant crumpled on the earth beside it.
 */
function fallenBanner(): GroupT {
  const rand = rng(103);
  const g = new Group();
  const pole = new Mesh(new CylinderGeometry(0.018, 0.022, 3, 10), ASSET_MATERIALS.bamboo);
  pole.rotation.z = Math.PI / 2 - 0.04;
  pole.position.set(0, 0.03, 0);
  pole.castShadow = true;
  const finial = new Mesh(new ConeGeometry(0.03, 0.14, 10), ASSET_MATERIALS.gold);
  finial.rotation.z = -Math.PI / 2;
  finial.position.set(1.56, 0.09, 0);
  // The pennant: a swallow-tailed cloth, 1.2 m, crumpled in folds on the ground from the pole's top.
  const cloth = new PlaneGeometry(1.2, 0.55, 36, 16);
  cloth.rotateX(-Math.PI / 2);
  const pos = cloth.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const u = (x + 0.6) / 1.2;
    // The swallow tail: the free end cut in a V.
    const notch = u > 0.82 ? ((u - 0.82) / 0.18) * 0.22 * (1 - Math.abs(z) / 0.275) : 0;
    const fold = 0.035 * Math.max(0, Math.sin(x * 11 + Math.sin(z * 7) * 1.5)) + 0.012 * fbm3(x * 4, 0, z * 4, 5, 2);
    pos.setXYZ(i, x - notch, 0.006 + fold, z * (1 - 0.35 * u));
  }
  cloth.computeVertexNormals();
  const pennant = new Mesh(cloth, Object.assign(mat('#a8322a', 0.85, 0, DoubleSide), { name: 'banner-cloth' }));
  pennant.position.set(1.0 + rand() * 0.1, 0, 0.32);
  pennant.rotation.y = -0.35;
  pennant.receiveShadow = true;
  pennant.castShadow = true;
  g.add(pole, finial, pennant);
  return g;
}

/**
 * A stone in flight, with the dust it trails (hurled, and caught mid-air): the stone at the origin,
 * flying towards +Z on a falling arc, puffs of dust behind it thinning out.
 */
function thrownStone(): GroupT {
  const g = new Group();
  const stone = rockMesh({ ...ROCK_SHAPES.stone, within: undefined, size: [0.16, 0.14, 0.15], seed: 5 });
  stone.rotation.set(0.4, 0.8, 0.2);
  g.add(stone);
  const rand = rng(107);
  const puff = new IcosahedronGeometry(1, 2);
  for (let k = 1; k <= 8; k++) {
    const f = k / 8;
    const material = new MeshStandardMaterial({ color: '#c8b08a', roughness: 1, transparent: true, opacity: 0.42 * (1 - f) ** 1.3, depthWrite: false });
    const m = new Mesh(puff, material);
    const s = 0.07 + 0.11 * f;
    m.scale.set(s, s * 0.8, s * 1.3);
    // Behind and above (it was rising before it began to fall).
    m.position.set((rand() - 0.5) * 0.05 * f, 0.22 * f * f + 0.04 * f, -0.2 - 1.1 * f);
    g.add(m);
  }
  // In the air, at a head's height over the ground it stands on.
  g.position.y = 1.5;
  const out = new Group();
  out.add(g);
  return out;
}

export const BATTLE_BUILDERS: Record<string, () => GroupT> = {
  stone: rockItem(ROCK_SHAPES.stone),
  boulder: rockItem(ROCK_SHAPES.boulder),
  slab: rockItem(ROCK_SHAPES.slab),
  'mountain-peak': () => {
    const rock = rockMesh(PEAK);
    const g = new Group();
    g.add(rock, ...peakGrowth(rock.geometry, PEAK.seed + 5));
    return g;
  },
  'field-rocks': fieldRocks,
  /** A great sal, 8 m from its roots to its crown, torn up: a pillar held overhead. */
  'uprooted-tree': () => buildTree({ length: 5, roots: 3, flare: 0.42, branches: 9, spread: 1.9, seed: 41 }),
  shataghni,
  'broken-tree': brokenTree,
  'broken-wheel': brokenWheel,
  'fallen-shield': fallenShield,
  'fallen-banner': fallenBanner,
  'thrown-stone': thrownStone,
};
