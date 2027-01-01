import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Matrix3,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SRGBColorSpace,
  ShaderMaterial,
  SkinnedMesh,
  Vector3,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { meshBaker, type StrandThinning } from '../../export/modelExport';

/**
 * Light copies (Roadmap 2, Phase 15.9). A posed figure, baked once as the 3D
 * export bakes it (its pose, cloth, items and hair as drawn), then made light
 * enough to draw a host of: every part's look folded into vertex colours (two
 * materials in all, one dull, one metal), the solid surfaces simplified by
 * clustering their vertices on a grid a couple of centimetres wide, the hair
 * and fur thinned to a few strands, baked facing front and side so copies
 * turned any way still show it. In the figure's own frame: where it stands is
 * the origin, the way it faces +Z, its size kept.
 */
export interface LightCopy {
  /** Skin, cloth, hair, wood and stone, coloured per vertex. */
  matte: BufferGeometry | null;
  /** Gold and iron. */
  metal: BufferGeometry | null;
  triangles: number;
  /** Of them, hair and fur. */
  strands: number;
}

export const CROWD_MATTE = Object.assign(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, side: DoubleSide }), { name: 'crowd-matte' });
export const CROWD_METAL = Object.assign(new MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.85, side: DoubleSide }), { name: 'crowd-metal' });

/** The grid the solid surfaces are clustered on (metres), widened until a copy is within its budget. */
export const COPY_CELL = 0.02;
/** A copy's solid surfaces, at most (triangles); its hair is on top of this. */
export const COPY_BUDGET = 14000;
/** A copy's hair and fur, at most about (triangles, both views): thinned further when a figure has more. */
export const STRAND_BUDGET = 9000;
/** Head hair: one strand in three at least, twice as wide. Body fur: one in eight, three times as wide. */
const HAIR_THIN: StrandThinning = { every: 3, widen: 2 };
const FUR_THIN: StrandThinning = { every: 8, widen: 3 };

const isStrandMesh = (o: Mesh) => o.material instanceof ShaderMaterial && o.material.name === 'strand-hair';
const trianglesOf = (g: BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

/** How a figure's hair and fur are thinned so that, baked from two views, they keep to the budget. */
function strandThinning(figure: Object3D): (o: Mesh) => StrandThinning {
  let wanted = 0;
  figure.traverse((o) => {
    if (o instanceof Mesh && o.visible && isStrandMesh(o)) wanted += (2 * trianglesOf(o.geometry)) / (o instanceof SkinnedMesh ? FUR_THIN : HAIR_THIN).every;
  });
  const more = Math.max(1, wanted / STRAND_BUDGET);
  return (o) => {
    const base = o instanceof SkinnedMesh ? FUR_THIN : HAIR_THIN;
    // Fewer strands, each a little wider (not so wide it reads as a paper strip).
    return { every: Math.round(base.every * more), widen: base.widen * Math.min(1.8, Math.sqrt(more)) };
  };
}

interface Piece {
  P: Float32Array;
  N: Float32Array;
  C: Float32Array;
  index: Uint32Array;
}

/** The light copy of a figure, as it is drawn now. */
export function lightCopy(figure: Object3D): LightCopy {
  figure.updateWorldMatrix(true, true);
  const pos = new Vector3();
  const quat = new Quaternion();
  const size = new Vector3();
  figure.matrixWorld.decompose(pos, quat, size);
  const toLocal = new Matrix4().compose(pos, quat, new Vector3(1, 1, 1)).invert();
  const turnBack = new Matrix3().setFromMatrix4(toLocal);
  // Hair ribbons face these (far off, at chest height): from the front, then from the side.
  const views = [new Vector3(0, 1.4, 60), new Vector3(60, 1.4, 0)].map((v) => v.applyQuaternion(quat).add(pos));
  const bake = meshBaker();
  const thinning = strandThinning(figure);
  const solid: Record<'matte' | 'metal', Piece[]> = { matte: [], metal: [] };
  const hair: Piece[] = [];

  figure.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const thin = thinning(o);
    const first = bake(o, views[0]!, thin);
    if (!first) return;
    const baked = first.strand ? [first, bake(o, views[1]!, thin)!] : [first];
    for (const b of baked) {
      if (!b) continue;
      for (const part of split(b.geometry, b.material)) {
        const piece = toPiece(b.geometry, part, toLocal, turnBack);
        if (!piece) continue;
        if (b.strand) hair.push(piece);
        else solid[isMetal(part.material) ? 'metal' : 'matte'].push(piece);
      }
      b.geometry.dispose();
    }
  });

  let triangles = 0;
  const strands = hair.reduce((n, h) => n + h.index.length / 3, 0);
  const build = (pieces: Piece[], extra: Piece[]): BufferGeometry | null => {
    if (!pieces.length && !extra.length) return null;
    let simple: Piece | null = null;
    if (pieces.length) {
      const all = join(pieces);
      for (let cell = COPY_CELL; ; cell *= 1.3) {
        simple = clusterSimplify(all, cell);
        if (simple.index.length / 3 <= COPY_BUDGET || cell > 0.08) break;
      }
    }
    const out = join([...(simple ? [simple] : []), ...extra]);
    triangles += out.index.length / 3;
    return geometryOf(out);
  };
  return { matte: build(solid.matte, hair), metal: build(solid.metal, []), triangles, strands };
}

/** The copy turned left for right: x negated, its triangles wound the other way. */
export function mirrored(g: BufferGeometry): BufferGeometry {
  const out = g.clone();
  for (const name of ['position', 'normal']) {
    const a = out.getAttribute(name) as BufferAttribute | undefined;
    if (!a) continue;
    for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
  }
  const index = out.getIndex();
  if (index) for (let i = 0; i < index.count; i += 3) {
    const b = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, b);
  }
  out.computeBoundingSphere();
  return out;
}

/** Pixels of a texture held as data (the cloth the export paints), or null for an image. */
function texels(t: Texture | null | undefined): { data: ArrayLike<number>; width: number; height: number } | null {
  const image = t?.image as { data?: ArrayLike<number>; width?: number; height?: number } | undefined;
  return image?.data && image.width && image.height ? { data: image.data, width: image.width, height: image.height } : null;
}

/** Gold and iron: metal all over (a cloth with a gold border is cloth: its metal is in a map, a little of it). */
function isMetal(m: Material): boolean {
  if (!(m instanceof MeshStandardMaterial)) return false;
  const map = texels(m.metalnessMap);
  if (!map) return m.metalness > 0.5;
  let sum = 0;
  for (let i = 2; i < map.data.length; i += 4) sum += map.data[i]!;
  return (sum / (map.data.length / 4) / 255) * m.metalness > 0.5;
}

/** The parts of a baked mesh by material (a multi-material mesh by its groups); see-through parts (the eyes' cornea) left out. */
function split(g: BufferGeometry, material: Material | Material[]): { material: Material; start: number; count: number }[] {
  const indexCount = g.getIndex()?.count ?? g.getAttribute('position').count;
  const parts = Array.isArray(material)
    ? g.groups.map((gr) => ({ material: material[gr.materialIndex ?? 0]!, start: gr.start, count: Math.min(gr.count, indexCount - gr.start) }))
    : [{ material, start: 0, count: indexCount }];
  return parts.filter((p) => p.material && p.material.visible && !(p.material.transparent && p.material.opacity < 0.95));
}

const averages = new WeakMap<Texture, Color>();

/** A texture's average colour (linear), read from a tiny drawing of it; white where nothing can be drawn (tests). */
function averageOf(t: Texture): Color {
  const known = averages.get(t);
  if (known) return known;
  const c = new Color(1, 1, 1);
  const data = texels(t);
  if (data) {
    let r = 0;
    let gr = 0;
    let b = 0;
    for (let i = 0; i < data.data.length; i += 4) {
      r += data.data[i]!;
      gr += data.data[i + 1]!;
      b += data.data[i + 2]!;
    }
    const n = (data.data.length / 4) * 255;
    c.setRGB(r / n, gr / n, b / n, t.colorSpace === SRGBColorSpace ? SRGBColorSpace : undefined);
    averages.set(t, c);
    return c;
  }
  try {
    const image = t.image as CanvasImageSource | undefined;
    if (image && typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 8;
      const cx = canvas.getContext('2d');
      if (cx) {
        cx.drawImage(image, 0, 0, 8, 8);
        const d = cx.getImageData(0, 0, 8, 8).data;
        let r = 0;
        let gr = 0;
        let b = 0;
        for (let i = 0; i < d.length; i += 4) {
          r += d[i]!;
          gr += d[i + 1]!;
          b += d[i + 2]!;
        }
        const n = (d.length / 4) * 255;
        if (t.colorSpace === SRGBColorSpace) c.setRGB(r / n, gr / n, b / n, SRGBColorSpace);
        else c.setRGB(r / n, gr / n, b / n);
      }
    }
  } catch {
    // A texture that cannot be read: its colour is the material's.
  }
  averages.set(t, c);
  return c;
}

/** One part of a baked mesh in the figure's frame, its look as vertex colours; indexed. */
function toPiece(g: BufferGeometry, part: { material: Material; start: number; count: number }, toLocal: Matrix4, turnBack: Matrix3): Piece | null {
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const position = g.getAttribute('position');
  const normal = g.getAttribute('normal');
  const colour = g.getAttribute('color');
  const m = part.material as MeshStandardMaterial;
  const base = (m.color ?? new Color(1, 1, 1)).clone();
  // A painted cloth (its border) is read at each vertex; a picture, by its average.
  const cloth = texels(m.map);
  const uv = cloth ? g.getAttribute('uv') : undefined;
  if (m.map && !(cloth && uv)) base.multiply(averageOf(m.map));
  const texel = new Color();
  const vertexColours = m.vertexColors && colour;
  const source = g.getIndex();
  const tri: number[] = [];
  for (let k = part.start; k < part.start + part.count; k++) tri.push(source ? source.getX(k) : k);
  if (tri.length < 3) return null;
  // Only the vertices this part uses, renumbered.
  const map = new Map<number, number>();
  const used: number[] = [];
  const index = new Uint32Array(tri.length);
  tri.forEach((v, i) => {
    let at = map.get(v);
    if (at === undefined) {
      at = used.length;
      map.set(v, at);
      used.push(v);
    }
    index[i] = at;
  });
  const P = new Float32Array(used.length * 3);
  const N = new Float32Array(used.length * 3);
  const C = new Float32Array(used.length * 3);
  const p = new Vector3();
  used.forEach((v, i) => {
    p.fromBufferAttribute(position, v).applyMatrix4(toLocal).toArray(P, i * 3);
    p.fromBufferAttribute(normal, v).applyMatrix3(turnBack).normalize().toArray(N, i * 3);
    let r = vertexColours ? colour.getX(v) : 1;
    let gr = vertexColours ? colour.getY(v) : 1;
    let b = vertexColours ? colour.getZ(v) : 1;
    if (cloth && uv) {
      const x = Math.min(cloth.width - 1, Math.max(0, Math.floor(uv.getX(v) * cloth.width)));
      const y = Math.min(cloth.height - 1, Math.max(0, Math.floor(uv.getY(v) * cloth.height)));
      const o = (y * cloth.width + x) * 4;
      texel.setRGB(cloth.data[o]! / 255, cloth.data[o + 1]! / 255, cloth.data[o + 2]! / 255, m.map!.colorSpace === SRGBColorSpace ? SRGBColorSpace : undefined);
      r *= texel.r;
      gr *= texel.g;
      b *= texel.b;
    }
    C[i * 3] = base.r * r;
    C[i * 3 + 1] = base.g * gr;
    C[i * 3 + 2] = base.b * b;
  });
  return { P, N, C, index };
}

function join(pieces: Piece[]): Piece {
  const verts = pieces.reduce((n, p) => n + p.P.length / 3, 0);
  const tris = pieces.reduce((n, p) => n + p.index.length, 0);
  const out: Piece = { P: new Float32Array(verts * 3), N: new Float32Array(verts * 3), C: new Float32Array(verts * 3), index: new Uint32Array(tris) };
  let v = 0;
  let t = 0;
  for (const p of pieces) {
    out.P.set(p.P, v * 3);
    out.N.set(p.N, v * 3);
    out.C.set(p.C, v * 3);
    for (let i = 0; i < p.index.length; i++) out.index[t + i] = p.index[i]! + v;
    v += p.P.length / 3;
    t += p.index.length;
  }
  return out;
}

/**
 * Vertex clustering: every vertex snapped to a cell of a grid `cell` wide and
 * to the side its normal faces most (six ways, so the two faces of a thin
 * cloth stay apart), each cluster one vertex at its members' mean position,
 * normal and colour; triangles that collapse, repeat one already kept, or
 * turn over (wound against their corners' normals, so drawn dark from the
 * front) go.
 */
export function clusterSimplify(src: Piece, cell: number): Piece {
  const count = src.P.length / 3;
  const clusterOf = new Int32Array(count);
  const keys = new Map<number, number>();
  // Per cluster: position, normal and colour summed, and how many (at most one cluster a vertex).
  const sums = new Float64Array(count * 10);
  const bump = (at: number, v: number) => (sums[at] = sums[at]! + v);
  const O = 1024;
  for (let i = 0; i < count; i++) {
    const x = src.P[i * 3]!;
    const y = src.P[i * 3 + 1]!;
    const z = src.P[i * 3 + 2]!;
    const nx = src.N[i * 3]!;
    const ny = src.N[i * 3 + 1]!;
    const nz = src.N[i * 3 + 2]!;
    const ax = Math.abs(nx);
    const ay = Math.abs(ny);
    const az = Math.abs(nz);
    const side = ax >= ay && ax >= az ? (nx > 0 ? 0 : 1) : ay >= az ? (ny > 0 ? 2 : 3) : nz > 0 ? 4 : 5;
    const ix = Math.max(0, Math.min(O - 1, Math.floor(x / cell) + O / 2));
    const iy = Math.max(0, Math.min(O - 1, Math.floor(y / cell) + O / 2));
    const iz = Math.max(0, Math.min(O - 1, Math.floor(z / cell) + O / 2));
    const key = ((ix * O + iy) * O + iz) * 6 + side;
    let c = keys.get(key);
    if (c === undefined) {
      c = keys.size;
      keys.set(key, c);
    }
    clusterOf[i] = c;
    const s = c * 10;
    bump(s, x);
    bump(s + 1, y);
    bump(s + 2, z);
    bump(s + 3, nx);
    bump(s + 4, ny);
    bump(s + 5, nz);
    bump(s + 6, src.C[i * 3]!);
    bump(s + 7, src.C[i * 3 + 1]!);
    bump(s + 8, src.C[i * 3 + 2]!);
    bump(s + 9, 1);
  }
  const n = keys.size;
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const C = new Float32Array(n * 3);
  for (let c = 0; c < n; c++) {
    const s = c * 10;
    const k = sums[s + 9]!;
    P[c * 3] = sums[s]! / k;
    P[c * 3 + 1] = sums[s + 1]! / k;
    P[c * 3 + 2] = sums[s + 2]! / k;
    const len = Math.hypot(sums[s + 3]!, sums[s + 4]!, sums[s + 5]!) || 1;
    N[c * 3] = sums[s + 3]! / len;
    N[c * 3 + 1] = sums[s + 4]! / len;
    N[c * 3 + 2] = sums[s + 5]! / len;
    C[c * 3] = sums[s + 6]! / k;
    C[c * 3 + 1] = sums[s + 7]! / k;
    C[c * 3 + 2] = sums[s + 8]! / k;
  }
  const seen = new Set<string>();
  const index: number[] = [];
  for (let t = 0; t < src.index.length; t += 3) {
    const a = clusterOf[src.index[t]!]!;
    const b = clusterOf[src.index[t + 1]!]!;
    const c = clusterOf[src.index[t + 2]!]!;
    if (a === b || b === c || a === c) continue;
    if (turnedOver(P, N, a, b, c)) continue;
    // The same triangle, wound the same way, whichever corner it starts from.
    const key = a < b && a < c ? `${a},${b},${c}` : b < c ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (seen.has(key)) continue;
    seen.add(key);
    index.push(a, b, c);
  }
  return { P, N, C, index: Uint32Array.from(index) };
}

/** Whether a triangle faces away from the normals at its corners. */
function turnedOver(P: Float32Array, N: Float32Array, a: number, b: number, c: number): boolean {
  const ux = P[b * 3]! - P[a * 3]!;
  const uy = P[b * 3 + 1]! - P[a * 3 + 1]!;
  const uz = P[b * 3 + 2]! - P[a * 3 + 2]!;
  const vx = P[c * 3]! - P[a * 3]!;
  const vy = P[c * 3 + 1]! - P[a * 3 + 1]!;
  const vz = P[c * 3 + 2]! - P[a * 3 + 2]!;
  const fx = uy * vz - uz * vy;
  const fy = uz * vx - ux * vz;
  const fz = ux * vy - uy * vx;
  const nx = N[a * 3]! + N[b * 3]! + N[c * 3]!;
  const ny = N[a * 3 + 1]! + N[b * 3 + 1]! + N[c * 3 + 1]!;
  const nz = N[a * 3 + 2]! + N[b * 3 + 2]! + N[c * 3 + 2]!;
  return fx * nx + fy * ny + fz * nz <= 0;
}

function geometryOf(p: Piece): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(p.P, 3));
  g.setAttribute('normal', new BufferAttribute(p.N, 3));
  g.setAttribute('color', new BufferAttribute(p.C, 3));
  g.setIndex(new BufferAttribute(p.index, 1));
  g.computeBoundingSphere();
  return g;
}
