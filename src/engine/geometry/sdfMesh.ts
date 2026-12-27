import { BufferAttribute, BufferGeometry } from 'three';

/**
 * Meshing a shape given as a signed distance (Roadmap 2, Phase 13.5): the
 * distance from a point to the surface, negative inside. Shapes written this
 * way (a vanara's head) combine smoothly: a brow ridge blends into the
 * skull, nostrils and a mouth are carved out.
 *
 * Surface nets: the space is sampled on a grid; each grid cell the surface
 * passes through gets one vertex (the mean of where the surface crosses the
 * cell's edges), and each grid edge the surface crosses gets a quad joining
 * the four cells round it. The vertices are then moved onto the surface and
 * given the shape's own normals, so the mesh is smooth and closed.
 *
 * Only blocks of the grid near the surface are sampled finely (the distance
 * says how far away the surface can be).
 */

export type Sdf = (x: number, y: number, z: number) => number;

type P3 = [number, number, number];

export interface SdfMeshOptions {
  min: P3;
  max: P3;
  /** Grid spacing (m). */
  cell: number;
  /** Grid cells per side of a coarse block (sampled finely only near the surface). */
  block?: number;
  /** Steps moving each vertex onto the surface (the cell's own estimate is within a fraction of a cell). */
  project?: number;
  /** Fill hollows the shape encloses (pockets between its parts), so only its outside is meshed. */
  solid?: boolean;
  /**
   * How much faster than distance the shape's values may change (1 for a true
   * distance): blocks are sampled finely when the surface may be this much
   * nearer than their centre's value says. Too low, and a block the surface
   * passes through is skipped (a flat patch on the mesh).
   */
  reach?: number;
}

const FAR = 1e3;

/** A closed, smooth mesh of the surface where `sdf` is zero, inside the box. */
export function meshSdf(sdf: Sdf, o: SdfMeshOptions): BufferGeometry {
  const { min, cell } = o;
  const B = o.block ?? 4;
  const n = [0, 1, 2].map((k) => Math.ceil((o.max[k]! - min[k]!) / cell / B) * B + 1) as P3;
  const [nx, ny, nz] = n;
  const at = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  const values = new Float32Array(nx * ny * nz).fill(NaN);
  const px = (i: number) => min[0] + i * cell;
  const py = (j: number) => min[1] + j * cell;
  const pz = (k: number) => min[2] + k * cell;

  // Coarse blocks: sample finely only where the surface may pass.
  const reach = Math.sqrt(3) * (B / 2) * cell * (o.reach ?? 1.6) + cell;
  for (let bk = 0; bk < nz - 1; bk += B)
    for (let bj = 0; bj < ny - 1; bj += B)
      for (let bi = 0; bi < nx - 1; bi += B) {
        const d = sdf(px(bi + B / 2), py(bj + B / 2), pz(bk + B / 2));
        const near = Math.abs(d) <= reach;
        for (let k = bk; k <= bk + B; k++)
          for (let j = bj; j <= bj + B; j++)
            for (let i = bi; i <= bi + B; i++) {
              const v = at(i, j, k);
              if (near) {
                if (Number.isNaN(values[v]!) || Math.abs(values[v]!) === FAR) values[v] = sdf(px(i), py(j), pz(k));
              } else if (Number.isNaN(values[v]!)) values[v] = d < 0 ? -FAR : FAR;
            }
      }

  // Hollows: everything outside that the box's edges cannot reach through empty space is filled.
  if (o.solid) {
    const outside = new Uint8Array(values.length);
    const queue = new Int32Array(values.length);
    let head = 0;
    let tail = 0;
    const visit = (v: number) => {
      if (outside[v] || values[v]! < 0) return;
      outside[v] = 1;
      queue[tail++] = v;
    };
    for (let k = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) if (i === 0 || j === 0 || k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1) visit(at(i, j, k));
    while (head < tail) {
      const v = queue[head++]!;
      const i = v % nx;
      const j = Math.floor(v / nx) % ny;
      const k = Math.floor(v / (nx * ny));
      if (i > 0) visit(v - 1);
      if (i < nx - 1) visit(v + 1);
      if (j > 0) visit(v - nx);
      if (j < ny - 1) visit(v + nx);
      if (k > 0) visit(v - nx * ny);
      if (k < nz - 1) visit(v + nx * ny);
    }
    for (let v = 0; v < values.length; v++) if (!outside[v] && values[v]! >= 0) values[v] = -Math.max(values[v]!, 1e-6);
  }

  // One vertex per cell the surface passes through.
  const cellIndex = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cellAt = (i: number, j: number, k: number) => (k * (ny - 1) + j) * (nx - 1) + i;
  const verts: number[] = [];
  const corner = new Float32Array(8);
  const EDGES = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ] as const;
  const off = (c: number): P3 => [c & 1, (c >> 1) & 1, (c >> 2) & 1];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let inside = 0;
        for (let c = 0; c < 8; c++) {
          const [a, b, d] = off(c);
          corner[c] = values[at(i + a, j + b, k + d)]!;
          if (corner[c]! < 0) inside++;
        }
        if (inside === 0 || inside === 8) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let m = 0;
        for (const [a, b] of EDGES) {
          const va = corner[a]!;
          const vb = corner[b]!;
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          const oa = off(a);
          const ob = off(b);
          sx += oa[0] + (ob[0] - oa[0]) * t;
          sy += oa[1] + (ob[1] - oa[1]) * t;
          sz += oa[2] + (ob[2] - oa[2]) * t;
          m++;
        }
        cellIndex[cellAt(i, j, k)] = verts.length / 3;
        verts.push(px(i + sx / m), py(j + sy / m), pz(k + sz / m));
      }

  // A quad for every grid edge the surface crosses, joining the four cells round it.
  const quads: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) quads.push(a, d, c, b);
    else quads.push(a, b, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const v0 = values[at(i, j, k)]! < 0;
        if (i < nx - 1 && v0 !== values[at(i + 1, j, k)]! < 0)
          quad(cellIndex[cellAt(i, j - 1, k - 1)]!, cellIndex[cellAt(i, j, k - 1)]!, cellIndex[cellAt(i, j, k)]!, cellIndex[cellAt(i, j - 1, k)]!, !v0);
        if (j < ny - 1 && v0 !== values[at(i, j + 1, k)]! < 0)
          quad(cellIndex[cellAt(i - 1, j, k - 1)]!, cellIndex[cellAt(i - 1, j, k)]!, cellIndex[cellAt(i, j, k)]!, cellIndex[cellAt(i, j, k - 1)]!, !v0);
        if (k < nz - 1 && v0 !== values[at(i, j, k + 1)]! < 0)
          quad(cellIndex[cellAt(i - 1, j - 1, k)]!, cellIndex[cellAt(i, j - 1, k)]!, cellIndex[cellAt(i, j, k)]!, cellIndex[cellAt(i - 1, j, k)]!, !v0);
      }

  // Onto the surface (`project` steps along the shape's gradient), with the shape's normals.
  const h = cell * 0.25;
  // The gradient from four samples at a tetrahedron's corners.
  const grad = (x: number, y: number, z: number): P3 => {
    const a = sdf(x + h, y - h, z - h);
    const b = sdf(x - h, y - h, z + h);
    const c = sdf(x - h, y + h, z - h);
    const d = sdf(x + h, y + h, z + h);
    return [a - b - c + d, -a - b + c + d, -a + b - c + d];
  };
  const count = verts.length / 3;
  const position = new Float32Array(verts);
  const normal = new Float32Array(count * 3);
  for (let v = 0; v < count; v++) {
    let x = position[v * 3]!;
    let y = position[v * 3 + 1]!;
    let z = position[v * 3 + 2]!;
    let g = grad(x, y, z);
    for (let step = 0; step < (o.project ?? 0); step++) {
      const d = sdf(x, y, z);
      const l = Math.hypot(...g) / (4 * h);
      if (l < 1e-6) break;
      const s = Math.max(-cell, Math.min(cell, d / l)) / (l * 4 * h);
      x -= g[0] * s;
      y -= g[1] * s;
      z -= g[2] * s;
      g = grad(x, y, z);
    }
    position.set([x, y, z], v * 3);
    const l = Math.hypot(...g) || 1;
    normal.set([g[0] / l, g[1] / l, g[2] / l], v * 3);
  }

  // Each quad as two triangles, split along the shorter diagonal.
  const index = new Uint32Array((quads.length / 4) * 6);
  const dist2 = (a: number, b: number) => (position[a * 3]! - position[b * 3]!) ** 2 + (position[a * 3 + 1]! - position[b * 3 + 1]!) ** 2 + (position[a * 3 + 2]! - position[b * 3 + 2]!) ** 2;
  for (let q = 0, t = 0; q < quads.length; q += 4, t += 6) {
    const [a, b, c, d] = [quads[q]!, quads[q + 1]!, quads[q + 2]!, quads[q + 3]!];
    if (dist2(a, c) <= dist2(b, d)) index.set([a, b, c, a, c, d], t);
    else index.set([a, b, d, b, c, d], t);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

// ---------------------------------------------------------------------------
// Building blocks for shapes (distances in metres).

/** Smooth union: the two shapes blended over about `k`. */
export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
/** Smooth intersection (or subtraction, with the second negated). */
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

/** An ellipsoid with radii `r` round `c` (a close approximation of the distance). */
export function ellipsoid(x: number, y: number, z: number, c: P3, r: P3): number {
  const px = (x - c[0]) / r[0];
  const py = (y - c[1]) / r[1];
  const pz = (z - c[2]) / r[2];
  const k0 = Math.hypot(px, py, pz);
  const k1 = Math.hypot(px / r[0], py / r[1], pz / r[2]);
  return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
}

/** A capsule from `a` to `b`, its radius going from `ra` to `rb`. */
export function capsule(x: number, y: number, z: number, a: P3, b: P3, ra: number, rb = ra): number {
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const px = x - a[0];
  const py = y - a[1];
  const pz = z - a[2];
  const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1e-12)));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
}
