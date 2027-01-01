import { meshSdf, smax, smin, type Sdf } from '../geometry/sdfMesh';
import type { BoneWeights, P3 } from './creatureRig';
import type { Shape } from './shapeKit';

/**
 * Building a creature's skin (Phase 14), as plain arrays so a worker can make
 * them: its shapes summed into one surface and meshed, and every vertex's
 * bone weights.
 *
 * A vertex's weights come from the shapes it lies on: a shape counts fully
 * where it is the surface, and less across the blend into its neighbours.
 * Each shape names the bones that carry it (a leg's cannon its cannon bone,
 * the barrel its spine bones by how far along it is), so the skin follows
 * the anatomy rather than the nearest bone (a belly near the stifle stays
 * with the spine). The weights are then smoothed along the surface, so
 * joints bend softly.
 */

/** A part meshed apart from the skin: an ear (in the coat), a horn, a tusk, claws. */
export type PartKind = 'ear' | 'horn' | 'tusk' | 'claw' | 'tongue';

/** A species' arrays, built in a worker: its skin and the regions painted on it, its parts, eyes and strands. */
export interface CreatureData {
  species: string;
  body: MeshData & {
    /** Per vertex, `REGIONS` channels whose meaning is the species' own (its look paints them). */
    regions: Float32Array;
  };
  parts: Array<MeshData & { kind: PartKind }>;
  /** Each eye's centre and radius; `look`, the way a light eye looks (its pupil there). */
  eyes: Array<{ centre: P3; radius: number; look?: P3; bone?: string }>;
  /** Long hair by key (`mane`, `tail`): the species' look says how each is drawn. */
  strands: Record<string, StrandData>;
}

export interface MeshData {
  position: Float32Array;
  normal: Float32Array;
  index: Uint32Array;
  /** Four bones per vertex, by index in the species' bone list. */
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
}

/** The shapes summed into one surface: each added smoothly, or carved out. */
export function shapesSdf(shapes: readonly Shape[]): Sdf {
  return (x, y, z) => {
    let d = 1e3;
    for (const s of shapes) d = s.sub ? smax(d, -s.d(x, y, z), s.k) : smin(d, s.d(x, y, z), s.k);
    return d;
  };
}

/** Each bone's share at a point, from the shapes the point lies on (dense, by bone index). */
export function shapeWeights(shapes: readonly Shape[], boneIndex: ReadonlyMap<string, number>, x: number, y: number, z: number, out: Float32Array): void {
  out.fill(0);
  let min = Infinity;
  const ds: number[] = [];
  for (let i = 0; i < shapes.length; i++) {
    const s = shapes[i]!;
    if (s.sub || !s.bones) continue;
    const d = s.d(x, y, z);
    ds[i] = d;
    if (d < min) min = d;
  }
  let total = 0;
  for (let i = 0; i < shapes.length; i++) {
    const s = shapes[i]!;
    const d = ds[i];
    if (d === undefined) continue;
    let w = 1 - (d - min) / (s.k + 0.005);
    if (w <= 0) continue;
    w *= w;
    for (const [bone, share] of s.bones!(x, y, z)) {
      const b = boneIndex.get(bone);
      if (b === undefined) throw new Error(`Shape names a bone the species lacks: ${bone}`);
      out[b]! += w * share;
      total += w * share;
    }
  }
  if (total > 0) for (let b = 0; b < out.length; b++) out[b]! /= total;
}

/** The four largest shares of each vertex's dense weights, normalised. */
export function topFour(dense: Float32Array, bones: number, count: number): { skinIndex: Uint16Array; skinWeight: Float32Array } {
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  const pick: number[] = [];
  for (let v = 0; v < count; v++) {
    const base = v * bones;
    pick.length = 0;
    for (let b = 0; b < bones; b++) if (dense[base + b]! > 1e-4) pick.push(b);
    pick.sort((a, b) => dense[base + b]! - dense[base + a]!);
    let sum = 0;
    for (let j = 0; j < 4 && j < pick.length; j++) sum += dense[base + pick[j]!]!;
    for (let j = 0; j < 4; j++) {
      const b = pick[j];
      skinIndex[v * 4 + j] = b ?? 0;
      skinWeight[v * 4 + j] = b === undefined || sum === 0 ? (j === 0 && sum === 0 ? 1 : 0) : dense[base + b]! / sum;
    }
  }
  return { skinIndex, skinWeight };
}

export interface SkinOptions {
  min: P3;
  max: P3;
  cell: number;
  /** Passes smoothing the weights along the surface. */
  smooth: number;
}

/** A creature's skin: its shapes meshed, every vertex weighted to its bones (dense weights returned too, for its regions). */
export function buildSkin(shapes: readonly Shape[], boneIds: readonly string[], o: SkinOptions): MeshData & { dense: Float32Array } {
  const sdf = shapesSdf(shapes);
  const geo = meshSdf(sdf, { min: o.min, max: o.max, cell: o.cell, project: 3, solid: true, reach: 2.2 });
  const position = geo.getAttribute('position').array as Float32Array;
  const normal = geo.getAttribute('normal').array as Float32Array;
  const index = geo.getIndex()!.array as Uint32Array;
  geo.dispose();
  const count = position.length / 3;
  const nb = boneIds.length;
  const boneIndex = new Map(boneIds.map((id, i) => [id, i]));
  let dense = new Float32Array(count * nb);
  const one = new Float32Array(nb);
  for (let v = 0; v < count; v++) {
    shapeWeights(shapes, boneIndex, position[v * 3]!, position[v * 3 + 1]!, position[v * 3 + 2]!, one);
    dense.set(one, v * nb);
  }
  // Smoothed along the surface (each pass halfway to the neighbours' mean).
  const neighbours = adjacency(index, count);
  let next = new Float32Array(dense.length);
  for (let pass = 0; pass < o.smooth; pass++) {
    for (let v = 0; v < count; v++) {
      const ns = neighbours[v]!;
      const base = v * nb;
      if (ns.length === 0) {
        next.set(dense.subarray(base, base + nb), base);
        continue;
      }
      for (let b = 0; b < nb; b++) {
        let sum = 0;
        for (const n of ns) sum += dense[n * nb + b]!;
        next[base + b] = 0.5 * dense[base + b]! + (0.5 * sum) / ns.length;
      }
    }
    [dense, next] = [next, dense];
  }
  return { position, normal, index, ...topFour(dense, nb, count), dense };
}

/** A small part meshed in its own frame (an ear), placed in the creature's space by `place`, all on one bone set. */
export function buildPart(sdf: Sdf, min: P3, max: P3, cell: number, place: (p: P3) => P3, weights: (local: P3) => BoneWeights, boneIds: readonly string[]): MeshData {
  const geo = meshSdf(sdf, { min, max, cell, project: 3, reach: 2.5 });
  const local = geo.getAttribute('position').array as Float32Array;
  const localNormal = geo.getAttribute('normal').array as Float32Array;
  const index = geo.getIndex()!.array as Uint32Array;
  geo.dispose();
  const count = local.length / 3;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const o = place([0, 0, 0]);
  const boneIndex = new Map(boneIds.map((id, i) => [id, i]));
  const nb = boneIds.length;
  const dense = new Float32Array(count * nb);
  for (let v = 0; v < count; v++) {
    const p: P3 = [local[v * 3]!, local[v * 3 + 1]!, local[v * 3 + 2]!];
    position.set(place(p), v * 3);
    // Normals turn with the frame (place is a rotation and a shift).
    const q = place([localNormal[v * 3]!, localNormal[v * 3 + 1]!, localNormal[v * 3 + 2]!]);
    normal.set([q[0] - o[0], q[1] - o[1], q[2] - o[2]], v * 3);
    for (const [bone, share] of weights(p)) {
      const i = v * nb + boneIndex.get(bone)!;
      dense[i] = (dense[i] ?? 0) + share;
    }
  }
  return { position, normal, index, ...topFour(dense, nb, count) };
}

/** Each vertex's neighbours along the mesh's edges. */
function adjacency(index: Uint32Array, count: number): number[][] {
  const sets = Array.from({ length: count }, () => new Set<number>());
  for (let t = 0; t + 2 < index.length; t += 3) {
    const a = index[t]!;
    const b = index[t + 1]!;
    const c = index[t + 2]!;
    sets[a]!.add(b).add(c);
    sets[b]!.add(a).add(c);
    sets[c]!.add(a).add(b);
  }
  return sets.map((s) => [...s]);
}

// ---- strands (mane, tail) ---------------------------------------------------

/** Where a strand grows from, the way it starts, its length (m), its width (× the base) and the bones carrying it. */
export interface StrandRoot {
  root: P3;
  dir: P3;
  length: number;
  width: number;
  weights: BoneWeights;
}

export interface StrandData {
  count: number;
  /** Points per strand. */
  n: number;
  points: Float32Array;
  widths: Float32Array;
  /** Each strand's root's four bones and weights. */
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
}

/** Moves a point onto the surface along the shape's gradient (a few Newton steps). */
export function ontoSurface(sdf: Sdf, p: P3, steps = 6): P3 {
  let [x, y, z] = p;
  const h = 0.002;
  for (let i = 0; i < steps; i++) {
    const d = sdf(x, y, z);
    const gx = (sdf(x + h, y, z) - sdf(x - h, y, z)) / (2 * h);
    const gy = (sdf(x, y + h, z) - sdf(x, y - h, z)) / (2 * h);
    const gz = (sdf(x, y, z + h) - sdf(x, y, z - h)) / (2 * h);
    const l2 = gx * gx + gy * gy + gz * gz || 1;
    x -= (d * gx) / l2;
    y -= (d * gy) / l2;
    z -= (d * gz) / l2;
  }
  return [x, y, z];
}

/** The surface's outward normal at a point. */
export function surfaceNormal(sdf: Sdf, p: P3): P3 {
  const h = 0.003;
  const [x, y, z] = p;
  const g: P3 = [sdf(x + h, y, z) - sdf(x - h, y, z), sdf(x, y + h, z) - sdf(x, y - h, z), sdf(x, y, z + h) - sdf(x, y, z - h)];
  const l = Math.hypot(...g) || 1;
  return [g[0] / l, g[1] / l, g[2] / l];
}

/**
 * Grows strands from roots: each strand starts along its own direction and
 * bends under gravity, kept a little off the body (pushed out wherever it
 * would pass inside).
 */
export function growStrands(
  sdf: Sdf,
  roots: readonly StrandRoot[],
  n: number,
  stiffness: number,
  boneIds: readonly string[],
  clearance = 0.006,
): StrandData {
  const count = roots.length;
  const points = new Float32Array(count * n * 3);
  const widths = new Float32Array(count);
  const boneIndex = new Map(boneIds.map((id, i) => [id, i]));
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  for (let s = 0; s < count; s++) {
    const r = roots[s]!;
    widths[s] = r.width;
    const step = r.length / (n - 1);
    let p: P3 = [...r.root];
    let dir: P3 = [...r.dir];
    for (let k = 0; k < n; k++) {
      points.set(p, (s * n + k) * 3);
      // Gravity turns the strand down, less where it is stiff near the root.
      const bend = (1 - stiffness) * (0.25 + (0.75 * k) / (n - 1));
      dir = normalise([dir[0], dir[1] - bend, dir[2]]);
      let q: P3 = [p[0] + dir[0] * step, p[1] + dir[1] * step, p[2] + dir[2] * step];
      const d = sdf(q[0], q[1], q[2]);
      if (d < clearance) {
        const nn = surfaceNormal(sdf, q);
        const push = clearance - d;
        q = [q[0] + nn[0] * push, q[1] + nn[1] * push, q[2] + nn[2] * push];
        dir = normalise([q[0] - p[0], q[1] - p[1], q[2] - p[2]]);
        q = [p[0] + dir[0] * step, p[1] + dir[1] * step, p[2] + dir[2] * step];
      }
      p = q;
    }
    const top = [...r.weights].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((a, [, w]) => a + w, 0) || 1;
    top.forEach(([bone, w], j) => {
      skinIndex[s * 4 + j] = boneIndex.get(bone)!;
      skinWeight[s * 4 + j] = w / sum;
    });
    if (top.length === 0) skinWeight[s * 4] = 1;
  }
  return { count, n, points, widths, skinIndex, skinWeight };
}

export function normalise(v: P3): P3 {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
