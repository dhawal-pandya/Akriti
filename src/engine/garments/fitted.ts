import { buildColliders, poseColliders, pushOutPosed, type PosedColliders } from '../drape/bodyColliders';
import { boundaryLoops, clip, subdivide, surfaceNormals, weldKeys, type Surface } from './garmentSurface';

/**
 * Fitted garments (Roadmap 2, Phase 10): grown from the body's own surface.
 *
 * The cut is measured on the figure at rest (a T-pose, legs straight down),
 * between heights read off the rig's joints, so the same garment fits every
 * body. The piece is shaped into cloth (smoothed over the body's hollows,
 * refined, eased off the skin, given folds), and keeps the skin's weights and
 * morphs, so it bends with every pose and reshapes with every sculpt. A
 * garment over another stands off it (`Surface.under`).
 *
 * Plain data in and out, so it builds in a worker.
 */

type P3 = readonly [number, number, number];

/** A height between two joints at rest: 0 at `from`, 1 at `to`. */
export interface Level {
  from: string;
  to: string;
  t: number;
}

/** A place on the figure at rest: a joint, moved by `offset` (m, figure axes: x to its left, y up, z forward). */
export interface Spot {
  joint: string;
  offset?: P3;
}

export interface FittedSpec {
  /** Top edge (a waistline). `frontDrop`: how much lower it sits at the front than at the back (m). */
  top?: Level & { frontDrop?: number };
  /** Bottom edge (a hem). `outerRise`: how much higher at the outside of each leg than the inside (m); `frontDrop` as for the top (a band at the hips). */
  bottom?: Level & { outerRise?: number; frontDrop?: number };
  /** A band between two places, across the front and the back (a cloth over one shoulder, a sash). */
  band?: { from: Spot; to: Spot; width: number };
  /** Only skin these joints mostly carry: keeps a torso garment off the arms, neck and head. */
  region?: readonly string[];
  /** Distance from the skin (m) through the garment, bottom (0) to top (1): [u, offset] pairs. */
  ease: readonly (readonly [number, number])[];
  /** Soft folds: how many round each leg, their depth (m) at the hem, and how far they lean (rad per m of height). */
  folds?: { count: number; depth: number; lean: number };
  /** Creases gathered up the middle of the back (a kaccha's end, tucked in at the spine): count, depth (m), spread at the bottom (m). */
  gather?: { count: number; depth: number; width: number };
  /** How far the cloth bridges over the body's hollows (smoothing passes: 0 hugs every muscle). */
  drape: number;
  /** The closest the cloth comes to what it covers (m). */
  minEase: number;
  /** Subdivision levels (each splits triangles in four). */
  detail: number;
  /** Edges turned over into a roll (radius, m): the top edge (a waistband) and the others (hems). */
  rolls?: { top?: number; edge?: number };
}

/** The body a garment is built on, as plain data. */
export interface GarmentBody {
  surface: Surface;
  /** Joint places at rest (root space, metres). */
  joints: Record<string, P3>;
  /** Joint → the skin's bone index. */
  bones: Record<string, number>;
  /** Bind-space units in a metre of the figure. */
  unitsPerMetre: number;
}

/** What the cut measures: joint positions at rest (root space, metres). */
export type Landmarks = (jointId: string) => P3;

export const landmarks = (joints: Record<string, P3>): Landmarks => (id) => {
  const p = joints[id];
  if (!p) throw new Error(`No joint ${id} for a garment`);
  return p;
};

export interface FittedBuild {
  /** The garment's surface, pushed off the skin (bind space), rolls included. */
  surface: Surface;
  /** Per vertex: distance from the lower edge (hem), and from the top edge (m, at rest; 1 where there is none). */
  fromHem: Float32Array;
  fromTop: Float32Array;
  /** Each vertex's distance from the skin (m). */
  offset: Float32Array;
  /** The top edge's vertices, and the other edges' (one loop per leg for a dhoti). */
  topLoop: number[];
  hemLoops: number[][];
  /** How far it stands off each body vertex (m; 0 where it does not cover it). */
  cover: Float32Array;
  /** Each vertex's own skin point, bind space (n × 3): where the cloth gives way to when pressed. */
  skin: Float32Array;
}

const level = (marks: Landmarks, l: Level) => marks(l.from)[1] + (marks(l.to)[1] - marks(l.from)[1]) * l.t;
const spot = (marks: Landmarks, s: Spot): P3 => {
  const p = marks(s.joint);
  const o = s.offset ?? [0, 0, 0];
  return [p[0] + o[0], p[1] + o[1], p[2] + o[2]];
};
const NO_EDGE = 1;

/** Piecewise-linear lookup in [u, value] pairs. */
export function curve(pairs: readonly (readonly [number, number])[], u: number): number {
  if (u <= pairs[0]![0]) return pairs[0]![1];
  for (let i = 1; i < pairs.length; i++) {
    const [u1, v1] = pairs[i]!;
    const [u0, v0] = pairs[i - 1]!;
    if (u <= u1) return v0 + ((v1 - v0) * (u - u0)) / (u1 - u0 || 1);
  }
  return pairs[pairs.length - 1]![1];
}

/** The cut's edges as functions of a rest position (root space): each ≥ 0 inside, its value the distance in. */
export function cutLines(spec: FittedSpec, marks: Landmarks) {
  const front = Math.max(marks('pelvis')[2], marks('spine1')[2]);
  const legX = Math.abs(marks('thigh.L')[0]);
  const topY = spec.top ? level(marks, spec.top) : null;
  const bottomY = spec.bottom ? level(marks, spec.bottom) : null;
  const drop = spec.top?.frontDrop ?? 0;
  const bottomDrop = spec.bottom?.frontDrop ?? 0;
  const rise = spec.bottom?.outerRise ?? 0;
  // A line dips towards the front over the front half of the body.
  const towardsFront = (z: number) => Math.min(1, Math.max(0, (z - front + 0.12) / 0.24));
  const top = topY === null ? null : (_x: number, z: number) => topY - drop * towardsFront(z);
  const bottom = bottomY === null ? null : (x: number, z: number) => bottomY + rise * Math.max(-1, Math.min(1, (Math.abs(x) - legX) / 0.07)) - bottomDrop * towardsFront(z);
  // A band: the plane through both places that holds the front-to-back axis; `side` > 0 above it.
  let band: { side: (x: number, y: number) => number; half: number; along: (x: number, y: number) => number } | null = null;
  if (spec.band) {
    const a = spot(marks, spec.band.from);
    const b = spot(marks, spec.band.to);
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    // The normal (in the x–y plane) that points up.
    const nx = dy / l, ny = -dx / l;
    const [ux, uy] = ny >= 0 ? [nx, ny] : [-nx, -ny];
    band = { side: (x, y) => (x - a[0]) * ux + (y - a[1]) * uy, half: spec.band.width / 2, along: (x, y) => ((x - a[0]) * dx + (y - a[1]) * dy) / l / l };
  }
  return { top, bottom, topY, bottomY, legX, band };
}

/** Cuts, refines and shapes a fitted garment from the body's surface (its `under` set to the layers beneath). */
export function buildFitted(body: GarmentBody, spec: FittedSpec): FittedBuild {
  const marks = landmarks(body.joints);
  const units = body.unitsPerMetre;
  const lines = cutLines(spec, marks);
  let bare = onlyMorphsWithin(body.surface, lines);
  if (lines.top) {
    const top = lines.top;
    bare = clip(bare, (x, y, z) => top(x, z) - y);
  }
  if (lines.bottom) {
    const bottom = lines.bottom;
    bare = clip(bare, (x, y, z) => y - bottom(x, z));
  }
  if (lines.band) {
    const { side, half } = lines.band;
    bare = clip(bare, (x, y) => half - side(x, y));
    bare = clip(bare, (x, y) => half + side(x, y));
  }
  if (spec.region) {
    const allowed = new Set(spec.region.map((j) => body.bones[j]).filter((b): b is number => b !== undefined));
    const field = (s: Surface) => (i: number) => {
      let w = 0;
      for (let k = 0; k < 4; k++) if (allowed.has(s.bones[i * 4 + k]!)) w += s.weights[i * 4 + k]!;
      // Scaled so the cut's snap (4 mm) is a weight of 0.04.
      return (w - 0.5) * 0.1;
    };
    const f = field(bare);
    bare = clip(bare, (_x, _y, _z, i) => f(i));
  }
  // Where each vertex sits between the edges (rest places): distance from the lower and the upper edge.
  const edges = (s: Surface) => {
    const fromHem = new Float32Array(s.n).fill(NO_EDGE);
    const fromTop = new Float32Array(s.n).fill(NO_EDGE);
    for (let i = 0; i < s.n; i++) {
      const x = s.rest[i * 3]!, y = s.rest[i * 3 + 1]!, z = s.rest[i * 3 + 2]!;
      if (lines.bottom) fromHem[i] = Math.max(0, y - lines.bottom(x, z));
      if (lines.top) fromTop[i] = Math.max(0, lines.top(x, z) - y);
      if (lines.band) {
        const d = lines.band.side(x, y);
        fromHem[i] = Math.min(fromHem[i]!, Math.max(0, lines.band.half + d));
        fromTop[i] = Math.min(fromTop[i]!, Math.max(0, lines.band.half - d));
      }
    }
    return { fromHem, fromTop };
  };
  const clearOf = (s: Surface) => Float32Array.from(s.under, (u) => (spec.minEase + u) * units);

  // 1. The envelope, on the body's own (coarse) mesh where a pass of smoothing reaches furthest: the
  //    skin smoothed until it bridges the hollows (the crotch, between muscles) and tents over the bones
  //    (kneecaps, hip bones), kept clear of the skin and the layers beneath. In rounds, so each push out
  //    spreads to its neighbours. Pushing the skin out first would inflate every bump instead (a kneecap
  //    pushed 4 cm out is a 6 cm bulge).
  let s: Surface = { ...bare, pos: bare.pos.slice() };
  envelope(s, bare, clearOf(bare), spec.drape, 4);
  // 2. Refined: garment and skin split the same way (the same vertices in the same order), then the
  //    envelope's facets rounded off.
  for (let k = 0; k < spec.detail; k++) {
    s = subdivide(s);
    bare = subdivide(bare);
  }
  envelope(s, bare, clearOf(bare), 6, 2);

  const n = s.n;
  const normals = surfaceNormals(bare);
  const skin = bare.pos;
  const loops = boundaryLoops(s);
  const { fromHem, fromTop } = edges(s);
  const offset = new Float32Array(n);
  const extra = new Float32Array(n);
  let highest = -Infinity, lowest = Infinity;
  for (let i = 0; i < n; i++) {
    highest = Math.max(highest, s.rest[i * 3 + 1]!);
    lowest = Math.min(lowest, s.rest[i * 3 + 1]!);
  }
  const topY = lines.topY ?? highest;
  const bottomY = lines.bottomY ?? lowest;
  const height = topY - bottomY || 1;
  const thighs = [marks('thigh.L'), marks('thigh.R')];
  const pelvis = marks('pelvis');
  for (let i = 0; i < n; i++) {
    const x = s.rest[i * 3]!, y = s.rest[i * 3 + 1]!, z = s.rest[i * 3 + 2]!;
    const u = Math.min(1, Math.max(0, (y - bottomY) / height));
    let out = Math.max(0, curve(spec.ease, u) - spec.minEase);
    if (spec.folds && y < thighs[0]![1]) {
      // Folds round each leg, deepest at the hem, fading out towards the hips.
      const leg = x >= 0 ? thighs[0]! : thighs[1]!;
      const a = Math.atan2(z - leg[2], x - leg[0]) * Math.sign(x || 1);
      const fade = Math.min(1, Math.max(0, 1 - u * 1.6));
      // Two waves mixed, so the folds come irregularly spaced, as cloth falls.
      const h = y - bottomY;
      const mix = 0.6 * Math.cos(spec.folds.count * a + spec.folds.lean * h) + 0.4 * Math.cos(spec.folds.count * 1.7 * a + 1.3 - spec.folds.lean * 0.7 * h);
      const wave = Math.max(0, 0.5 + 0.5 * mix);
      out += spec.folds.depth * fade * fade * wave * wave;
    }
    if (spec.gather && z < pelvis[2]) out += gathered(spec.gather, x, y, topY, thighs[0]![1] - 0.1);
    extra[i] = out;
  }
  const away = (i: number) => {
    let d = 0;
    for (let k = 0; k < 3; k++) d += (s.pos[i * 3 + k]! - skin[i * 3 + k]!) * normals[i * 3 + k]!;
    return d;
  };
  // 3. The ease, the folds and the creases, out along the envelope's own (smooth) normals.
  const outward = surfaceNormals(s);
  for (let i = 0; i < n; i++) {
    const out = extra[i]! * units;
    for (let k = 0; k < 3; k++) s.pos[i * 3 + k] = s.pos[i * 3 + k]! + outward[i * 3 + k]! * out;
  }
  // 4. Clear of the skin in its creases too (the crotch, the groin, over the hip bones), where the nearest
  //    skin is another surface than the one a vertex grew from: the drape's own skin search, at rest.
  const rest = restColliders(body.surface, units);
  const p = new Float64Array(3);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) p[k] = s.pos[i * 3 + k]! / units;
    for (let pass = 0; pass < 3; pass++) pushOutPosed(rest, p, 0, spec.minEase + s.under[i]!);
    for (let k = 0; k < 3; k++) s.pos[i * 3 + k] = p[k]! * units;
    offset[i] = away(i) / units;
  }
  s.nrm = surfaceNormals(s);

  // How far it stands off each body vertex it grew from.
  const cover = new Float32Array(body.surface.n);
  for (let i = 0; i < n; i++) {
    const src = s.source[i]!;
    if (src >= 0) cover[src] = Math.max(cover[src]!, offset[i]!);
  }

  // Edges: the top loop is the one whose vertices sit at the top line.
  const atTop = (loop: number[]) => loop.reduce((sum, v) => sum + fromTop[v]!, 0) / loop.length < 0.01;
  const topLoop = loops.find(atTop) ?? [];
  const hemLoops = loops.filter((l) => l !== topLoop);
  // Borders are measured from the edges as they lie on the finished cloth: smoothing slides the cloth a
  // little over the places it was cut from, and a border drawn from those would wobble.
  if (topLoop.length) distanceFrom(s, [topLoop], units, fromTop);
  if (hemLoops.length) distanceFrom(s, hemLoops, units, fromHem);
  // 5. Rolled edges: a waistband along the top, turned hems along the rest.
  const rolls: { loop: number[]; radius: number; top: boolean }[] = [];
  if (spec.rolls?.top && topLoop.length) rolls.push({ loop: topLoop, radius: spec.rolls.top, top: true });
  if (spec.rolls?.edge) for (const l of hemLoops) rolls.push({ loop: l, radius: spec.rolls.edge, top: false });
  const rolled = rolls.length ? addRolls(s, rolls, fromHem, fromTop, offset, units, skin) : { surface: s, fromHem, fromTop, offset, skin: skin.slice() };
  // Near every edge, the body is covered as thickly as the edge stands (with its roll): the edges run
  // between the body's vertices, so the copies alone would miss them, and a garment over this one
  // would cut through its rolled edge.
  const edgeRolls = [{ loop: topLoop, radius: spec.rolls?.top ?? 0 }, ...hemLoops.map((loop) => ({ loop, radius: spec.rolls?.edge ?? 0 }))];
  coverEdges(body.surface, s, edgeRolls, offset, cover);
  return { surface: rolled.surface, fromHem: rolled.fromHem, fromTop: rolled.fromTop, offset: rolled.offset, topLoop, hemLoops, cover, skin: rolled.skin };
}

/**
 * The body with only the morphs that move the skin within 2 cm of the cut
 * (the face's never reach a dhoti): cutting copies every morph of every
 * vertex, and a body has dozens.
 */
function onlyMorphsWithin(s: Surface, lines: ReturnType<typeof cutLines>): Surface {
  const near = (x: number, y: number, z: number) =>
    (!lines.top || lines.top(x, z) - y > -0.02) && (!lines.bottom || y - lines.bottom(x, z) > -0.02) && (!lines.band || lines.band.half - Math.abs(lines.band.side(x, y)) > -0.02);
  const inside: number[] = [];
  for (let i = 0; i < s.n; i++) if (near(s.rest[i * 3]!, s.rest[i * 3 + 1]!, s.rest[i * 3 + 2]!)) inside.push(i);
  const keep = s.morphPos.map((m) => inside.some((i) => Math.abs(m[i * 3]!) + Math.abs(m[i * 3 + 1]!) + Math.abs(m[i * 3 + 2]!) > 1e-7));
  return { ...s, morphPos: s.morphPos.filter((_, j) => keep[j]), morphNrm: s.morphNrm.filter((_, j) => keep[j]), morphIndex: s.morphIndex.filter((_, j) => keep[j]) };
}

/**
 * Writes into `out` each vertex's distance (m) from the nearest of `loops`,
 * where `out` (the estimate from the rest places) is within 15 cm; borders
 * are never wider.
 */
function distanceFrom(s: Surface, loops: number[][], units: number, out: Float32Array): void {
  const CELL = 0.03 * units;
  const key = (cx: number, cy: number, cz: number) => ((cx + 4096) * 8192 + (cy + 4096)) * 8192 + (cz + 4096);
  const grid = new Map<number, number[]>();
  const pts: number[] = [];
  for (const l of loops)
    for (const v of l) {
      const k = key(Math.floor(s.pos[v * 3]! / CELL), Math.floor(s.pos[v * 3 + 1]! / CELL), Math.floor(s.pos[v * 3 + 2]! / CELL));
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(pts.length / 3);
      pts.push(s.pos[v * 3]!, s.pos[v * 3 + 1]!, s.pos[v * 3 + 2]!);
    }
  const reach = 5;
  for (let i = 0; i < s.n; i++) {
    if (out[i]! > 0.15) continue;
    const x = s.pos[i * 3]!, y = s.pos[i * 3 + 1]!, z = s.pos[i * 3 + 2]!;
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), cz = Math.floor(z / CELL);
    let best = Infinity;
    // Rings of cells outwards, stopping once the nearest found is nearer than the next ring.
    for (let ring = 0; ring <= reach && best > ((ring - 1) * CELL) ** 2; ring++)
      for (let a = -ring; a <= ring; a++)
        for (let b = -ring; b <= ring; b++)
          for (let c = -ring; c <= ring; c++) {
            if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) !== ring) continue;
            const list = grid.get(key(cx + a, cy + b, cz + c));
            if (!list) continue;
            for (const p of list) {
              const d = (pts[p * 3]! - x) ** 2 + (pts[p * 3 + 1]! - y) ** 2 + (pts[p * 3 + 2]! - z) ** 2;
              if (d < best) best = d;
            }
          }
    out[i] = Math.min(NO_EDGE, Math.sqrt(best) / units);
  }
}

/**
 * Raises `cover` on body vertices beside an edge (at rest) to the edge's
 * height off the skin: the cloth's own up to 5 mm away, and its roll's round
 * profile over the roll's width.
 */
function coverEdges(body: Surface, s: Surface, edges: { loop: number[]; radius: number }[], offset: Float32Array, cover: Float32Array): void {
  const CELL = 0.025;
  const grid = new Map<string, { x: number; y: number; z: number; h: number; r: number }[]>();
  const cell = (x: number, y: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`;
  for (const { loop, radius } of edges)
    for (const v of loop) {
      const x = s.rest[v * 3]!, y = s.rest[v * 3 + 1]!, z = s.rest[v * 3 + 2]!;
      const k = cell(x, y, z);
      (grid.get(k) ?? grid.set(k, []).get(k)!).push({ x, y, z, h: offset[v]!, r: radius });
    }
  if (!grid.size) return;
  for (let i = 0; i < body.n; i++) {
    const x = body.rest[i * 3]!, y = body.rest[i * 3 + 1]!, z = body.rest[i * 3 + 2]!;
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), cz = Math.floor(z / CELL);
    let h = 0;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (let c = -1; c <= 1; c++)
          for (const p of grid.get(`${cx + a},${cy + b},${cz + c}`) ?? []) {
            const d = Math.sqrt((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2);
            // At least the body's own vertex spacing, or the garment above would interpolate across it.
            const wide = Math.max(1.5 * p.r, 0.015);
            if (d < 0.005) h = Math.max(h, p.h);
            if (p.r > 0 && d < wide) h = Math.max(h, p.h + 2 * p.r * Math.sqrt(1 - (d / wide) ** 2));
          }
    if (h > 0) cover[i] = Math.max(cover[i]!, h);
  }
}

/**
 * The creases of a kaccha's end, which comes up between the legs and is
 * tucked in at the middle of the back: ridges gathered at the waist,
 * spreading towards the crotch, deepest near the tuck.
 */
function gathered(g: NonNullable<FittedSpec['gather']>, x: number, y: number, topY: number, crotchY: number): number {
  const t = (topY - y) / Math.max(0.05, topY - crotchY);
  if (t < 0 || t > 1) return 0;
  const spread = g.width * (0.25 + 0.75 * t);
  const sigma = (spread / g.count) * 0.32;
  let sum = 0;
  for (let k = 0; k < g.count; k++) {
    const at = (k / Math.max(1, g.count - 1) - 0.5) * spread;
    // Irregular: alternate ridges a little shallower.
    sum += (k % 2 ? 0.7 : 1) * Math.exp(-(((x - at) / sigma) ** 2));
  }
  const fade = Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.6 * (1 - 0.4 * t);
  return g.depth * Math.min(1, sum) * fade;
}

/**
 * Turns edges over: a tube along each loop (the roll a cloth makes when its
 * edge is folded or rolled), lying on the cloth and covering the bare edge.
 * Its vertices carry the edge's skin weights, morphs and place.
 */
function addRolls(
  s: Surface,
  rolls: { loop: number[]; radius: number; top: boolean }[],
  fromHem: Float32Array,
  fromTop: Float32Array,
  offset: Float32Array,
  units: number,
  skin: Float32Array,
): { surface: Surface; fromHem: Float32Array; fromTop: Float32Array; offset: Float32Array; skin: Float32Array } {
  const SEG = 8;
  const weld = weldKeys(s);
  // Neighbours (welded) of each vertex, to find which way the cloth runs from an edge.
  const nbr = new Map<number, Set<number>>();
  for (let t = 0; t < s.index.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = weld[s.index[t + k]!]!, b = weld[s.index[t + ((k + 1) % 3)]!]!;
      if (a === b) continue;
      (nbr.get(a) ?? nbr.set(a, new Set()).get(a)!).add(b);
      (nbr.get(b) ?? nbr.set(b, new Set()).get(b)!).add(a);
    }
  const added = rolls.reduce((sum, r) => sum + r.loop.length * SEG, 0);
  const n = s.n + added;
  const grow = <T extends Float32Array | Int32Array | Uint16Array>(a: T, per: number, make: (len: number) => T): T => {
    const out = make(n * per);
    out.set(a);
    return out;
  };
  const pos = grow(s.pos, 3, (l) => new Float32Array(l));
  const nrm = grow(s.nrm, 3, (l) => new Float32Array(l));
  const rest = grow(s.rest, 3, (l) => new Float32Array(l));
  const bones = grow(s.bones, 4, (l) => new Uint16Array(l));
  const weights = grow(s.weights, 4, (l) => new Float32Array(l));
  const under = grow(s.under, 1, (l) => new Float32Array(l));
  const source = grow(s.source, 1, (l) => new Int32Array(l)).fill(-1, s.n);
  const morphPos = s.morphPos.map((m) => grow(m, 3, (l) => new Float32Array(l)));
  const morphNrm = s.morphNrm.map((m) => grow(m, 3, (l) => new Float32Array(l)));
  const hem = grow(fromHem, 1, (l) => new Float32Array(l));
  const top = grow(fromTop, 1, (l) => new Float32Array(l));
  const off = grow(offset, 1, (l) => new Float32Array(l));
  const skinOut = grow(skin, 3, (l) => new Float32Array(l));
  const index = Array.from(s.index);
  let next = s.n;
  for (const { loop, radius, top: isTop } of rolls) {
    const r = radius * units;
    const edge = new Set(loop);
    const first = next;
    const L = loop.length;
    // Each edge vertex's place, normal and the way into the cloth (towards its neighbours off the edge).
    const raw = loop.map((v) => {
      const P = [s.pos[v * 3]!, s.pos[v * 3 + 1]!, s.pos[v * 3 + 2]!];
      const N = [s.nrm[v * 3]!, s.nrm[v * 3 + 1]!, s.nrm[v * 3 + 2]!];
      const T = [0, 0, 0];
      let m = 0;
      for (const u of nbr.get(v) ?? []) {
        if (edge.has(u)) continue;
        for (let k = 0; k < 3; k++) T[k] = T[k]! + s.pos[u * 3 + k]! - P[k]!;
        m++;
      }
      if (!m) T[1] = isTop ? -1 : 1;
      return { P, N, T };
    });
    // Averaged along the edge (a few vertices each way), so the roll runs smooth instead of following
    // every step of the cut.
    const W = 3;
    const along = (pick: (k: number) => number[]) =>
      raw.map((_, k) => {
        const acc = [0, 0, 0];
        for (let d = -W; d <= W; d++) {
          const q = pick((((k + d) % L) + L) % L);
          for (let c = 0; c < 3; c++) acc[c] = acc[c]! + q[c]!;
        }
        return acc.map((x) => x / (2 * W + 1));
      });
    const Ps = along((k) => raw[k]!.P);
    const Ns = along((k) => raw[k]!.N);
    const Ts = along((k) => raw[k]!.T);
    loop.forEach((v, idx) => {
      const N = Ns[idx]!;
      const nl = Math.hypot(N[0]!, N[1]!, N[2]!) || 1;
      for (let k = 0; k < 3; k++) N[k] = N[k]! / nl;
      const T = Ts[idx]!;
      const dn = T[0]! * N[0]! + T[1]! * N[1]! + T[2]! * N[2]!;
      for (let k = 0; k < 3; k++) T[k] = T[k]! - N[k]! * dn;
      const tl = Math.hypot(T[0]!, T[1]!, T[2]!) || 1;
      for (let k = 0; k < 3; k++) T[k] = T[k]! / tl;
      // The tube lies on the cloth with the bare edge inside it.
      const P = Ps[idx]!;
      const C = [0, 1, 2].map((k) => P[k]! + N[k]! * r * 0.9 + T[k]! * r * 0.3);
      for (let j = 0; j < SEG; j++) {
        const th = (j / SEG) * Math.PI * 2;
        const c = Math.cos(th), sn = Math.sin(th);
        const i = next++;
        for (let k = 0; k < 3; k++) {
          const dir = c * N[k]! + sn * T[k]!;
          pos[i * 3 + k] = C[k]! + dir * r;
          nrm[i * 3 + k] = dir;
          rest[i * 3 + k] = s.rest[v * 3 + k]!;
        }
        for (let k = 0; k < 4; k++) {
          bones[i * 4 + k] = s.bones[v * 4 + k]!;
          weights[i * 4 + k] = s.weights[v * 4 + k]!;
        }
        under[i] = s.under[v]!;
        s.morphPos.forEach((mp, q) => morphPos[q]!.set(mp.subarray(v * 3, v * 3 + 3), i * 3));
        s.morphNrm.forEach((mn, q) => morphNrm[q]!.set(mn.subarray(v * 3, v * 3 + 3), i * 3));
        // A hem's roll is all border; a waistband shows its border along the top third, the cloth below.
        // (The crest is where the tube faces out of the cloth's edge, away from the cloth.)
        const phi = Math.atan2(sn, c) + Math.PI / 2;
        const fromCrest = Math.abs(Math.atan2(Math.sin(phi), Math.cos(phi)));
        hem[i] = isTop ? fromHem[v]! : 0;
        top[i] = isTop ? (fromCrest / (Math.PI / 3)) * 0.022 : fromTop[v]!;
        off[i] = offset[v]! + radius * (0.9 + c);
        skinOut.set(skin.subarray(v * 3, v * 3 + 3), i * 3);
      }
    });
    for (let k = 0; k < L; k++) {
      const a = first + k * SEG, b = first + ((k + 1) % L) * SEG;
      for (let j = 0; j < SEG; j++) {
        const j1 = (j + 1) % SEG;
        index.push(a + j, b + j, a + j1, a + j1, b + j, b + j1);
      }
    }
  }
  return {
    surface: { n, pos, nrm, rest, bones, weights, morphPos, morphNrm, morphIndex: s.morphIndex, index: new Uint32Array(index), under, source },
    fromHem: hem,
    fromTop: top,
    offset: off,
    skin: skinOut,
  };
}

/** The whole body at rest as the drape sees a skin (metres), for the final clearance. */
function restColliders(body: Surface, unitsPerMetre: number): PosedColliders {
  const normals = surfaceNormals(body);
  const points = Float32Array.from(body.pos, (v) => v / unitsPerMetre);
  const bones = new Uint16Array(body.n * 4);
  const weights = new Float32Array(body.n * 4);
  for (let i = 0; i < body.n; i++) weights[i * 4] = 1;
  const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return poseColliders(buildColliders({ bodyKey: 'rest', points, normals, bones, weights, rest: identity }), identity);
}

/**
 * Makes `s` (the same mesh as `skin`) an envelope of the skin: pushed `clear`
 * out (per vertex), smoothed `passes` times in `rounds`, and after each round
 * pushed back out wherever it came closer than its `clear`.
 */
function envelope(s: Surface, skin: Surface, clear: Float32Array, passes: number, rounds: number): void {
  const normals = surfaceNormals(skin);
  const n = s.n;
  const away = (i: number) => {
    let d = 0;
    for (let k = 0; k < 3; k++) d += (s.pos[i * 3 + k]! - skin.pos[i * 3 + k]!) * normals[i * 3 + k]!;
    return d;
  };
  const keepClear = () => {
    for (let i = 0; i < n; i++) {
      const d = away(i);
      if (d >= clear[i]!) continue;
      for (let k = 0; k < 3; k++) s.pos[i * 3 + k] = s.pos[i * 3 + k]! + normals[i * 3 + k]! * (clear[i]! - d);
    }
  };
  keepClear();
  if (passes <= 0) return;
  for (let r = 0; r < rounds; r++) {
    // Volume-keeping (Taubin): plain shrinking smoothing held off the skin turns into a lumpy shrink-wrap.
    smooth(s, Math.ceil(passes / rounds));
    keepClear();
  }
}

/**
 * Taubin smoothing (a shrink step and an inflate step per pass), over the
 * welded mesh. Edge vertices are smoothed along their edge only, so hems
 * and waistlines stay clean lines.
 */
function smooth(s: Surface, passes: number): void {
  const weld = weldKeys(s);
  const nbr = new Map<number, Set<number>>();
  const link = (a: number, b: number) => {
    if (a === b) return;
    (nbr.get(a) ?? nbr.set(a, new Set()).get(a)!).add(b);
  };
  for (let t = 0; t < s.index.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = weld[s.index[t + k]!]!, b = weld[s.index[t + ((k + 1) % 3)]!]!;
      link(a, b);
      link(b, a);
    }
  // Edge vertices (on an edge used by one triangle): only their neighbours along the edge, read off the
  // edges themselves (a walk round each loop can miss a vertex where two runs of edge touch).
  const uses = new Map<string, number>();
  const key = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);
  for (let t = 0; t < s.index.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const e = key(weld[s.index[t + k]!]!, weld[s.index[t + ((k + 1) % 3)]!]!);
      uses.set(e, (uses.get(e) ?? 0) + 1);
    }
  const along = new Map<number, Set<number>>();
  for (const [e, count] of uses) {
    if (count !== 1) continue;
    const [a, b] = e.split(':').map(Number) as [number, number];
    if (a === b) continue;
    (along.get(a) ?? along.set(a, new Set()).get(a)!).add(b);
    (along.get(b) ?? along.set(b, new Set()).get(b)!).add(a);
  }
  for (const [v, set] of along) nbr.set(v, set);
  const ids = [...nbr.keys()];
  const lists = ids.map((v) => [...nbr.get(v)!]);
  const tmp = new Float64Array(ids.length * 3);
  const step = (f: number) => {
    ids.forEach((v, j) => {
      const list = lists[j]!;
      let x = 0, y = 0, z = 0;
      for (const u of list) {
        x += s.pos[u * 3]!;
        y += s.pos[u * 3 + 1]!;
        z += s.pos[u * 3 + 2]!;
      }
      const m = list.length || 1;
      tmp[j * 3] = s.pos[v * 3]! + f * (x / m - s.pos[v * 3]!);
      tmp[j * 3 + 1] = s.pos[v * 3 + 1]! + f * (y / m - s.pos[v * 3 + 1]!);
      tmp[j * 3 + 2] = s.pos[v * 3 + 2]! + f * (z / m - s.pos[v * 3 + 2]!);
    });
    ids.forEach((v, j) => {
      s.pos[v * 3] = tmp[j * 3]!;
      s.pos[v * 3 + 1] = tmp[j * 3 + 1]!;
      s.pos[v * 3 + 2] = tmp[j * 3 + 2]!;
    });
  };
  for (let p = 0; p < passes; p++) {
    step(0.5);
    step(-0.53);
  }
  // Seam copies (split vertices) take their welded twin's place.
  for (let i = 0; i < s.n; i++) {
    const w = weld[i]!;
    if (w === i) continue;
    s.pos[i * 3] = s.pos[w * 3]!;
    s.pos[i * 3 + 1] = s.pos[w * 3 + 1]!;
    s.pos[i * 3 + 2] = s.pos[w * 3 + 2]!;
  }
}
