import { buildColliders, poseColliders, pushOutPosed, type PosedColliders } from '../drape/bodyColliders';
import { boundaryLoops, clip, subdivide, surfaceNormals, weldKeys, type Surface } from './garmentSurface';

/**
 * Fitted garments (Roadmap 2, Phase 10): grown from the body's own surface.
 *
 * The cut is measured on the figure at rest (a T-pose, legs straight down),
 * between heights read off the rig's joints, so the same garment fits every
 * body. The piece is subdivided for smooth cloth, then pushed off the skin
 * by its ease (snug at the waist, loose at the hem) and given soft folds.
 * It keeps the skin's weights and morphs, so it bends with every pose and
 * reshapes with every sculpt.
 */

type P3 = readonly [number, number, number];

/** A height between two joints at rest: 0 at `from`, 1 at `to`. */
export interface Level {
  from: string;
  to: string;
  t: number;
}

export interface FittedSpec {
  /** Top edge (a waistline). `frontDrop`: how much lower it sits at the front than at the back (m). */
  top: Level & { frontDrop?: number };
  /** Bottom edge (a hem). `outerRise`: how much higher at the outside of each leg than the inside (m). */
  bottom: Level & { outerRise?: number };
  /** Distance from the skin (m) through the garment, bottom (0) to top (1): [u, offset] pairs. */
  ease: readonly (readonly [number, number])[];
  /** Soft folds: how many round each leg, their depth (m) at the hem, and how far they lean (rad per m of height). */
  folds?: { count: number; depth: number; lean: number };
  /** How far the cloth bridges over the body's hollows (smoothing passes: 0 hugs every muscle). */
  drape: number;
  /** The closest the cloth comes to the skin (m). */
  minEase: number;
  /** Subdivision levels (each splits triangles in four). */
  detail: number;
}

/** What the cut measures: joint positions at rest (root space, metres). */
export type Landmarks = (jointId: string) => P3;

export interface FittedBuild {
  /** The garment's surface, its vertices pushed off the skin (bind space). */
  surface: Surface;
  /** Per vertex: distance up from the hem, and down from the top edge (m, at rest). */
  fromHem: Float32Array;
  fromTop: Float32Array;
  /** Each vertex's distance from the skin (m). */
  offset: Float32Array;
  /** The top edge's vertices, and the bottom edges' (one loop per leg). */
  topLoop: number[];
  hemLoops: number[][];
}

const level = (marks: Landmarks, l: Level) => marks(l.from)[1] + (marks(l.to)[1] - marks(l.from)[1]) * l.t;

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

/** The cut's edges as functions of a rest position (root space). */
export function cutLines(spec: FittedSpec, marks: Landmarks) {
  const topY = level(marks, spec.top);
  const bottomY = level(marks, spec.bottom);
  const front = Math.max(marks('pelvis')[2], marks('spine1')[2]);
  const legX = Math.abs(marks('thigh.L')[0]);
  const drop = spec.top.frontDrop ?? 0;
  const rise = spec.bottom.outerRise ?? 0;
  // The waistline dips towards the front over the front half of the body.
  const top = (_x: number, z: number) => topY - drop * Math.min(1, Math.max(0, (z - front + 0.12) / 0.24));
  const bottom = (x: number) => bottomY + rise * Math.max(-1, Math.min(1, (Math.abs(x) - legX) / 0.07));
  return { top, bottom, topY, bottomY, legX };
}

/**
 * Cuts, refines and shapes a fitted garment from the body's surface.
 * `unitsPerMetre`: bind-space units in a metre of the figure.
 */
export function buildFitted(body: Surface, spec: FittedSpec, marks: Landmarks, unitsPerMetre: number): FittedBuild {
  const lines = cutLines(spec, marks);
  let bare = clip(body, (x, y, z) => lines.top(x, z) - y);
  bare = clip(bare, (x, y) => y - lines.bottom(x));
  const minEase = spec.minEase * unitsPerMetre;

  // 1. The envelope, on the body's own (coarse) mesh where a pass of smoothing reaches furthest: the
  //    skin smoothed until it bridges the hollows (the crotch, between muscles) and tents over the bones
  //    (kneecaps, hip bones), kept clear of the skin. In rounds, so each push out spreads to its
  //    neighbours. Pushing the skin out first would inflate every bump instead (a kneecap pushed 4 cm
  //    out is a 6 cm bulge).
  let s: Surface = { ...bare, pos: bare.pos.slice() };
  envelope(s, bare, minEase, spec.drape, 4);
  // 2. Refined: garment and skin split the same way (the same vertices in the same order), then the
  //    envelope's facets rounded off.
  for (let k = 0; k < spec.detail; k++) {
    s = subdivide(s);
    bare = subdivide(bare);
  }
  envelope(s, bare, minEase, 6, 2);

  const n = s.n;
  const normals = surfaceNormals(bare);
  const skin = bare.pos;
  const loops = boundaryLoops(s);
  const fromHem = new Float32Array(n);
  const fromTop = new Float32Array(n);
  const offset = new Float32Array(n);
  const ease = new Float32Array(n);
  const folds = new Float32Array(n);
  const height = lines.topY - lines.bottomY || 1;
  const thighs = [marks('thigh.L'), marks('thigh.R')];
  for (let i = 0; i < n; i++) {
    const x = s.rest[i * 3]!, y = s.rest[i * 3 + 1]!, z = s.rest[i * 3 + 2]!;
    fromHem[i] = Math.max(0, y - lines.bottom(x));
    fromTop[i] = Math.max(0, lines.top(x, z) - y);
    const u = Math.min(1, Math.max(0, (y - lines.bottomY) / height));
    ease[i] = curve(spec.ease, u);
    if (spec.folds && y < thighs[0]![1]) {
      // Folds round each leg, deepest at the hem, fading out towards the hips.
      const leg = x >= 0 ? thighs[0]! : thighs[1]!;
      const a = Math.atan2(z - leg[2], x - leg[0]) * Math.sign(x || 1);
      const fade = Math.min(1, Math.max(0, 1 - u * 1.6));
      // Two waves mixed, so the folds come irregularly spaced, as cloth falls.
      const h = y - lines.bottomY;
      const mix = 0.6 * Math.cos(spec.folds.count * a + spec.folds.lean * h) + 0.4 * Math.cos(spec.folds.count * 1.7 * a + 1.3 - spec.folds.lean * 0.7 * h);
      const wave = Math.max(0, 0.5 + 0.5 * mix);
      folds[i] = spec.folds.depth * fade * fade * wave * wave;
    }
  }
  const away = (i: number) => {
    let d = 0;
    for (let k = 0; k < 3; k++) d += (s.pos[i * 3 + k]! - skin[i * 3 + k]!) * normals[i * 3 + k]!;
    return d;
  };
  // 3. The ease and the folds, out along the envelope's own (smooth) normals.
  const outward = surfaceNormals(s);
  for (let i = 0; i < n; i++) {
    const out = (Math.max(0, ease[i]! - spec.minEase) + folds[i]!) * unitsPerMetre;
    for (let k = 0; k < 3; k++) s.pos[i * 3 + k] = s.pos[i * 3 + k]! + outward[i * 3 + k]! * out;
    offset[i] = away(i) / unitsPerMetre;
  }
  // 4. Clear of the skin in its creases too (the crotch, the groin, over the hip bones), where the nearest
  //    skin is another surface than the one a vertex grew from: the drape's own skin search, at rest.
  const rest = restColliders(body, unitsPerMetre);
  const p = new Float64Array(3);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) p[k] = s.pos[i * 3 + k]! / unitsPerMetre;
    for (let pass = 0; pass < 3; pass++) pushOutPosed(rest, p, 0, spec.minEase);
    for (let k = 0; k < 3; k++) s.pos[i * 3 + k] = p[k]! * unitsPerMetre;
  }
  s.nrm = surfaceNormals(s);

  // Edges: the top loop is the one whose vertices sit at the top line.
  const atTop = (loop: number[]) => loop.reduce((sum, v) => sum + fromTop[v]!, 0) / loop.length < 0.01;
  return {
    surface: s,
    fromHem,
    fromTop,
    offset,
    topLoop: loops.find(atTop) ?? [],
    hemLoops: loops.filter((l) => !atTop(l)),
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
 * out, smoothed `passes` times in `rounds`, and after each round pushed back
 * out wherever it came closer than `clear`.
 */
function envelope(s: Surface, skin: Surface, clear: number, passes: number, rounds: number): void {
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
      if (d >= clear) continue;
      for (let k = 0; k < 3; k++) s.pos[i * 3 + k] = s.pos[i * 3 + k]! + normals[i * 3 + k]! * (clear - d);
    }
  };
  keepClear();
  if (passes <= 0) return;
  const loops = boundaryLoops(s);
  for (let r = 0; r < rounds; r++) {
    // Volume-keeping (Taubin): plain shrinking smoothing held off the skin turns into a lumpy shrink-wrap.
    smooth(s, loops, Math.ceil(passes / rounds));
    keepClear();
  }
}

/**
 * Taubin smoothing (a shrink step and an inflate step per pass), over the
 * welded mesh. Edge vertices are smoothed along their edge only, so hems
 * and waistlines stay clean lines.
 */
function smooth(s: Surface, loops: number[][], passes: number): void {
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
  void loops;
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

/**
 * How far each body vertex's skin is covered (m from the skin, 0 where it is
 * bare): soft items and hanging cloth keep this far out, so they lie on the
 * garment, not under it.
 */
export function coverage(body: Surface, spec: FittedSpec, marks: Landmarks): Float32Array {
  const lines = cutLines(spec, marks);
  const height = lines.topY - lines.bottomY || 1;
  const out = new Float32Array(body.n);
  const deepest = spec.folds ? spec.folds.depth : 0;
  for (let i = 0; i < body.n; i++) {
    const x = body.rest[i * 3]!, y = body.rest[i * 3 + 1]!, z = body.rest[i * 3 + 2]!;
    if (y > lines.top(x, z) || y < lines.bottom(x)) continue;
    const u = Math.min(1, Math.max(0, (y - lines.bottomY) / height));
    out[i] = curve(spec.ease, u) + deepest * Math.max(0, 1 - u * 1.6) ** 2;
  }
  return out;
}
