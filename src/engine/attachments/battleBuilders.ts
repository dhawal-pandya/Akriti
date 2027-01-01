import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3, type Group as GroupT } from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PEAK, ROCK_SHAPES, type RockFace, type RockKind, type RockShape } from '../../data/assets/rocks';
import type { Vec3 } from '../../types/pose';
import { fbm3, rng } from '../sets/noise';
import { HOLD_SURFACES } from '../../data/presets/handShapes';
import { ASSET_MATERIALS, mat } from './assetKit';
import { CORE, FOLIAGE, leaves, merged, type Clump } from './sceneryBuilders';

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
    P.push(p.add(c));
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

  // Chipped faces, away from where the hands go.
  const hands = Object.values(shape.faces).filter(Boolean) as RockFace[];
  for (let k = 0, tries = 0; k < shape.chips && tries < shape.chips * 20; tries++) {
    const a = rand() * Math.PI * 2;
    const z = rand() * 2 - 1;
    const normal = new Vector3(Math.sqrt(1 - z * z) * Math.cos(a), z, Math.sqrt(1 - z * z) * Math.sin(a));
    if (hands.some((f) => normal.dot(v(f.normal)) > 0.6)) continue;
    if (shape.base !== undefined && normal.y < -0.6) continue;
    let support = -Infinity;
    for (const p of P) support = Math.max(support, p.clone().sub(c).dot(normal));
    const depth = support * (0.03 + 0.08 * rand());
    clip(c.clone().addScaledVector(normal, support - depth), normal, false);
    k++;
  }

  // A level, broken base.
  if (shape.base !== undefined) clip(new Vector3(0, shape.base, 0), new Vector3(0, -1, 0), false);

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
export const BARK = Object.assign(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), { name: 'bark' });
const BRANCH = mat('#4a3a2c', 0.92);
/** Roots torn out of the ground: paler than the bark, earthy. */
const ROOT = mat('#86684b', 0.95);

/**
 * A tube along a curve whose radius is `radius(y)` (by height in the item's frame), with bark: ridges
 * and fissures running along it, sunk into the radius and never standing out past it, so a hand round
 * it rests on its radius. Vertex-coloured, the fissures darker.
 */
function barkTube(points: Vector3[], radius: (y: number) => number, seed: number, segments = 90, radial = 16): BufferGeometry {
  const curve = new CatmullRomCurve3(points, false, 'centripetal');
  const frames = curve.computeFrenetFrames(segments, false);
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const dark = new Color('#3a2f26');
  const light = new Color('#85715b');
  const c = new Color();
  const p = new Vector3();
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    curve.getPointAt(u, p);
    const r = radius(p.y);
    const N = frames.normals[i]!;
    const B = frames.binormals[i]!;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      // Fissures: long, wavering grooves, a millimetre or two deep (more on a thick trunk).
      const wave = fbm3(Math.cos(a) * 2, Math.sin(a) * 2, p.y * 3, seed, 2);
      const groove = 0.5 + 0.5 * Math.sin(a * 7 + wave * 6);
      const depth = Math.min(0.004, r * 0.09) * groove ** 3;
      const rr = r - depth;
      const x = p.x + (N.x * Math.cos(a) + B.x * Math.sin(a)) * rr;
      const y = p.y + (N.y * Math.cos(a) + B.y * Math.sin(a)) * rr;
      const z = p.z + (N.z * Math.cos(a) + B.z * Math.sin(a)) * rr;
      pos.push(x, y, z);
      const tone = 0.55 + 0.35 * fbm3(x * 25, y * 6, z * 25, seed + 1, 3) - 0.45 * groove ** 3;
      c.copy(dark).lerp(light, Math.min(1, Math.max(0, tone)));
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < segments; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A tapering tube's geometry (branches, roots), merged with others of its material. */
function limb(points: Vector3[], r0: number, r1: number, radial = 7): BufferGeometry {
  const curve = new CatmullRomCurve3(points, false, 'centripetal');
  const segments = Math.max(6, Math.round(curve.getLength() / 0.05));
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
      idx.push(a, b, a + 1, b, b + 1, a + 1);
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
  /** Top of the crown above the hand (m). */
  height: number;
  /** The trunk's radius at the hands (the wide grip's shaft) and at the root's flare. */
  flare: number;
  branches: number;
  /** The crown's spread (m, radius). */
  spread: number;
  seed: number;
  /** Withered (a broken tree's leaves, days on the field). */
  withered?: boolean;
}

/** Where the hands take a tree: its trunk is the wide grip's shaft from a hand's width below the holding hand to this far above it. */
export const TREE_GRIP_TOP = 0.4;

/**
 * An uprooted tree (Valmiki: Hanuman's *aśvakarṇa*, Nila's *sāla*), in a held item's frame: the
 * trunk's axis at the holding hand, +Y up the trunk to the crown; its roots and the clods they tore
 * out below. The trunk is the wide grip's 6 cm from just below the hand to 40 cm above it (the other
 * hand's place), so both hands close on it.
 */
export function buildTree(spec: TreeSpec): GroupT {
  const rand = rng(spec.seed);
  const grip = HOLD_SURFACES.wide.radius;
  const top = spec.height * 0.92;
  const lean = () => (rand() - 0.5) * 0.06;
  const trunkPoints = [
    new Vector3(0, -0.24, 0),
    new Vector3(0, -0.1, 0),
    new Vector3(0, 0.15, 0),
    new Vector3(0, TREE_GRIP_TOP, 0),
    new Vector3(lean(), top * 0.4, lean()),
    new Vector3(lean() * 1.5, top * 0.7, lean() * 1.5),
    new Vector3(lean(), top, lean()),
  ];
  const radius = (y: number) => {
    if (y < -0.08) return grip + (spec.flare - grip) * smoothstep(-0.08, -0.24, y);
    if (y <= TREE_GRIP_TOP) return grip;
    return grip + (0.007 - grip) * ((y - TREE_GRIP_TOP) / (top - TREE_GRIP_TOP));
  };
  const trunk = new Mesh(barkTube(trunkPoints, radius, spec.seed), BARK);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  trunk.userData.akritiKeepAttributes = true;
  const trunkCurve = new CatmullRomCurve3(trunkPoints, false, 'centripetal');
  const onTrunk = (y: number) => trunkCurve.getPointAt(Math.min(1, Math.max(0, (y + 0.24) / (top + 0.24))));

  // Branches spiralling up the upper trunk, each ending in a clump of leaves; clumps round the top.
  const branchGeoms: BufferGeometry[] = [];
  const clumps: Clump[] = [];
  const lowest = spec.height * 0.42;
  for (let k = 0; k < spec.branches; k++) {
    const f = k / Math.max(1, spec.branches - 1);
    const y = lowest + (top - lowest - 0.25) * f;
    const a = k * 2.4 + rand() * 0.6;
    const len = spec.spread * (1.05 - 0.55 * f) * (0.8 + 0.3 * rand());
    const out = new Vector3(Math.cos(a), 0, Math.sin(a));
    const start = onTrunk(y);
    const mid = start.clone().addScaledVector(out, len * 0.5).add(new Vector3(0, len * 0.35, 0));
    const end = start.clone().addScaledVector(out, len).add(new Vector3(0, len * (0.55 + 0.25 * rand()), 0));
    const r0 = Math.max(0.006, radius(y) * 0.6);
    branchGeoms.push(limb([start, mid, end], r0, 0.003));
    // A twig off each.
    const twigEnd = mid.clone().addScaledVector(new Vector3(Math.cos(a + 1.2), 0.6, Math.sin(a + 1.2)).normalize(), len * 0.4);
    branchGeoms.push(limb([mid, mid.clone().lerp(twigEnd, 0.5).add(new Vector3(0, 0.04, 0)), twigEnd], r0 * 0.5, 0.002, 5));
    const rc = spec.spread * (0.3 + 0.1 * rand()) * (1.1 - 0.4 * f);
    clumps.push({ centre: end.clone().add(new Vector3(0, rc * 0.2, 0)), radii: new Vector3(rc, rc * 0.72, rc * (0.85 + 0.2 * rand())) });
    const rt = rc * 0.6;
    clumps.push({ centre: twigEnd.clone(), radii: new Vector3(rt, rt * 0.7, rt) });
  }
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + rand();
    const rc = spec.spread * (0.34 + 0.08 * rand());
    clumps.push({ centre: onTrunk(top).add(new Vector3(Math.cos(a) * rc * 0.5, -rc * 0.3 + k * 0.08, Math.sin(a) * rc * 0.5)), radii: new Vector3(rc, rc * 0.75, rc) });
  }

  // Roots torn out: thick ones spreading down and out from the flare, rootlets off them.
  const rootGeoms: BufferGeometry[] = [];
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + rand() * 0.4;
    const out = new Vector3(Math.cos(a), 0, Math.sin(a));
    const start = new Vector3(0, -0.16 - rand() * 0.06, 0).addScaledVector(out, spec.flare * 0.7);
    const len = 0.16 + rand() * 0.22;
    const down = 0.6 + rand() * 0.6;
    const side = new Vector3(-out.z, 0, out.x);
    const wob = () => (rand() - 0.5) * len * 0.35;
    const a1 = start.clone().addScaledVector(out, len * 0.3).addScaledVector(side, wob()).add(new Vector3(0, -len * down * 0.15, 0));
    const mid = start.clone().addScaledVector(out, len * 0.6).addScaledVector(side, wob()).add(new Vector3(0, -len * down * 0.5, 0));
    const end = start.clone().addScaledVector(out, len).addScaledVector(side, wob()).add(new Vector3(0, -len * down, 0));
    const r0 = 0.016 + rand() * 0.012;
    rootGeoms.push(limb([start, a1, mid, end], r0, 0.003, 7));
    for (let j = 0; j < 2; j++) {
      const from = start.clone().lerp(end, 0.35 + j * 0.3);
      const dir = new Vector3(Math.cos(a + (rand() - 0.5) * 2), -0.6 - rand() * 0.6, Math.sin(a + (rand() - 0.5) * 2)).normalize();
      const l = 0.1 + rand() * 0.2;
      rootGeoms.push(limb([from, from.clone().addScaledVector(dir, l * 0.5).add(new Vector3(0, 0.02, 0)), from.clone().addScaledVector(dir, l)], 0.005, 0.0012, 4));
    }
  }

  // Clods of earth caught in the roots.
  const clods = new Group();
  for (let k = 0; k < 5; k++) {
    const a = k * 1.3 + rand();
    const d = k === 0 ? 0 : spec.flare * (0.9 + rand() * 0.9);
    const size = k === 0 ? 0.24 : 0.07 + rand() * 0.08;
    clods.add(
      rockMesh({
        centre: [Math.cos(a) * d, k === 0 ? -0.27 : -0.24 - rand() * 0.08, Math.sin(a) * d],
        size: [size, size * 0.75, size * (0.8 + rand() * 0.3)],
        squareness: 2,
        taper: 0,
        lumps: 0.28,
        chips: 2,
        seed: spec.seed * 13 + k,
        kind: 'earth',
        detail: k === 0 ? 10 : 6,
        faces: {},
      }),
    );
  }

  const cores = merged(
    clumps.map((c) => ({ geometry: new SphereGeometry(1, 12, 8), at: c.centre, size: c.radii.clone().multiplyScalar(0.86) })),
    CORE,
  );
  const tint: [number, number, number] | undefined = spec.withered ? [1.45, 1.05, 0.62] : undefined;
  const foliage = new Mesh(leaves(clumps, { density: 900, height: spec.height, leafScale: 1.25, tint }, rand), FOLIAGE);
  foliage.castShadow = true;
  foliage.receiveShadow = true;
  foliage.userData.akritiKeepAttributes = true;

  const g = new Group();
  g.add(trunk, meshOf(branchGeoms, BRANCH), meshOf(rootGeoms, ROOT), clods, cores, foliage);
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
  /** A young sal about 2.8 m tall, torn up by its roots. */
  'uprooted-tree': () => buildTree({ height: 2.8, flare: 0.065, branches: 7, spread: 0.75, seed: 41 }),
  shataghni,
};
