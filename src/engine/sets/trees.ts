import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TreeSpecies } from '../../data/sets/trees';
import { barkTube, limb, type BarkTones } from '../attachments/battleBuilders';
import { leaves, type Clump } from '../attachments/sceneryBuilders';
import { fbm3, rng } from './noise';
import { swayFromHeight } from '../materials/foliageWind';

/**
 * The tree builder (Phase 15.5): a standing tree of a species (data/sets/trees.ts)
 * from a seed, as three geometries: its wood (trunk, limbs, roots; vertex-coloured
 * bark), the dark masses inside its crown (so the light does not show through
 * it) and its leaves. Its origin is at the trunk's foot, +Y up; the trunk runs a
 * little into the ground, so it stands on a slope.
 *
 * Built at three details: `full`, for a tree standing among the figures (leaves
 * at their own size); `mid`, for the front rank of a set's forest; `light`, for
 * the rest of it, drawn many times over in the middle distance (fewer, larger
 * leaves and plainer wood: the same tree at a distance).
 */

export type TreeDetail = 'full' | 'mid' | 'light';

export interface TreeParts {
  wood: BufferGeometry;
  cores: BufferGeometry;
  leaves: BufferGeometry;
  /** From the ground to the crown's top, and the crown's radius (m). */
  height: number;
  radius: number;
  /** The trunk's radius at its foot (m): what the figures and the scatter keep clear of. */
  foot: number;
}

const DETAIL = {
  full: { trunk: [90, 28], radial: 8, step: 0.22, boughs: 2, core: [14, 10], scale: 1, coverage: 1.05, roots: 1 },
  mid: { trunk: [40, 14], radial: 5, step: 0.45, boughs: 1, core: [11, 8], scale: 1.9, coverage: 1, roots: 0.7 },
  light: { trunk: [22, 9], radial: 4, step: 0.7, boughs: 0, core: [9, 6], scale: 2.4, coverage: 1, roots: 0.4 },
} as const;

/** A leaf's mean length in `leaves()` at a leaf scale of 1 (m). */
const LEAF_UNIT = 0.0675;

/** A colour on every vertex of a geometry, a little varied (to merge with the bark); `mottle` varies it by place. */
function paint(g: BufferGeometry, colour: Color, rand: () => number, vary = 0.12, mottle = 0): BufferGeometry {
  const position = g.getAttribute('position');
  const n = position.count;
  const col = new Float32Array(n * 3);
  const k = 1 - vary / 2 + rand() * vary;
  for (let i = 0; i < n; i++) {
    const m = mottle ? 1 - mottle + 2 * mottle * fbm3(position.getX(i) * 1.7, position.getY(i) * 1.7, position.getZ(i) * 1.7, 5, 2) : 1;
    const w = k * m * (0.94 + 0.12 * ((i * 7919) % 97) / 97);
    col[i * 3] = colour.r * w;
    col[i * 3 + 1] = colour.g * w;
    col[i * 3 + 2] = colour.b * w;
  }
  g.setAttribute('color', new BufferAttribute(col, 3));
  return g;
}

/** A sphere's geometry for merging: indexed, no uv. */
function ball(radius: number, w: number, h: number): BufferGeometry {
  const g = new SphereGeometry(radius, w, h);
  g.deleteAttribute('uv');
  return g;
}

function mergedOrEmpty(parts: BufferGeometry[]): BufferGeometry {
  if (!parts.length) return new BufferGeometry();
  const g = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return g;
}

interface Builder {
  sp: TreeSpecies;
  rand: () => number;
  det: (typeof DETAIL)[TreeDetail];
  H: number;
  girth: number;
  tones: BarkTones;
  wood: BufferGeometry[];
  clumps: Clump[];
  /** Extra leaf geometry made by the form (a palm's fronds). */
  fronds: BufferGeometry[];
  seed: number;
}

/** A limb in the branch colour (between the bark's dark and light). */
function branch(b: Builder, points: Vector3[], r0: number, r1: number, radial: number = b.det.radial, colour?: Color): void {
  const g = limb(points, r0, r1, radial, b.det.step);
  b.wood.push(paint(g, colour ?? b.tones.dark.clone().lerp(b.tones.light, 0.42), b.rand));
}

/** Roots flaring from the trunk's foot into the ground. */
function surfaceRoots(b: Builder, count: number, foot: number): void {
  const n = Math.max(0, Math.round(count * b.det.roots));
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + b.rand() * 0.5;
    const out = new Vector3(Math.cos(a), 0, Math.sin(a));
    const len = foot * (2.2 + b.rand() * 1.6);
    branch(
      b,
      [out.clone().multiplyScalar(foot * 0.55).setY(0.45), out.clone().multiplyScalar(foot + len * 0.4).setY(0.06), out.clone().multiplyScalar(foot + len).setY(-0.12)],
      foot * 0.42,
      0.03,
      Math.max(4, b.det.radial),
    );
  }
}

/** A trunk up the points, the radius by height. */
function trunk(b: Builder, points: Vector3[], radius: (y: number) => number): CatmullRomCurve3 {
  const [segments, radial] = b.det.trunk;
  b.wood.push(barkTube(points, (p) => radius(p.y), b.seed, segments, radial, b.tones));
  return new CatmullRomCurve3(points, false, 'centripetal');
}

const onCurve = (curve: CatmullRomCurve3, y0: number, y1: number, y: number) => curve.getPointAt(Math.min(1, Math.max(0, (y - y0) / (y1 - y0))));

/** Limbs from the trunk out to each clump of the crown, boughs into it. */
function limbsToClumps(b: Builder, curve: CatmullRomCurve3, y0: number, y1: number, radius: (y: number) => number, lowest: number, topmost: number): void {
  const R = b.sp.spread * b.H;
  for (const c of b.clumps) {
    const reach = Math.hypot(c.centre.x, c.centre.z);
    if (reach < 0.15 * R && c.centre.y > topmost) continue;
    const ys = Math.min(topmost, Math.max(lowest, c.centre.y - reach * (0.55 + 0.3 * b.rand())));
    const start = onCurve(curve, y0, y1, ys);
    const end = c.centre.clone();
    const len = start.distanceTo(end);
    const mid = start.clone().lerp(end, 0.5).add(new Vector3(0, len * 0.12, 0));
    const r0 = Math.min(radius(ys) * 0.6, 0.03 + 0.045 * len);
    branch(b, [start, mid, end], r0, 0.015);
    for (let k = 0; k < b.det.boughs; k++) {
      const from = start.clone().lerp(end, 0.5 + 0.2 * b.rand());
      const to = c.centre.clone().add(new Vector3((b.rand() - 0.5) * 1.3 * c.radii.x, (b.rand() - 0.2) * c.radii.y, (b.rand() - 0.5) * 1.3 * c.radii.z));
      branch(b, [from, from.clone().lerp(to, 0.5).add(new Vector3(0, 0.15, 0)), to], r0 * 0.4, 0.008, Math.max(3, b.det.radial - 2));
    }
  }
}

/** Clumps over the shell of an ellipsoid (the crown's envelope), edges reaching it. */
function shellClumps(b: Builder, centre: Vector3, radii: Vector3, size: number, fromU = -0.55): void {
  const rc = size * Math.min(radii.x, radii.y);
  const shell = 4 * Math.PI * ((radii.x * radii.y + radii.x * radii.z + radii.y * radii.z) / 3);
  const n = Math.min(44, Math.max(7, Math.round(shell / (Math.PI * rc * rc * 0.85))));
  const inset = 1 - size * 0.92;
  for (let i = 0; i < n; i++) {
    // A spiral over the sphere from the top down to `fromU`, jittered.
    const u = 1 - ((1 - fromU) * (i + 0.5)) / n + (b.rand() - 0.5) * 0.08;
    const t = i * 2.39996 + b.rand() * 0.6;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    // Uneven: some clumps stand out of the crown, some sit back in it.
    const r = rc * (0.7 + 0.6 * b.rand());
    const k = inset * (0.82 + 0.36 * b.rand());
    b.clumps.push({
      centre: new Vector3(centre.x + Math.cos(t) * s * radii.x * k, centre.y + u * radii.y * k, centre.z + Math.sin(t) * s * radii.z * k),
      radii: new Vector3(r, r * (0.72 + 0.16 * b.rand()), r * (0.85 + 0.25 * b.rand())),
    });
  }
}

// ---- The forms -----------------------------------------------------------------------------------

/** A straight (a sal's) or crooked (an ashoka's) trunk into a rounded crown. */
function oval(b: Builder): void {
  const { H, girth, rand } = b;
  const y0 = b.sp.bole * H;
  const top = H * 0.86;
  const crooked = b.sp.height[1] < 12;
  const w = crooked ? 0.35 : 0.12;
  const lean = () => (rand() - 0.5) * w * 2;
  const points = [new Vector3(0, -0.3, 0), new Vector3(lean() * 0.3, y0 * 0.45, lean() * 0.3), new Vector3(lean(), y0, lean()), new Vector3(lean(), (y0 + top) / 2, lean()), new Vector3(lean() * 0.6, top, lean() * 0.6)];
  const radius = (y: number) => {
    const flare = 1 + 0.55 * Math.exp(-Math.max(0, y) / 0.55);
    if (y < y0) return girth * flare * (1 - 0.28 * (y / y0));
    return girth * 0.72 * Math.max(0, 1 - (y - y0) / (top - y0)) ** 0.85 + 0.035;
  };
  const curve = trunk(b, points, radius);
  const R = b.sp.spread * H;
  const crownH = H - y0;
  // A small tree's crown hangs low, down round its stems.
  shellClumps(b, new Vector3(0, y0 + crownH * 0.5, 0), new Vector3(R, crownH * 0.52, R), 0.42, crooked ? -0.85 : -0.55);
  // A small tree branches low into crooked stems.
  if (crooked)
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + rand() * 0.8;
      const from = onCurve(curve, -0.3, top, y0 * (1 + 0.15 * k));
      const to = new Vector3(Math.cos(a) * R * 0.45, y0 + crownH * (0.45 + 0.15 * rand()), Math.sin(a) * R * 0.45);
      b.wood.push(barkTube([from, from.clone().lerp(to, 0.5).add(new Vector3(lean(), 0, lean())), to], (_p, u) => girth * (0.62 - 0.4 * u), b.seed + k, Math.max(10, b.det.trunk[0] / 3), Math.max(5, Math.round(b.det.trunk[1] / 2)), b.tones));
    }
  limbsToClumps(b, curve, -0.3, top, radius, y0 * 0.95, top - 0.4);
  surfaceRoots(b, 6, girth);
  // A few dead branches snapped short on a tall bole, as a forest's sal has.
  if (!crooked && b.det.boughs)
    for (let k = 0; k < 3; k++) {
      const y = y0 * (0.35 + 0.55 * rand());
      const a = rand() * Math.PI * 2;
      const from = onCurve(curve, -0.3, top, y);
      branch(b, [from, from.clone().add(new Vector3(Math.cos(a) * 0.5, 0.25, Math.sin(a) * 0.5))], 0.05, 0.025);
    }
}

/** A straight trunk to the top, limbs out level from it in tiers, widest below (a kadamba's). */
function tiers(b: Builder): void {
  const { H, girth, rand } = b;
  const y0 = b.sp.bole * H;
  const top = H * 0.96;
  const points = [new Vector3(0, -0.3, 0), new Vector3((rand() - 0.5) * 0.15, H * 0.4, (rand() - 0.5) * 0.15), new Vector3((rand() - 0.5) * 0.2, top, (rand() - 0.5) * 0.2)];
  const radius = (y: number) => girth * (1 + 0.5 * Math.exp(-Math.max(0, y) / 0.55)) * Math.max(0, 1 - y / top) ** 0.7 + 0.03;
  const curve = trunk(b, points, radius);
  const R = b.sp.spread * H;
  // A grown tree's crown is an umbrella: its tiers in the upper part, the lower ones a little wider,
  // each limb's leaves in clumps of their own, so the tiers show through without standing as discs.
  const levels = 5;
  const per = Math.max(3, Math.round(b.sp.limbs / levels));
  for (let t = 0; t < levels; t++) {
    const f = t / (levels - 1);
    const y = y0 + (H * 0.8 - y0) * f ** 0.85;
    for (let j = 0; j < per; j++) {
      const a = t * 2.4 + (j / per) * Math.PI * 2 + (rand() - 0.5) * 0.7;
      // Widest in its upper middle: an umbrella.
      const L = R * (0.82 + 0.4 * f - 0.45 * f * f) * (0.85 + 0.3 * rand());
      const out = new Vector3(Math.cos(a), 0, Math.sin(a));
      const start = onCurve(curve, -0.3, top, y);
      const mid = start.clone().addScaledVector(out, L * 0.5).add(new Vector3(0, 0.02 * L, 0));
      const end = start.clone().addScaledVector(out, L).add(new Vector3(0, 0.24 * L, 0));
      branch(b, [start, mid, end], Math.min(radius(y) * 0.5, 0.03 + 0.03 * L), 0.015);
      const sideways = new Vector3(-out.z, 0, out.x);
      // Its leaves in clumps along its outer part, of every size, sky between the tiers.
      for (const s of [0.45, 0.72, 0.98]) {
        const at = start
          .clone()
          .lerp(end, s + (rand() - 0.5) * 0.12)
          .addScaledVector(sideways, (rand() - 0.5) * 0.4 * L)
          .add(new Vector3(0, 0.25 + (rand() - 0.3) * 0.7, 0));
        const r = L * (0.13 + 0.15 * rand()) + 0.4;
        b.clumps.push({ centre: at, radii: new Vector3(r, r * (0.55 + 0.25 * rand()), r * (0.75 + 0.4 * rand())) });
      }
    }
  }
  const rt = R * 0.3;
  b.clumps.push({ centre: new Vector3(0, H - rt * 0.75, 0), radii: new Vector3(rt, rt * 0.8, rt) });
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + rand();
    b.clumps.push({ centre: new Vector3(Math.cos(a) * rt * 0.9, H - rt * 1.3, Math.sin(a) * rt * 0.9), radii: new Vector3(rt * 0.7, rt * 0.55, rt * 0.7) });
  }
  surfaceRoots(b, 5, girth);
}

/** A short, massive trunk, great limbs out level, a wide dome, roots hanging (a banyan's). */
function spread(b: Builder): void {
  const { H, girth, rand, det } = b;
  const y0 = b.sp.bole * H;
  const R = b.sp.spread * H;
  // The trunk, with stems fused round it (the roots it grew from, grown into it).
  const radius = (y: number) => girth * (1 + 0.45 * Math.exp(-Math.max(0, y) / 0.8)) * (y > y0 ? Math.max(0.55, 1 - (y - y0) / 3) : 1);
  trunk(b, [new Vector3(0, -0.3, 0), new Vector3(0.1, y0 * 0.6, -0.05), new Vector3(-0.05, y0 + 1.6, 0.1)], radius);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + rand() * 0.4;
    const d = girth * (0.72 + 0.15 * rand());
    const twist = a + 0.35;
    const r = girth * (0.32 + 0.12 * rand());
    b.wood.push(
      barkTube(
        [new Vector3(Math.cos(a) * d * 1.25, -0.3, Math.sin(a) * d * 1.25), new Vector3(Math.cos(a) * d, y0 * 0.5, Math.sin(a) * d), new Vector3(Math.cos(twist) * d * 0.6, y0 + 0.6, Math.sin(twist) * d * 0.6)],
        (_p, u) => r * (1.2 - 0.35 * u),
        b.seed + k,
        Math.max(8, det.trunk[0] / 3),
        Math.max(6, Math.round(det.trunk[1] / 2)),
        b.tones,
      ),
    );
  }
  // The great limbs: out and level, rising a little, tapering to the crown's edge.
  const limbs: CatmullRomCurve3[] = [];
  for (let k = 0; k < b.sp.limbs; k++) {
    const a = (k / b.sp.limbs) * Math.PI * 2 + (rand() - 0.5) * 0.4;
    const out = new Vector3(Math.cos(a), 0, Math.sin(a));
    const L = R * (0.68 + 0.18 * rand());
    const y = y0 * (0.85 + 0.35 * rand());
    const pts = [
      out.clone().multiplyScalar(girth * 0.5).setY(y),
      out.clone().multiplyScalar(L * 0.25).setY(y + 1.4 + rand()),
      out.clone().multiplyScalar(L * 0.6).setY(y + 2.2 + rand() * 1.2),
      out.clone().multiplyScalar(L).setY(y + 2.6 + rand() * 1.5),
    ];
    const r0 = girth * (0.3 + 0.08 * rand());
    b.wood.push(barkTube(pts, (_p, u) => r0 + (0.06 - r0) * u ** 0.8, b.seed + 10 + k, Math.max(10, det.trunk[0] / 2), Math.max(6, Math.round(det.trunk[1] / 2)), b.tones));
    const curve = new CatmullRomCurve3(pts, false, 'centripetal');
    limbs.push(curve);
    // Limbs forking off it, out and up.
    for (const s of [0.35, 0.62]) {
      const from = curve.getPointAt(s);
      const turn = a + (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.5);
      const reach = L * (0.35 + 0.2 * rand());
      const fork = [from, from.clone().add(new Vector3(Math.cos(turn) * reach * 0.5, 0.9, Math.sin(turn) * reach * 0.5)), from.clone().add(new Vector3(Math.cos(turn) * reach, 1.4 + rand(), Math.sin(turn) * reach))];
      const rf = r0 * (0.5 - 0.15 * s);
      b.wood.push(barkTube(fork, (_p, u) => rf + (0.05 - rf) * u, b.seed + 40 + k, Math.max(8, det.trunk[0] / 3), Math.max(5, Math.round(det.trunk[1] / 3)), b.tones));
      limbs.push(new CatmullRomCurve3(fork, false, 'centripetal'));
    }
  }
  // The dome: clumps over a wide disc, highest in the middle.
  const rc = R * 0.27;
  const n = Math.round((R * R) / (rc * rc * 0.62));
  const base = y0 + 3;
  for (let i = 0; i < n; i++) {
    const d = Math.sqrt((i + 0.5) / n) * R * 0.86;
    const t = i * 2.39996 + rand() * 0.5;
    const rise = Math.sqrt(Math.max(0, 1 - (d / R) ** 2));
    const r = rc * (0.8 + 0.35 * rand());
    const y = base + (H - base - r * 0.7) * rise * (0.9 + 0.1 * rand());
    b.clumps.push({ centre: new Vector3(Math.cos(t) * d, y, Math.sin(t) * d), radii: new Vector3(r, r * (0.62 + 0.12 * rand()), r) });
  }
  // Boughs from the great limbs up into the nearest clumps.
  for (const c of b.clumps) {
    let best: Vector3 | null = null;
    for (const curve of limbs) {
      const p = curve.getPointAt(Math.min(0.95, Math.max(0.3, Math.hypot(c.centre.x, c.centre.z) / R)));
      if (!best || p.distanceToSquared(c.centre) < best.distanceToSquared(c.centre)) best = p;
    }
    if (!best) continue;
    branch(b, [best, best.clone().lerp(c.centre, 0.5).add(new Vector3(0, 0.3, 0)), c.centre.clone()], 0.11, 0.02);
  }
  // Aerial roots: in bunches from the limbs, most hanging short, some grown down into the ground.
  const bunches = Math.round(((b.sp.aerialRoots ?? 0) / 3) * (det.boughs ? 1 : 0.6));
  const rootColour = b.tones.dark.clone().lerp(b.tones.light, 0.6);
  for (let k = 0; k < bunches; k++) {
    const curve = limbs[Math.floor(rand() * limbs.length)]!;
    const from = curve.getPointAt(0.3 + 0.65 * rand());
    if (from.y < 2.5) continue;
    const pillar = rand() < 0.4;
    const count = pillar ? 1 : 3 + Math.floor(rand() * 3);
    for (let j = 0; j < count; j++) {
      const at = from.clone().add(new Vector3((rand() - 0.5) * 0.5, -0.1, (rand() - 0.5) * 0.5));
      const bottom = pillar ? -0.2 : at.y * (0.25 + 0.5 * rand());
      const sway = new Vector3((rand() - 0.5) * 0.3, 0, (rand() - 0.5) * 0.3);
      const pts = [at, at.clone().add(sway).setY((at.y + bottom) / 2), at.clone().add(sway.multiplyScalar(0.6)).setY(bottom)];
      const r = pillar ? 0.09 + 0.13 * rand() : 0.012 + 0.018 * rand();
      const g = limb(pts, r * (pillar ? 0.8 : 1), pillar ? r * 1.15 : r * 0.5, pillar ? Math.max(5, det.radial) : 3, det.step * (pillar ? 1 : 2));
      b.wood.push(paint(g, rootColour, rand));
    }
  }
}

/** A bare column, a head of fan leaves on long stalks, the dead ones hanging (a palmyra's). */
function palm(b: Builder): void {
  const { H, girth, rand, det } = b;
  const top = H * 0.9;
  const bow = new Vector3((rand() - 0.5) * 0.5, 0, (rand() - 0.5) * 0.5);
  const points = [new Vector3(0, -0.3, 0), new Vector3(bow.x * 0.3, top * 0.35, bow.z * 0.3), new Vector3(bow.x, top * 0.75, bow.z), new Vector3(bow.x * 1.2, top, bow.z * 1.2)];
  const radius = (y: number) => {
    const foot = 1 + 0.6 * Math.exp(-Math.max(0, y) / 0.9);
    // The palmyra's swelling high on its stem.
    const swell = 1 + 0.12 * Math.exp(-(((y / top - 0.68) / 0.12) ** 2));
    return girth * foot * swell * (1 - 0.15 * (y / top));
  };
  const curve = trunk(b, points, radius);
  // Rings where the leaves fell: darker bands, closer together towards the top.
  const head = curve.getPointAt(1);
  const frondN = Math.round(b.sp.limbs * (det.boughs ? 1 : 0.75));
  const ribs = det.boughs ? 34 : 14;
  const green = new Color(...b.sp.leaf.dark);
  const lightGreen = new Color(...b.sp.leaf.light);
  const dead = new Color(0.34, 0.2, 0.1);
  const stalkColour = new Color(0.3, 0.32, 0.17);
  const deadLight = new Color(0.56, 0.35, 0.18);
  // The leaf bases round the top, the fronds growing from among them.
  for (let k = 0; k < frondN; k++) {
    const f = k / frondN;
    // From standing up at the heart to drooping at the rim; the last few dead, hanging.
    // The head a ball: stiff fans up and out all round, the oldest drooping; below them a skirt of
    // dead leaves hanging against the stem.
    const isDead = f > 0.72;
    const elev = isDead ? -1.4 + rand() * 0.2 : 1.45 - (f / 0.72) * 2.1 + (rand() - 0.5) * 0.35;
    const a = k * 2.39996 + (rand() - 0.5) * 0.5;
    const dir = new Vector3(Math.cos(a) * Math.cos(elev), Math.sin(elev), Math.sin(a) * Math.cos(elev)).normalize();
    const stalk = (isDead ? 0.5 : 0.75) + rand() * 0.5;
    const from = head.clone().addScaledVector(dir, 0.2).add(new Vector3(0, isDead ? -0.25 : 0, 0));
    const to = from.clone().addScaledVector(dir, stalk).add(new Vector3(0, isDead ? 0 : -0.1 * Math.cos(elev), 0));
    if (isDead) to.add(new Vector3(-dir.x * 0.25, 0, -dir.z * 0.25));
    branch(b, [from, from.clone().lerp(to, 0.5), to], 0.05, 0.03, Math.max(3, det.radial - 1), isDead ? dead : stalkColour);
    b.fronds.push(fan(to, to.clone().sub(from).normalize(), ribs, (isDead ? 1.05 : 0.95) * (0.85 + 0.3 * rand()), isDead ? dead : green, isDead ? deadLight : lightGreen, isDead, rand));
  }
  // Fruit in bunches under the head.
  if (det.boughs) {
    const fruit = new Color(0.12, 0.08, 0.07);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.2 + rand();
      for (let j = 0; j < 9; j++) {
        const at = head.clone().add(new Vector3(Math.cos(a) * 0.55 + (rand() - 0.5) * 0.3, -0.35 - rand() * 0.35, Math.sin(a) * 0.55 + (rand() - 0.5) * 0.3));
        b.wood.push(paint(ball(0.075, 7, 5).translate(at.x, at.y, at.z), fruit, rand, 0.3));
      }
    }
  }
}

/**
 * A fan leaf: pleated segments from its stalk's end, split towards their tips, bent back and down
 * under their weight. Triangles with their own normals and colours (as `leaves()` makes).
 */
function fan(hub: Vector3, axis: Vector3, ribs: number, length: number, dark: Color, light: Color, dead: boolean, rand: () => number): BufferGeometry {
  // A live fan faces outwards, across its stalk, opening upwards like a hand fan held up; a dead one
  // hangs folded shut along its stalk.
  const side = new Vector3().crossVectors(axis, new Vector3(0, 1, 0));
  if (side.lengthSq() < 1e-3) side.set(1, 0, 0);
  side.normalize();
  const up = new Vector3().crossVectors(side, axis).normalize();
  if (up.y < 0) up.negate();
  const normal = dead ? up : axis.clone();
  const spread = dead ? 1.1 : 4.3;
  const pos: number[] = [];
  const nrm: number[] = [];
  const col: number[] = [];
  const point = (angle: number, r: number, crest: number) => {
    const d = dead
      ? axis.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle))
      : // Cupped outwards a little, the segments spreading from the stalk's end.
        up.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle)).addScaledVector(axis, 0.3).normalize();
    // Stiff, bending down a little towards the tips, pleated back and forth along the ribs.
    const droop = (r / length) ** 2 * length * (dead ? 0.05 : 0.16);
    return hub
      .clone()
      .addScaledVector(d, r)
      .addScaledVector(normal, crest * r * 0.07)
      .add(new Vector3(0, -droop, 0));
  };
  const c = new Color();
  const tri = (p: Vector3[], t: number[]) => {
    const n = new Vector3().subVectors(p[1]!, p[0]!).cross(new Vector3().subVectors(p[2]!, p[0]!)).normalize();
    if (n.dot(normal) < 0) n.negate();
    const lit = n.multiplyScalar(0.55).addScaledVector(normal, 0.45).normalize();
    for (let i = 0; i < 3; i++) {
      pos.push(p[i]!.x, p[i]!.y, p[i]!.z);
      nrm.push(lit.x, lit.y, lit.z);
      c.copy(dark).lerp(light, t[i]!);
      col.push(c.r, c.g, c.b);
    }
  };
  const shade = 0.25 + 0.35 * rand();
  for (let i = 0; i < ribs; i++) {
    const a0 = -spread / 2 + (spread * i) / ribs;
    const a1 = -spread / 2 + (spread * (i + 1)) / ribs;
    const am = (a0 + a1) / 2;
    const len = length * (0.86 + 0.14 * Math.cos(am * 0.9)) * (0.94 + 0.12 * rand());
    // Split deep: the segments stand free for the outer two-thirds, stiff and pointed.
    const split = 0.36 * len;
    // The fold: the segment's middle up, its edges down.
    const hubP = hub.clone();
    const e0 = point(a0, split, -1);
    const e1 = point(a1, split, -1);
    const m = point(am, split, 1);
    tri([hubP, e0, m], [shade, shade, shade + 0.2]);
    tri([hubP, m, e1], [shade, shade + 0.2, shade]);
    // The free tip beyond the split, narrowing to a point.
    const tip = point(am + (rand() - 0.5) * 0.02, len, 1);
    tri([e0, m, tip], [shade, shade + 0.2, shade + 0.45]);
    tri([m, e1, tip], [shade + 0.2, shade, shade + 0.45]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nrm), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  return g;
}

const FORMS = { oval, tiers, spread, palm } as const;

/** A tree of a species, from a seed, at a detail. */
export function treeParts(sp: TreeSpecies, seed: number, detail: TreeDetail): TreeParts {
  const rand = rng(seed * 7 + sp.id.length * 131);
  const det = DETAIL[detail];
  const H = sp.height[0] + (sp.height[1] - sp.height[0]) * rand();
  const mid = (sp.height[0] + sp.height[1]) / 2;
  const girth = sp.girth * (H / mid) ** 1.2;
  const b: Builder = { sp, rand, det, H, girth, tones: { dark: new Color(sp.bark.dark), light: new Color(sp.bark.light), fissures: sp.bark.fissures }, wood: [], clumps: [], fronds: [], seed };
  FORMS[sp.crown](b);

  // The crown's dark masses, a little inside its leaves.
  const coreColour = new Color(...sp.leaf.dark).multiplyScalar(0.55);
  const cores = mergedOrEmpty(
    b.clumps.map((c) => paint(ball(1, det.core[0], det.core[1]).scale(c.radii.x * 0.82, c.radii.y * 0.82, c.radii.z * 0.82).translate(c.centre.x, c.centre.y, c.centre.z), coreColour, rand, 0.25, 0.45)),
  );

  // The leaves: at their own size for a near tree, larger and fewer for a far one, covering as much.
  const len = sp.leaf.size * det.scale;
  const foliage = sp.crown === 'palm'
    ? mergedOrEmpty(b.fronds)
    : leaves(
        b.clumps,
        {
          density: det.coverage / (0.33 * len * len),
          height: H,
          leafScale: len / LEAF_UNIT,
          palette: { dark: sp.leaf.dark, light: sp.leaf.light },
          bloom: sp.bloom,
          droop: sp.leaf.droop,
        },
        rand,
      );

  const wood = mergedOrEmpty(b.wood);
  wood.computeBoundingBox();
  const box = wood.boundingBox!;
  let radius = Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z);
  for (const c of b.clumps) radius = Math.max(radius, Math.hypot(c.centre.x, c.centre.z) + Math.max(c.radii.x, c.radii.z));
  foliage.computeBoundingBox();
  const leafBox = foliage.boundingBox;
  if (leafBox && !leafBox.isEmpty()) radius = Math.max(radius, leafBox.max.x, -leafBox.min.x, leafBox.max.z, -leafBox.min.z);
  const height = Math.max(box.max.y, leafBox && !leafBox.isEmpty() ? leafBox.max.y : 0);
  // In the wind the tree leans from its foot, most at its crown, a palm's head more than a broad
  // crown; its leaves ruffle, a palm's stiff fans most.
  const sway = { foot: 0, top: height, lean: height * (sp.crown === 'palm' ? 0.06 : 0.04) };
  swayFromHeight(wood, sway);
  swayFromHeight(cores, sway);
  swayFromHeight(foliage, { ...sway, flutter: sp.crown === 'palm' ? 0.3 : sp.leaf.size * 0.5 });
  return { wood, cores, leaves: foliage, height, radius, foot: girth * 1.55 };
}
