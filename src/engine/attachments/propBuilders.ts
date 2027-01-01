import { BoxGeometry, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Matrix4, Mesh, MeshStandardMaterial, Shape, ShapeGeometry, SphereGeometry, type Group as GroupT, type Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PADMAPITHA, PLINTH } from '../../data/assets/props';
import { ASSET_MATERIALS as M, mat } from './assetKit';

/**
 * Built props (Roadmap 2, Phase 15.7): the things figures stand, sit or lie
 * on, and the court's and the field's furniture. Scenery frame: origin on the
 * ground under the middle, +Y up, the front towards +Z. Measures shared with
 * the catalogue are in data/assets/props.ts; sources in
 * docs/references/props.md.
 *
 * Each prop is gathered into one mesh per material (`Batch`), keeping vertex
 * colours where a material uses them, so a prop of hundreds of parts draws in
 * a handful of calls.
 */

type P2 = [number, number];

/** Granite, as temple plinths are cut from. */
export const GRANITE = Object.assign(mat('#8b847b', 0.82), { name: 'granite' });
/** Lotus petals: shaded from a pale heart to a deep pink tip in their vertex colours. */
/** The lotus's seed pod, pale yellow-green, and its seeds. */
const POD = Object.assign(mat('#d9c66a', 0.6), { name: 'seed pod' });
const SEED = Object.assign(mat('#6f7a3a', 0.5), { name: 'lotus seeds' });
const PETAL = Object.assign(new MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, side: DoubleSide, vertexColors: true }), { name: 'lotus petals' });

/** Geometries gathered per material and merged at the end. */
export class Batch {
  private parts = new Map<Material, BufferGeometry[]>();

  add(geometry: BufferGeometry, material: Material, matrix?: Matrix4): this {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    g.deleteAttribute('uv');
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (matrix) g.applyMatrix4(matrix);
    const list = this.parts.get(material) ?? [];
    list.push(g);
    this.parts.set(material, list);
    return this;
  }

  /** One mesh per material; `keep` marks meshes whose vertex colours must survive the item merge. */
  build(): GroupT {
    const out = new Group();
    for (const [material, list] of this.parts) {
      const merged = mergeGeometries(list);
      for (const g of list) g.dispose();
      if (!merged) continue;
      const mesh = new Mesh(merged, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if ((material as MeshStandardMaterial).vertexColors) mesh.userData.akritiKeepAttributes = true;
      out.add(mesh);
    }
    return out;
  }
}

/** A point of a rounded rectangle's outline, `t` round it from 0 to 1 (x, z), half sizes `hw`, `hd`, corner radius `r`. */
function roundedRect(hw: number, hd: number, r: number, corner = 6): P2[] {
  const pts: P2[] = [];
  const centres: P2[] = [
    [hw - r, hd - r],
    [-(hw - r), hd - r],
    [-(hw - r), -(hd - r)],
    [hw - r, -(hd - r)],
  ];
  centres.forEach(([cx, cz], c) => {
    for (let k = 0; k <= corner; k++) {
      const a = ((c + k / corner) * Math.PI) / 2;
      pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
    }
  });
  return pts;
}

/**
 * Mouldings swept round a rounded rectangle (a plinth's outline): each band is
 * a run of (offset out from the outline, height) points, smooth within itself
 * and sharp where it meets the next. Faces turned out.
 */
export function sweepRect(hw: number, hd: number, r: number, bands: P2[][]): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const band of bands) {
    const rings = band.map(([out, y]) => roundedRect(hw + out, hd + out, Math.max(0.004, r + out)).map(([x, z]) => [x, y, z] as const));
    const n = rings[0]!.length;
    const pos: number[] = [];
    rings.forEach((ring) => ring.forEach((p) => pos.push(...p)));
    const index: number[] = [];
    for (let i = 0; i + 1 < rings.length; i++) {
      for (let k = 0; k < n; k++) {
        const k1 = (k + 1) % n;
        const a = i * n + k;
        const b = i * n + k1;
        const c = (i + 1) * n + k1;
        const d = (i + 1) * n + k;
        index.push(a, c, b, a, d, c);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(index);
    g.computeVertexNormals();
    parts.push(g);
  }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()))!;
}

/** A flat rounded-rectangle top facing up at `y`. */
function capRect(hw: number, hd: number, r: number, y: number): BufferGeometry {
  const pts = roundedRect(hw, hd, r);
  const s = new Shape();
  // The shape's +Y becomes −Z when laid flat: trace it so the face turns up.
  pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  s.closePath();
  const g = new ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}

/** A surface of revolution from (radius, height) points, smooth, faces out (up where it steps in). */
function lathe(profile: P2[], segments = 64): BufferGeometry {
  const pos: number[] = [];
  for (const [r, y] of profile) for (let k = 0; k <= segments; k++) {
    const a = (k / segments) * Math.PI * 2;
    pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
  }
  const index: number[] = [];
  const n = segments + 1;
  for (let i = 0; i + 1 < profile.length; i++) for (let k = 0; k < segments; k++) {
    const a = i * n + k;
    const b = a + 1;
    const c = a + n + 1;
    const d = a + n;
    index.push(a, c, b, a, d, c);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Runs of a profile turned as separate lathes, so their meeting edges stay sharp. */
function latheBands(bands: P2[][], segments = 64): BufferGeometry {
  return mergeGeometries(bands.map((band) => lathe(band, segments).toNonIndexed()))!;
}

/** A disc facing up at `y`. */
function disc(radius: number, y: number, segments = 64): BufferGeometry {
  const pos: number[] = [0, y, 0];
  for (let k = 0; k <= segments; k++) {
    const a = (k / segments) * Math.PI * 2;
    pos.push(Math.cos(a) * radius, y, Math.sin(a) * radius);
  }
  const index: number[] = [];
  for (let k = 1; k <= segments; k++) index.push(0, k + 1, k);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * The plinth (*pitha*): a temple image's moulded granite base, after the
 * *adhishthana* of South Indian temples: a plain base (*upana*), a band
 * (*jagati*), a rounded torus (*kumuda*), a recessed neck (*kantha*) set with
 * small pilasters, a top band (*pattika*) and the slab the image stands on.
 */
function plinth(): GroupT {
  const hw = PLINTH.width / 2;
  const hd = PLINTH.depth / 2;
  const H = PLINTH.height;
  const r = 0.02;
  const kumuda: P2[] = [];
  for (let k = 0; k <= 12; k++) {
    const f = -Math.PI / 2 + (k / 12) * Math.PI;
    kumuda.push([-0.05 + 0.05 * Math.cos(f), 0.31 + 0.09 * Math.sin(f)]);
  }
  const bands: P2[][] = [
    // The base and its ledge.
    [[0, 0], [0, 0.1]],
    [[0, 0.1], [-0.03, 0.1]],
    // The band, its top stepping in to the torus.
    [[-0.03, 0.1], [-0.03, 0.22]],
    [[-0.03, 0.22], [-0.05, 0.22]],
    kumuda,
    [[-0.05, 0.4], [-0.1, 0.4]],
    // The neck, then out under the top band.
    [[-0.1, 0.4], [-0.1, 0.5]],
    [[-0.1, 0.5], [-0.02, 0.5]],
    [[-0.02, 0.5], [-0.02, 0.58]],
    [[-0.02, 0.58], [-0.04, 0.58]],
    [[-0.04, 0.58], [-0.04, H]],
  ];
  const b = new Batch();
  b.add(sweepRect(hw, hd, r, bands), GRANITE);
  b.add(capRect(hw - 0.04, hd - 0.04, Math.max(0.004, r - 0.04), H), GRANITE);
  // Small pilasters along the neck, standing a little proud of it.
  const neck = (len: number) => Math.max(1, Math.round(len / 0.36));
  const pilaster = (x: number, z: number, along: 'x' | 'z') => {
    b.add(new BoxGeometry(along === 'x' ? 0.06 : 0.035, 0.1, along === 'x' ? 0.035 : 0.06), GRANITE, new Matrix4().makeTranslation(x, 0.45, z));
  };
  const nx = neck(PLINTH.width);
  const nz = neck(PLINTH.depth);
  const inner = 0.1 - 0.0175;
  for (let k = 0; k <= nx; k++) {
    const x = -hw + 0.12 + ((PLINTH.width - 0.24) * k) / nx;
    pilaster(x, hd - inner, 'x');
    pilaster(x, -(hd - inner), 'x');
  }
  for (let k = 1; k < nz; k++) {
    const z = -hd + 0.12 + ((PLINTH.depth - 0.24) * k) / nz;
    pilaster(hw - inner, z, 'z');
    pilaster(-(hw - inner), z, 'z');
  }
  return b.build();
}

/**
 * One row of lotus petals over a surface of revolution: `count` petals, each
 * a pointed leaf with a midrib, lying on the surface `lift` above it from its
 * base (v = 0) to its tip (v = 1), which curls out. `along(v)` is the
 * surface's (radius, height) at v. Coloured from `heart` at the base to `tip`.
 */
function petalRow(count: number, phase: number, along: (v: number) => P2, opts: { width: number; lift: number; curl: number; heart: string; tip: string }): BufferGeometry {
  const U = 8;
  const V = 14;
  const heart = new Color(opts.heart);
  const tip = new Color(opts.tip);
  const c = new Color();
  const parts: BufferGeometry[] = [];
  for (let p = 0; p < count; p++) {
    const a0 = ((p + phase) / count) * Math.PI * 2;
    const pos: number[] = [];
    const col: number[] = [];
    for (let j = 0; j <= V; j++) {
      const v = j / V;
      const [r0, y] = along(v);
      // Narrow at the base, broadest past the middle, coming to a point.
      const w = opts.width * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.7)), 0.75) * (Math.PI / count);
      for (let i = 0; i <= U; i++) {
        const u = -1 + (2 * i) / U;
        const bulge = opts.lift + 0.012 * (1 - u * u) * Math.sin(Math.PI * v) + 0.005 * Math.exp(-((u / 0.18) ** 2)) * Math.sin(Math.PI * v);
        const r = r0 + bulge + opts.curl * v ** 3;
        const a = a0 + u * w;
        pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
        c.copy(heart).lerp(tip, Math.min(1, v * 1.15));
        col.push(c.r, c.g, c.b);
      }
    }
    const index: number[] = [];
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
      const a = j * (U + 1) + i;
      index.push(a, a + U + 1, a + 1, a + 1, a + U + 1, a + U + 2);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    g.setIndex(index);
    g.computeVertexNormals();
    parts.push(g.toNonIndexed());
  }
  return mergeGeometries(parts)!;
}

/**
 * The lotus pedestal (*padmapitha*): a round moulded base under a double
 * lotus, a row of petals turned down round the lower bell (*adhah-padma*)
 * and two rows turned up round the upper (*urdhva-padma*), a beaded waist
 * between them, and the flat seed pod on top where the image stands.
 */
function padmapitha(): GroupT {
  const H = PADMAPITHA.height;
  const b = new Batch();
  // The base: a plain ring, a rounded torus, a fillet.
  const torus: P2[] = [];
  for (let k = 0; k <= 10; k++) {
    const f = -Math.PI / 2 + (k / 10) * Math.PI;
    torus.push([0.535 + 0.025 * Math.cos(f), 0.1 + 0.03 * Math.sin(f)]);
  }
  b.add(latheBands([[[0.58, 0], [0.58, 0.06]], [[0.58, 0.06], [0.535, 0.06]], [[0.535, 0.06], [0.535, 0.07]], torus, [[0.535, 0.13], [0.47, 0.13]]]), M.gold);
  // v runs from the waist (a petal's base) to its tip: down the lower bell, up and out round the upper.
  const low = (v: number): P2 => [0.33 + 0.14 * Math.sin((v * Math.PI) / 2), 0.24 - 0.11 * v];
  const high = (v: number): P2 => [0.33 + 0.19 * Math.sin((v * Math.PI) / 2) ** 1.2, 0.27 + 0.23 * v];
  // The cores under the petals: the lower bell, and a narrower cup inside the upper row.
  b.add(lathe(Array.from({ length: 9 }, (_, k) => low(1 - k / 8))), M.gold);
  b.add(lathe(Array.from({ length: 9 }, (_, k) => { const v = k / 8; return [0.33 + 0.08 * v, 0.27 + 0.21 * v] as P2; })), M.gold);
  // The waist: a band with a row of pearls.
  b.add(latheBands([[[0.33, 0.24], [0.345, 0.243]], [[0.345, 0.243], [0.345, 0.267]], [[0.345, 0.267], [0.33, 0.27]]]), M.gold);
  const bead = new SphereGeometry(0.01, 10, 8);
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * Math.PI * 2;
    b.add(bead, M.pearl, new Matrix4().makeTranslation(Math.cos(a) * 0.352, 0.255, Math.sin(a) * 0.352));
  }
  // Petals: one row turned down, two rows turned up and out (the inner row showing between the outer).
  const soft = { heart: '#f8e6e8', tip: '#d8708f' };
  b.add(petalRow(16, 0, low, { width: 1.05, lift: 0.006, curl: 0.025, ...soft }), PETAL);
  b.add(petalRow(16, 0.5, (v) => { const [r, y] = high(v); return [r - 0.035 * v, y + 0.012 * v]; }, { width: 1.0, lift: 0.004, curl: 0.015, heart: '#fbeef0', tip: '#e58aa5' }), PETAL);
  b.add(petalRow(16, 0, high, { width: 1.08, lift: 0.012, curl: 0.04, ...soft }), PETAL);
  // The seed pod: flat on top, where the image stands, its seeds set in rings, ringed with stamens.
  const pod = 0.41;
  b.add(latheBands([[[0.41, 0.46], [pod + 0.01, H - 0.01], [pod, H]]]), POD);
  b.add(disc(pod, H), POD);
  const seed = new SphereGeometry(0.018, 10, 6);
  for (const [ring, n] of [[0, 1], [0.12, 7], [0.24, 13], [0.34, 19]] as const) {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + ring * 3;
      b.add(seed, SEED, new Matrix4().makeTranslation(Math.cos(a) * ring, H, Math.sin(a) * ring).multiply(new Matrix4().makeScale(1, 0.18, 1)));
    }
  }
  const stamen = new SphereGeometry(0.008, 8, 6);
  for (let k = 0; k < 110; k++) {
    const a = (k / 110) * Math.PI * 2;
    const r = pod + 0.012 + 0.01 * Math.sin(k * 2.7);
    b.add(stamen, M.gold, new Matrix4().makeTranslation(Math.cos(a) * r, H - 0.006 + 0.006 * Math.cos(k * 1.9), Math.sin(a) * r));
  }
  return b.build();
}

export const PROP_BUILDERS: Record<string, () => GroupT> = {
  plinth,
  padmapitha,
};
