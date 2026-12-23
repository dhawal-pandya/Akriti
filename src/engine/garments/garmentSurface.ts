import type { BufferGeometry, Matrix4 } from 'three';

/**
 * A piece of the body's own surface, cut out to become a garment (Roadmap 2,
 * Phase 10). Everything a vertex carries is kept and interpolated: its place
 * in bind space, normal, skin weights and the body's morph deltas, so the
 * garment bends with the skeleton and reshapes with the sculpts exactly like
 * the skin under it. Each vertex also carries its place in the figure at
 * rest (`rest`, root space), on which a garment's cut is measured.
 *
 * Plain typed arrays, no three.js objects, so it runs in Node tests and in a
 * worker alike.
 */
export interface Surface {
  /** Vertex count. */
  n: number;
  /** Bind-space positions and normals (n × 3). */
  pos: Float32Array;
  nrm: Float32Array;
  /** Root-space positions at rest (n × 3): where a cut is measured. */
  rest: Float32Array;
  /** Four bone indices and weights per vertex. */
  bones: Uint16Array;
  weights: Float32Array;
  /** Morph deltas (relative), each n × 3; the body's morph index of each. */
  morphPos: Float32Array[];
  morphNrm: Float32Array[];
  morphIndex: number[];
  /** Triangles. */
  index: Uint32Array;
  /** How far the layers beneath stand off the skin here (m); carried through cuts like a place. */
  under: Float32Array;
  /** The body vertex each vertex is a copy of, or -1 for a vertex made on an edge. */
  source: Int32Array;
}

/** Reads the body mesh's surface (`toRoot`: mesh space → root space at rest). */
export function surfaceOf(geometry: BufferGeometry, toRoot: Matrix4): Surface {
  const p = geometry.getAttribute('position');
  const nm = geometry.getAttribute('normal');
  const si = geometry.getAttribute('skinIndex');
  const sw = geometry.getAttribute('skinWeight');
  const n = p.count;
  const pos = new Float32Array(n * 3);
  const nrm = new Float32Array(n * 3);
  const rest = new Float32Array(n * 3);
  const bones = new Uint16Array(n * 4);
  const weights = new Float32Array(n * 4);
  const e = toRoot.elements;
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    pos.set([x, y, z], i * 3);
    nrm.set([nm.getX(i), nm.getY(i), nm.getZ(i)], i * 3);
    rest[i * 3] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
    rest[i * 3 + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
    rest[i * 3 + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
    for (let k = 0; k < 4; k++) {
      bones[i * 4 + k] = si.getComponent(i, k);
      weights[i * 4 + k] = sw.getComponent(i, k);
    }
  }
  const mp = geometry.morphAttributes.position ?? [];
  const mn = geometry.morphAttributes.normal ?? [];
  const morphPos: Float32Array[] = [];
  const morphNrm: Float32Array[] = [];
  const morphIndex: number[] = [];
  const read = (a: (typeof mp)[number]) => {
    // Plain float attributes are copied whole; anything else component by component.
    if (!('isInterleavedBufferAttribute' in a) && a.array instanceof Float32Array && a.itemSize === 3 && !a.normalized) return a.array.slice(0, n * 3);
    return Float32Array.from({ length: n * 3 }, (_, j) => a.getComponent(Math.floor(j / 3), j % 3));
  };
  mp.forEach((a, m) => {
    morphPos.push(read(a));
    const b = mn[m];
    morphNrm.push(b ? read(b) : new Float32Array(n * 3));
    morphIndex.push(m);
  });
  const idx = geometry.getIndex();
  const index = idx ? Uint32Array.from({ length: idx.count }, (_, i) => idx.getX(i)) : Uint32Array.from({ length: n }, (_, i) => i);
  return { n, pos, nrm, rest, bones, weights, morphPos, morphNrm, morphIndex, index, under: new Float32Array(n), source: Int32Array.from({ length: n }, (_, i) => i) };
}

/** Builds surfaces vertex by vertex, merging new vertices made on the same edge. */
class SurfaceBuilder {
  pos: number[] = [];
  nrm: number[] = [];
  rest: number[] = [];
  bones: number[] = [];
  weights: number[] = [];
  morphPos: number[][];
  morphNrm: number[][];
  under: number[] = [];
  source: number[] = [];
  index: number[] = [];
  private n = 0;
  private readonly edges = new Map<string, number>();
  private readonly kept = new Map<number, number>();

  constructor(private readonly src: Surface) {
    this.morphPos = src.morphPos.map(() => []);
    this.morphNrm = src.morphNrm.map(() => []);
  }

  /** The source vertex `i`, copied once. */
  vertex(i: number): number {
    const had = this.kept.get(i);
    if (had !== undefined) return had;
    const s = this.src;
    for (let k = 0; k < 3; k++) {
      this.pos.push(s.pos[i * 3 + k]!);
      this.nrm.push(s.nrm[i * 3 + k]!);
      this.rest.push(s.rest[i * 3 + k]!);
    }
    for (let k = 0; k < 4; k++) {
      this.bones.push(s.bones[i * 4 + k]!);
      this.weights.push(s.weights[i * 4 + k]!);
    }
    s.morphPos.forEach((m, j) => this.morphPos[j]!.push(m[i * 3]!, m[i * 3 + 1]!, m[i * 3 + 2]!));
    s.morphNrm.forEach((m, j) => this.morphNrm[j]!.push(m[i * 3]!, m[i * 3 + 1]!, m[i * 3 + 2]!));
    this.under.push(s.under[i]!);
    this.source.push(s.source[i]!);
    this.kept.set(i, this.n);
    return this.n++;
  }

  /** A vertex `t` of the way from source vertex `a` to `b` (one per edge and `t`). */
  between(a: number, b: number, t: number): number {
    const key = a < b ? `${a}:${b}:${t.toFixed(6)}` : `${b}:${a}:${(1 - t).toFixed(6)}`;
    const had = this.edges.get(key);
    if (had !== undefined) return had;
    const s = this.src;
    const lerp = (arr: Float32Array, k: number, stride: number) => arr[a * stride + k]! * (1 - t) + arr[b * stride + k]! * t;
    for (let k = 0; k < 3; k++) {
      this.pos.push(lerp(s.pos, k, 3));
      this.nrm.push(lerp(s.nrm, k, 3));
      this.rest.push(lerp(s.rest, k, 3));
    }
    const [bi, bw] = mergeWeights(s, a, b, t);
    this.bones.push(...bi);
    this.weights.push(...bw);
    s.morphPos.forEach((m, j) => this.morphPos[j]!.push(lerp(m, 0, 3), lerp(m, 1, 3), lerp(m, 2, 3)));
    s.morphNrm.forEach((m, j) => this.morphNrm[j]!.push(lerp(m, 0, 3), lerp(m, 1, 3), lerp(m, 2, 3)));
    this.under.push(lerp(s.under, 0, 1));
    this.source.push(t === 0 ? s.source[a]! : t === 1 ? s.source[b]! : -1);
    this.edges.set(key, this.n);
    return this.n++;
  }

  tri(a: number, b: number, c: number) {
    this.index.push(a, b, c);
  }

  build(): Surface {
    return {
      n: this.n,
      pos: new Float32Array(this.pos),
      nrm: new Float32Array(this.nrm),
      rest: new Float32Array(this.rest),
      bones: new Uint16Array(this.bones),
      weights: new Float32Array(this.weights),
      morphPos: this.morphPos.map((m) => new Float32Array(m)),
      morphNrm: this.morphNrm.map((m) => new Float32Array(m)),
      morphIndex: [...this.src.morphIndex],
      index: new Uint32Array(this.index),
      under: new Float32Array(this.under),
      source: new Int32Array(this.source),
    };
  }
}

/** Two vertices' skin weights blended: the four strongest bones kept, renormalised. */
function mergeWeights(s: Surface, a: number, b: number, t: number): [number[], number[]] {
  const acc = new Map<number, number>();
  for (let k = 0; k < 4; k++) {
    const wa = s.weights[a * 4 + k]! * (1 - t);
    const wb = s.weights[b * 4 + k]! * t;
    if (wa) acc.set(s.bones[a * 4 + k]!, (acc.get(s.bones[a * 4 + k]!) ?? 0) + wa);
    if (wb) acc.set(s.bones[b * 4 + k]!, (acc.get(s.bones[b * 4 + k]!) ?? 0) + wb);
  }
  const top = [...acc].sort((x, y) => y[1] - x[1]).slice(0, 4);
  const total = top.reduce((sum, [, w]) => sum + w, 0) || 1;
  const bones = [0, 0, 0, 0];
  const weights = [0, 0, 0, 0];
  top.forEach(([bone, w], k) => {
    bones[k] = bone;
    weights[k] = w / total;
  });
  return [bones, weights];
}

/** Vertices this close to a cut (m, at rest) are taken as on it: no needle-thin triangles along a hem. */
const SNAP = 0.004;

/**
 * Keeps the part of the surface where `field` ≥ 0 (`field` is read off each
 * vertex's rest place, or its index for fields carried per vertex). Triangles across the line are cut on it, so the edge
 * is a clean line (a hem), not the body's triangle edges. A vertex within
 * `SNAP` of the line counts as on it, so the cut never leaves slivers (their
 * normals are meaningless, and a garment pushed out along them spikes).
 */
export function clip(s: Surface, field: (x: number, y: number, z: number, i: number) => number): Surface {
  const f = new Float64Array(s.n);
  for (let i = 0; i < s.n; i++) {
    const v = field(s.rest[i * 3]!, s.rest[i * 3 + 1]!, s.rest[i * 3 + 2]!, i);
    f[i] = Math.abs(v) < SNAP ? 0 : v;
  }
  const out = new SurfaceBuilder(s);
  const at = (a: number, b: number) => out.between(a, b, f[a]! / (f[a]! - f[b]!));
  for (let t = 0; t < s.index.length; t += 3) {
    const v = [s.index[t]!, s.index[t + 1]!, s.index[t + 2]!];
    const sign = v.map((i) => Math.sign(f[i]!));
    if (!sign.some((x) => x > 0)) continue; // outside, or lying on the line
    if (!sign.some((x) => x < 0)) {
      out.tri(out.vertex(v[0]!), out.vertex(v[1]!), out.vertex(v[2]!));
      continue;
    }
    // The polygon inside, in winding order: kept vertices, and a cut on every edge from inside to outside.
    const poly: number[] = [];
    for (let k = 0; k < 3; k++) {
      const a = v[k]!, b = v[(k + 1) % 3]!;
      if (f[a]! >= 0) poly.push(out.vertex(a));
      if ((f[a]! > 0 && f[b]! < 0) || (f[a]! < 0 && f[b]! > 0)) poly.push(at(a, b));
    }
    for (let k = 1; k + 1 < poly.length; k++) out.tri(poly[0]!, poly[k]!, poly[k + 1]!);
  }
  return out.build();
}

/** Splits every triangle into four at its edges' midpoints. */
export function subdivide(s: Surface): Surface {
  const out = new SurfaceBuilder(s);
  for (let t = 0; t < s.index.length; t += 3) {
    const a = s.index[t]!, b = s.index[t + 1]!, c = s.index[t + 2]!;
    const A = out.vertex(a), B = out.vertex(b), C = out.vertex(c);
    const ab = out.between(a, b, 0.5), bc = out.between(b, c, 0.5), ca = out.between(c, a, 0.5);
    out.tri(A, ab, ca);
    out.tri(ab, B, bc);
    out.tri(ca, bc, C);
    out.tri(ab, bc, ca);
  }
  return out.build();
}

/** Keys vertices by their place, so the body's UV seams (split vertices) count as one. */
export function weldKeys(s: Surface): Int32Array {
  const ids = new Int32Array(s.n);
  const seen = new Map<string, number>();
  for (let i = 0; i < s.n; i++) {
    const k = `${Math.round(s.pos[i * 3]! * 1e5)},${Math.round(s.pos[i * 3 + 1]! * 1e5)},${Math.round(s.pos[i * 3 + 2]! * 1e5)}`;
    const had = seen.get(k);
    if (had === undefined) seen.set(k, i);
    ids[i] = had ?? i;
  }
  return ids;
}

/** Normals of the surface as it is (bind space), averaged over welded seams. */
export function surfaceNormals(s: Surface): Float32Array {
  const weld = weldKeys(s);
  const acc = new Float64Array(s.n * 3);
  for (let t = 0; t < s.index.length; t += 3) {
    const a = s.index[t]!, b = s.index[t + 1]!, c = s.index[t + 2]!;
    const ux = s.pos[b * 3]! - s.pos[a * 3]!, uy = s.pos[b * 3 + 1]! - s.pos[a * 3 + 1]!, uz = s.pos[b * 3 + 2]! - s.pos[a * 3 + 2]!;
    const vx = s.pos[c * 3]! - s.pos[a * 3]!, vy = s.pos[c * 3 + 1]! - s.pos[a * 3 + 1]!, vz = s.pos[c * 3 + 2]! - s.pos[a * 3 + 2]!;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const v of [a, b, c]) {
      const w = weld[v]!;
      acc[w * 3] = acc[w * 3]! + nx;
      acc[w * 3 + 1] = acc[w * 3 + 1]! + ny;
      acc[w * 3 + 2] = acc[w * 3 + 2]! + nz;
    }
  }
  const out = new Float32Array(s.n * 3);
  for (let i = 0; i < s.n; i++) {
    const w = weld[i]!;
    const l = Math.hypot(acc[w * 3]!, acc[w * 3 + 1]!, acc[w * 3 + 2]!) || 1;
    out[i * 3] = acc[w * 3]! / l;
    out[i * 3 + 1] = acc[w * 3 + 1]! / l;
    out[i * 3 + 2] = acc[w * 3 + 2]! / l;
  }
  return out;
}

/** The surface's open edges joined into loops (hems and waistlines), as vertex lists. */
export function boundaryLoops(s: Surface): number[][] {
  const weld = weldKeys(s);
  const count = new Map<string, number>();
  const key = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);
  for (let t = 0; t < s.index.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = weld[s.index[t + k]!]!, b = weld[s.index[t + ((k + 1) % 3)]!]!;
      count.set(key(a, b), (count.get(key(a, b)) ?? 0) + 1);
    }
  // Directed boundary edges (as the triangles wind them).
  const next = new Map<number, number>();
  for (let t = 0; t < s.index.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = weld[s.index[t + k]!]!, b = weld[s.index[t + ((k + 1) % 3)]!]!;
      if (count.get(key(a, b)) === 1) next.set(a, b);
    }
  const loops: number[][] = [];
  const used = new Set<number>();
  for (const start of next.keys()) {
    if (used.has(start)) continue;
    const loop: number[] = [];
    for (let v: number | undefined = start; v !== undefined && !used.has(v); v = next.get(v)) {
      used.add(v);
      loop.push(v);
    }
    if (loop.length > 2) loops.push(loop);
  }
  return loops;
}
