import { BufferAttribute, BufferGeometry, Matrix4, SkinnedMesh, Vector3, type Material, type Skeleton } from 'three';
import type { MeshData } from './creatureBuild';

/**
 * Fitting things to a creature's body (Roadmap 2, Phase 14): its trappings
 * (a bridle, a saddle cloth, a caparison, a harness) are cut to the body's
 * own surface at rest and carried by the bones that carry the skin under
 * them, so they bend with every pose as the skin does.
 *
 * The surface is the creature's rest skin (creature space: metres, +Y up, +Z
 * the way it faces, +X its left). A grid of its triangles answers two
 * questions fast: where a ray first meets the skin, and the nearest point of
 * the skin to a point. A point found there carries the skin's normal and its
 * bone weights (the triangle's three vertices', blended, the four largest
 * kept).
 */

export type P3 = [number, number, number];

/** Four bones (indices in the species' bone list) and their shares. */
export interface Weights {
  i: [number, number, number, number];
  w: [number, number, number, number];
}

/** A point on the skin: where, the way out, and what carries it. */
export interface SkinPoint {
  p: P3;
  n: P3;
  w: Weights;
}

const CELL = 0.04;

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: P3, b: P3): P3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: P3, s: number): P3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: P3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: P3): P3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const v3 = { sub, add, scale, dot, cross, len, unit, lerp: (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] };

/** Blends weight sets by shares (the four largest kept, summing to 1). */
export function blendWeights(parts: ReadonlyArray<readonly [Weights, number]>): Weights {
  const acc = new Map<number, number>();
  for (const [w, share] of parts) for (let k = 0; k < 4; k++) if (w.w[k]! > 0) acc.set(w.i[k]!, (acc.get(w.i[k]!) ?? 0) + w.w[k]! * share);
  const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const total = top.reduce((s, [, x]) => s + x, 0) || 1;
  const out: Weights = { i: [0, 0, 0, 0], w: [0, 0, 0, 0] };
  top.forEach(([bone, x], k) => {
    out.i[k] = bone;
    out.w[k] = x / total;
  });
  return out;
}

/** The creature's rest skin, for fitting. Built once per species (see `surfaceOf`). */
export class BodySurface {
  readonly pos: Float32Array;
  readonly nrm: Float32Array;
  readonly index: Uint32Array;
  readonly skinIndex: Uint16Array;
  readonly skinWeight: Float32Array;
  private readonly cells = new Map<number, number[]>();
  private readonly stamp: Uint32Array;
  private tick = 0;

  constructor(body: MeshData) {
    this.pos = body.position;
    this.nrm = body.normal;
    this.index = body.index;
    this.skinIndex = body.skinIndex;
    this.skinWeight = body.skinWeight;
    const tris = this.index.length / 3;
    this.stamp = new Uint32Array(tris);
    for (let t = 0; t < tris; t++) {
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      for (let k = 0; k < 3; k++) {
        const v = this.index[t * 3 + k]! * 3;
        x0 = Math.min(x0, this.pos[v]!);
        x1 = Math.max(x1, this.pos[v]!);
        y0 = Math.min(y0, this.pos[v + 1]!);
        y1 = Math.max(y1, this.pos[v + 1]!);
        z0 = Math.min(z0, this.pos[v + 2]!);
        z1 = Math.max(z1, this.pos[v + 2]!);
      }
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
        for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++)
          for (let k = Math.floor(z0 / CELL); k <= Math.floor(z1 / CELL); k++) {
            const key = BodySurface.key(i, j, k);
            const list = this.cells.get(key);
            if (list) list.push(t);
            else this.cells.set(key, [t]);
          }
    }
  }

  private static key(i: number, j: number, k: number): number {
    return ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
  }

  private vert(v: number): P3 {
    return [this.pos[v * 3]!, this.pos[v * 3 + 1]!, this.pos[v * 3 + 2]!];
  }

  /** The skin point at barycentric (u, v) of a triangle. */
  private pointOf(t: number, u: number, v: number): SkinPoint {
    const a = this.index[t * 3]!, b = this.index[t * 3 + 1]!, c = this.index[t * 3 + 2]!;
    const w = 1 - u - v;
    const at = (arr: Float32Array, k: number) => arr[a * 3 + k]! * w + arr[b * 3 + k]! * u + arr[c * 3 + k]! * v;
    const p: P3 = [at(this.pos, 0), at(this.pos, 1), at(this.pos, 2)];
    const n = unit([at(this.nrm, 0), at(this.nrm, 1), at(this.nrm, 2)]);
    const ws = (vi: number): Weights => ({
      i: [this.skinIndex[vi * 4]!, this.skinIndex[vi * 4 + 1]!, this.skinIndex[vi * 4 + 2]!, this.skinIndex[vi * 4 + 3]!],
      w: [this.skinWeight[vi * 4]!, this.skinWeight[vi * 4 + 1]!, this.skinWeight[vi * 4 + 2]!, this.skinWeight[vi * 4 + 3]!],
    });
    return { p, n, w: blendWeights([[ws(a), w], [ws(b), u], [ws(c), v]]) };
  }

  /** Ray–triangle (both faces): the distance along the ray and the barycentrics, or null. */
  private hitTri(t: number, o: P3, d: P3): [number, number, number] | null {
    const a = this.vert(this.index[t * 3]!), b = this.vert(this.index[t * 3 + 1]!), c = this.vert(this.index[t * 3 + 2]!);
    const e1 = sub(b, a), e2 = sub(c, a);
    const p = cross(d, e2);
    const det = dot(e1, p);
    if (Math.abs(det) < 1e-12) return null;
    const inv = 1 / det;
    const s = sub(o, a);
    const u = dot(s, p) * inv;
    if (u < 0 || u > 1) return null;
    const q = cross(s, e1);
    const v = dot(d, q) * inv;
    if (v < 0 || u + v > 1) return null;
    const dist = dot(e2, q) * inv;
    return dist > 1e-6 ? [dist, u, v] : null;
  }

  /** Where a ray from `o` along `d` first meets the skin (within `far` metres), or null. */
  raycast(o: P3, dir: P3, far = 4): SkinPoint | null {
    const d = unit(dir);
    this.tick++;
    let i = Math.floor(o[0] / CELL), j = Math.floor(o[1] / CELL), k = Math.floor(o[2] / CELL);
    const step = [Math.sign(d[0]), Math.sign(d[1]), Math.sign(d[2])];
    const next = (c: number, s: number, od: number, dd: number) => (dd === 0 ? Infinity : ((c + (s > 0 ? 1 : 0)) * CELL - od) / dd);
    const tMax = [next(i, step[0]!, o[0], d[0]), next(j, step[1]!, o[1], d[1]), next(k, step[2]!, o[2], d[2])];
    const tDelta = [d[0] ? CELL / Math.abs(d[0]) : Infinity, d[1] ? CELL / Math.abs(d[1]) : Infinity, d[2] ? CELL / Math.abs(d[2]) : Infinity];
    let best: [number, number, number, number] | null = null;
    let t = 0;
    while (t <= far) {
      for (const tri of this.cells.get(BodySurface.key(i, j, k)) ?? []) {
        if (this.stamp[tri] === this.tick) continue;
        this.stamp[tri] = this.tick;
        const h = this.hitTri(tri, o, d);
        if (h && h[0] <= far && (!best || h[0] < best[0])) best = [h[0], tri, h[1], h[2]];
      }
      const axis = tMax[0]! < tMax[1]! ? (tMax[0]! < tMax[2]! ? 0 : 2) : tMax[1]! < tMax[2]! ? 1 : 2;
      t = tMax[axis]!;
      // A hit nearer than the next cell's boundary can't be bettered.
      if (best && best[0] <= t) break;
      tMax[axis] = tMax[axis]! + tDelta[axis]!;
      if (axis === 0) i += step[0]!;
      else if (axis === 1) j += step[1]!;
      else k += step[2]!;
    }
    return best ? this.pointOf(best[1], best[2], best[3]) : null;
  }

  /** The nearest point of the skin to `q` (within `reach` metres), or null. */
  closest(q: P3, reach = 0.2): SkinPoint | null {
    const ci = Math.floor(q[0] / CELL), cj = Math.floor(q[1] / CELL), ck = Math.floor(q[2] / CELL);
    let best: [number, number, number, number] | null = null;
    this.tick++;
    const rings = Math.ceil(reach / CELL);
    for (let r = 0; r <= rings; r++) {
      // Once a ring lies wholly beyond the best found, nothing nearer remains.
      if (best && (r - 1) * CELL > Math.sqrt(best[0])) break;
      for (let i = ci - r; i <= ci + r; i++)
        for (let j = cj - r; j <= cj + r; j++)
          for (let k = ck - r; k <= ck + r; k++) {
            if (Math.max(Math.abs(i - ci), Math.abs(j - cj), Math.abs(k - ck)) !== r) continue;
            for (const tri of this.cells.get(BodySurface.key(i, j, k)) ?? []) {
              if (this.stamp[tri] === this.tick) continue;
              this.stamp[tri] = this.tick;
              const [d2, u, v] = this.closestOnTri(tri, q);
              if (!best || d2 < best[0]) best = [d2, tri, u, v];
            }
          }
    }
    return best && best[0] <= reach * reach ? this.pointOf(best[1], best[2], best[3]) : null;
  }

  /** Squared distance from q to a triangle, and the barycentrics of the nearest point (Ericson's method). */
  private closestOnTri(t: number, q: P3): [number, number, number] {
    const a = this.vert(this.index[t * 3]!), b = this.vert(this.index[t * 3 + 1]!), c = this.vert(this.index[t * 3 + 2]!);
    const ab = sub(b, a), ac = sub(c, a), ap = sub(q, a);
    const d1 = dot(ab, ap), d2 = dot(ac, ap);
    const at = (u: number, v: number): [number, number, number] => {
      const p = add(a, add(scale(ab, u), scale(ac, v)));
      const e = sub(q, p);
      return [dot(e, e), u, v];
    };
    if (d1 <= 0 && d2 <= 0) return at(0, 0);
    const bp = sub(q, b);
    const d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) return at(1, 0);
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3), 0);
    const cp = sub(q, c);
    const d5 = dot(ab, cp), d6 = dot(ac, cp);
    if (d6 >= 0 && d5 <= d6) return at(0, 1);
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6));
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
      return at(1 - w, w);
    }
    const den = 1 / (va + vb + vc);
    return at(vb * den, vc * den);
  }
}

const surfaces = new WeakMap<MeshData, BodySurface>();
/** The fitting surface of a species' skin (kept with its arrays). */
export function surfaceOf(body: MeshData): BodySurface {
  let s = surfaces.get(body);
  if (!s) surfaces.set(body, (s = new BodySurface(body)));
  return s;
}

// ---- paths on the skin ---------------------------------------------------------

/** Points along a path, `step` metres apart (by arc length), interpolated. */
export function resamplePath(pts: readonly SkinPoint[], step: number, closed = false): SkinPoint[] {
  if (pts.length < 2) return pts.slice();
  const ring = closed ? [...pts, pts[0]!] : pts;
  const arcs = [0];
  for (let k = 1; k < ring.length; k++) arcs.push(arcs[k - 1]! + len(sub(ring[k]!.p, ring[k - 1]!.p)));
  const total = arcs[arcs.length - 1]!;
  const n = Math.max(2, Math.round(total / step) + (closed ? 0 : 1));
  const out: SkinPoint[] = [];
  let seg = 1;
  for (let k = 0; k < n; k++) {
    const s = closed ? (k / n) * total : (k / (n - 1)) * total;
    while (seg < ring.length - 1 && arcs[seg]! < s) seg++;
    const a = ring[seg - 1]!, b = ring[seg]!;
    const t = (s - arcs[seg - 1]!) / Math.max(arcs[seg]! - arcs[seg - 1]!, 1e-9);
    out.push({ p: v3.lerp(a.p, b.p, t), n: unit(v3.lerp(a.n, b.n, t)), w: blendWeights([[a.w, 1 - t], [b.w, t]]) });
  }
  return out;
}

/** The middle of the skin's section through `at` across `axis`: rays out from `at` in that plane, their hits averaged (twice). */
export function sectionCentre(surf: BodySurface, at: P3, axis: P3, reach = 1.5): P3 {
  const a = unit(axis);
  const e1 = unit(cross(Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], a));
  const e2 = cross(a, e1);
  let c = at;
  for (let pass = 0; pass < 2; pass++) {
    const hits: P3[] = [];
    for (let k = 0; k < 24; k++) {
      const th = (k / 24) * Math.PI * 2;
      const h = surf.raycast(c, add(scale(e1, Math.cos(th)), scale(e2, Math.sin(th))), reach);
      if (h) hits.push(h.p);
    }
    if (hits.length < 12) break;
    c = scale(hits.reduce((s, p) => add(s, p), [0, 0, 0] as P3), 1 / hits.length);
  }
  return c;
}

/**
 * The skin round a section: rays out from `centre` (inside the body) in the
 * plane across `axis`, from angle `from` to `to` (degrees; 0 straight up, 90
 * the creature's left, -90 its right, 180 underneath), `step` metres apart.
 */
export function loopPath(surf: BodySurface, centre: P3, axis: P3, from = -180, to = 180, step = 0.012): SkinPoint[] {
  const a = unit(axis);
  // 0° up (the part of +Y across the axis; forward for an axis near the vertical); 90° the creature's left
  // (+X for a forward axis; for a downward axis, 0° is forward and 90° the left).
  const up = Math.abs(a[1]) > 0.9 ? unit(sub([0, 0, 1], scale(a, a[2]))) : unit(sub([0, 1, 0], scale(a, a[1])));
  const left = cross(up, a);
  const hits: SkinPoint[] = [];
  const n = Math.max(8, Math.ceil(Math.abs(to - from) * 1.5));
  for (let k = 0; k <= n; k++) {
    const th = ((from + ((to - from) * k) / n) * Math.PI) / 180;
    const h = surf.raycast(centre, add(scale(up, Math.cos(th)), scale(left, Math.sin(th))), 2.5);
    if (h) hits.push(h);
  }
  // A ray that runs on inside a joined part (from the head down the neck) comes out far beyond the
  // section's own skin: hits more than twice the section's typical reach are left out.
  const reach = hits.map((h) => len(sub(h.p, centre))).sort((a, b) => a - b);
  const typical = reach[Math.floor(reach.length / 2)] ?? 0;
  const pts = hits.filter((h) => len(sub(h.p, centre)) <= typical * 2);
  const closed = Math.abs(to - from) >= 360;
  return resamplePath(closed ? pts.slice(0, -1) : pts, step, closed);
}

/** The skin under a straight line from `a` to `b` (each point taken to its nearest skin), `step` metres apart. */
export function skinLine(surf: BodySurface, a: P3, b: P3, step = 0.012): SkinPoint[] {
  const n = Math.max(2, Math.ceil(len(sub(b, a)) / (step * 0.5)));
  const pts: SkinPoint[] = [];
  for (let k = 0; k <= n; k++) {
    const h = surf.closest(v3.lerp(a, b, k / n), 0.4);
    if (h) pts.push(h);
  }
  return resamplePath(pts, step);
}

// ---- building pieces -------------------------------------------------------------

/** Vertices skinned to the creature's bones, gathered for one material. */
export class Piece {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly skinIndex: number[] = [];
  readonly skinWeight: number[] = [];
  readonly index: number[] = [];

  vertex(p: P3, n: P3, w: Weights): number {
    this.position.push(p[0], p[1], p[2]);
    this.normal.push(n[0], n[1], n[2]);
    this.skinIndex.push(...w.i);
    this.skinWeight.push(...w.w);
    return this.position.length / 3 - 1;
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.index.push(a, b, c, a, c, d);
  }

  /** A rest-space mesh (its own normals) carried by one set of weights. */
  rigid(g: BufferGeometry, place: Matrix4, w: Weights): void {
    const pos = g.getAttribute('position');
    const nrm = g.getAttribute('normal');
    const base = this.position.length / 3;
    const p = new Vector3();
    const nm = new Vector3();
    const normalMatrix = new Matrix4().copy(place).invert().transpose();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(place);
      nm.fromBufferAttribute(nrm, i).transformDirection(normalMatrix);
      this.vertex([p.x, p.y, p.z], [nm.x, nm.y, nm.z], w);
    }
    const idx = g.getIndex();
    if (idx) for (let i = 0; i < idx.count; i++) this.index.push(base + idx.getX(i));
    else for (let i = 0; i < pos.count; i++) this.index.push(base + i);
  }

  get empty(): boolean {
    return this.index.length === 0;
  }

  /** The piece as a mesh on the creature's skeleton. */
  mesh(material: Material, skeleton: Skeleton, name: string): SkinnedMesh {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(this.skinIndex), 4));
    g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(this.skinWeight), 4));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    const m = new SkinnedMesh(g, material);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.bind(skeleton, new Matrix4());
    return m;
  }
}

/** The way across a path at point k: along the skin, square to the path. */
function across(pts: readonly SkinPoint[], k: number, closed: boolean): P3 {
  const n = pts.length;
  const prev = pts[closed ? (k - 1 + n) % n : Math.max(0, k - 1)]!;
  const next = pts[closed ? (k + 1) % n : Math.min(n - 1, k + 1)]!;
  const t = unit(sub(next.p, prev.p));
  return unit(cross(pts[k]!.n, t));
}

/**
 * A strap along a path on the skin: `width` across, lying `lift` off the skin,
 * `thick` thick (its face and both edges). Each edge is taken back to the skin,
 * so the strap hugs it across its width too.
 */
export function strap(piece: Piece, surf: BodySurface, path: readonly SkinPoint[], width: number, lift = 0.004, thick = 0.004, closed = false): void {
  if (path.length < 2) return;
  const rows: number[][] = [];
  path.forEach((pt, k) => {
    const s = across(path, k, closed);
    const edge = (side: number) => {
      const q = add(pt.p, scale(s, (side * width) / 2));
      const h = surf.closest(q, width) ?? { p: q, n: pt.n, w: pt.w };
      return { p: h.p, n: h.n };
    };
    const L = edge(1), R = edge(-1);
    const out = (e: { p: P3; n: P3 }, d: number) => add(e.p, scale(e.n, d));
    rows.push([
      piece.vertex(out(L, lift), scale(s, 1), pt.w),
      piece.vertex(out(L, lift + thick), pt.n, pt.w),
      piece.vertex(out(R, lift + thick), pt.n, pt.w),
      piece.vertex(out(R, lift), scale(s, -1), pt.w),
    ]);
  });
  const n = rows.length;
  for (let k = 0; k < (closed ? n : n - 1); k++) {
    const a = rows[k]!, b = rows[(k + 1) % n]!;
    piece.quad(a[0]!, b[0]!, b[1]!, a[1]!);
    piece.quad(a[1]!, b[1]!, b[2]!, a[2]!);
    piece.quad(a[2]!, b[2]!, b[3]!, a[3]!);
  }
}

/** A round cord along points (a rein, a trace, a hem's cord): `radius`, `sides` round; each ring carried as its point is. */
export function cord(piece: Piece, pts: readonly SkinPoint[], radius: number, sides = 6, closed = false): void {
  if (pts.length < 2) return;
  const rings: number[][] = [];
  let ref: P3 = [0, 1, 0];
  pts.forEach((pt, k) => {
    const n = pts.length;
    const prev = pts[closed ? (k - 1 + n) % n : Math.max(0, k - 1)]!;
    const next = pts[closed ? (k + 1) % n : Math.min(n - 1, k + 1)]!;
    const t = unit(sub(next.p, prev.p));
    if (Math.abs(dot(ref, t)) > 0.95) ref = Math.abs(t[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1];
    const u = unit(cross(t, ref));
    const v = cross(t, u);
    ref = v;
    const ring: number[] = [];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const d = add(scale(u, Math.cos(a)), scale(v, Math.sin(a)));
      ring.push(piece.vertex(add(pt.p, scale(d, radius)), d, pt.w));
    }
    rings.push(ring);
  });
  const n = rings.length;
  for (let k = 0; k < (closed ? n : n - 1); k++) {
    const a = rings[k]!, b = rings[(k + 1) % n]!;
    for (let s = 0; s < sides; s++) piece.quad(a[s]!, a[(s + 1) % sides]!, b[(s + 1) % sides]!, b[s]!);
  }
}

/** Points lifted off the skin by `d` along their normals. */
export const lifted = (pts: readonly SkinPoint[], d: number): SkinPoint[] => pts.map((p) => ({ ...p, p: add(p.p, scale(p.n, d)) }));

/** A hanging line from `a` to `b` sagging `sag` metres at its middle, `step` apart, its weights blended from end to end. */
export function sagLine(a: SkinPoint, b: SkinPoint, sag: number, step = 0.015): SkinPoint[] {
  const n = Math.max(2, Math.ceil(len(sub(b.p, a.p)) / step));
  return Array.from({ length: n + 1 }, (_, k) => {
    const t = k / n;
    const p = v3.lerp(a.p, b.p, t);
    p[1] -= sag * 4 * t * (1 - t);
    return { p, n: [0, 1, 0] as P3, w: blendWeights([[a.w, 1 - t], [b.w, t]]) };
  });
}

/**
 * A cloth laid over the back and hanging down both sides (a saddle cloth, a
 * caparison): across the back from `front` to `rear` (points on the spine's
 * top), each section followed down the skin from the top for `drop` metres
 * each side; where the skin turns under (the barrel's widest), the cloth
 * hangs straight down from there. Returns its grid (rows front to rear,
 * columns from its right hem over the back to its left), lifted `lift` off
 * the skin, `step` metres apart.
 */
export function backCloth(
  surf: BodySurface,
  front: P3,
  rear: P3,
  drop: number,
  opts: { lift?: number; step?: number; depth?: number; dropRear?: number; hem?: (top: P3) => number } = {},
): SkinPoint[][] {
  const lift = opts.lift ?? 0.008;
  const step = opts.step ?? 0.025;
  const axis = unit(sub(rear, front));
  const rows = Math.max(2, Math.round(len(sub(rear, front)) / step) + 1);
  const grid: SkinPoint[][] = [];
  for (let r = 0; r < rows; r++) {
    const u = r / (rows - 1);
    const top = v3.lerp(front, rear, u);
    const centre = sectionCentre(surf, add(top, [0, -(opts.depth ?? 0.3), 0]), axis);
    const hang = drop + ((opts.dropRear ?? drop) - drop) * u;
    // With `hem`, the cloth reaches down to that height, whatever the arc; else it runs `hang` along.
    const hemY = opts.hem?.(top);
    const side = (sign: number): SkinPoint[] => {
      const along = loopPath(surf, centre, axis, 0, sign * 179, step * 0.5);
      const out: SkinPoint[] = [];
      let arc = 0;
      for (let k = 0; k < along.length; k++) {
        const pt = along[k]!;
        if (k > 0) arc += len(sub(pt.p, along[k - 1]!.p));
        if (hemY === undefined ? arc > hang : pt.p[1] < hemY) break;
        // Past the widest, the skin turns under: from here the cloth hangs.
        if (pt.n[1] < -0.05) {
          const last = out[out.length - 1] ?? pt;
          const outward: P3 = unit([last.n[0], 0, last.n[2]]);
          const fall = hemY === undefined ? hang - arc : last.p[1] - hemY;
          for (let s = step * 0.5; s <= fall + 1e-6; s += step * 0.5) {
            // Hanging, it lies over what bulges out under it (a haunch, a shoulder), never through it.
            let p: P3 = [last.p[0], last.p[1] - s, last.p[2]];
            const h = surf.closest(p, 0.3);
            if (h && dot(sub(p, h.p), h.n) < lift) p = add(h.p, scale(h.n, lift));
            out.push({ p, n: outward, w: last.w });
          }
          break;
        }
        out.push(pt);
      }
      return resamplePath(out, step);
    };
    const right = side(-1).reverse();
    const left = side(1);
    grid.push(lifted([...right.slice(0, -1), ...left], lift));
  }
  // Rows may differ in length: each is resampled to the longest's count, so the grid is regular.
  const cols = Math.max(...grid.map((g) => g.length));
  return grid.map((row) => resampleCount(row, cols));
}

/** A path resampled to exactly `n` points by arc length. */
export function resampleCount(pts: readonly SkinPoint[], n: number): SkinPoint[] {
  if (pts.length === n) return pts.slice();
  const arcs = [0];
  for (let k = 1; k < pts.length; k++) arcs.push(arcs[k - 1]! + len(sub(pts[k]!.p, pts[k - 1]!.p)));
  const total = arcs[arcs.length - 1]!;
  const out: SkinPoint[] = [];
  let seg = 1;
  for (let k = 0; k < n; k++) {
    const s = (k / (n - 1)) * total;
    while (seg < pts.length - 1 && arcs[seg]! < s) seg++;
    const a = pts[seg - 1]!, b = pts[seg]!;
    const t = (s - arcs[seg - 1]!) / Math.max(arcs[seg]! - arcs[seg - 1]!, 1e-9);
    out.push({ p: v3.lerp(a.p, b.p, t), n: unit(v3.lerp(a.n, b.n, t)), w: blendWeights([[a.w, 1 - t], [b.w, t]]) });
  }
  return out;
}

/**
 * A grid of skin points as cloth: each quad goes to `border` within `edge`
 * cells of the grid's sides (its hems, front and rear), else to `body`. Both
 * faces are drawn by the materials (double-sided).
 */
export function gridCloth(body: Piece, border: Piece | null, grid: readonly SkinPoint[][], edge = 2): void {
  const R = grid.length, C = grid[0]!.length;
  const ids = new Map<Piece, number[][]>();
  const idOf = (piece: Piece, r: number, c: number) => {
    let m = ids.get(piece);
    if (!m) ids.set(piece, (m = grid.map(() => [])));
    if (m[r]![c] === undefined) m[r]![c] = piece.vertex(grid[r]![c]!.p, grid[r]![c]!.n, grid[r]![c]!.w);
    return m[r]![c]!;
  };
  for (let r = 0; r < R - 1; r++)
    for (let c = 0; c < C - 1; c++) {
      const near = Math.min(r, R - 2 - r, c, C - 2 - c);
      const piece = border && near < edge ? border : body;
      piece.quad(idOf(piece, r, c), idOf(piece, r, c + 1), idOf(piece, r + 1, c + 1), idOf(piece, r + 1, c));
    }
}
