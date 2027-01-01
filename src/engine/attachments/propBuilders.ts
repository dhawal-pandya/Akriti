import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, CircleGeometry, Color, ShaderMaterial, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, type Group as GroupT, type Material, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DIPA, NAUKA, PADMAPITHA, PADUKA, PINAKA, VILAKKU, type ItemLight, PLINTH, RATHA, SHARASHAYYA, SIMHASANA } from '../../data/assets/props';
import { rng } from '../sets/noise';
import { ASSET_MATERIALS as M, mat } from './assetKit';
import { paisley, scrollAt } from './jewelleryBuilders';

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
/** White marble, for a dais and a court's floor. */
export const MARBLE = Object.assign(mat('#e9e3d8', 0.35), { name: 'marble' });
/** Red velvet for cushions and panels. */
export const VELVET_RED = Object.assign(mat('#7a0f19', 0.88), { name: 'red velvet' });
/** Dark oiled teak: a chariot's frame, wheels and pole. */
export const TEAK = Object.assign(mat('#4a2f1c', 0.7), { name: 'teak' });
/** Black iron: tyres and bands. */
const IRON = Object.assign(mat('#2e2c2b', 0.55, 0.85), { name: 'black iron' });
/** Saffron cloth: a banner. */
const SAFFRON = Object.assign(mat('#df6f1d', 0.82, 0, DoubleSide), { name: 'saffron cloth' });
/** A canopy's red cloth, seen from below as from above. */
const CANOPY = Object.assign(mat('#6b0f16', 0.6, 0, DoubleSide), { name: 'red canopy' });
/** Shiva's bow: a deep blue-black, banded in gold. */
const PINAKA_LACQUER = Object.assign(mat('#1b2030', 0.35, 0.2), { name: 'pinaka' });
/** A bowstring of twisted gut. */
const GUT = Object.assign(mat('#d8ccb0', 0.6), { name: 'bowstring' });
/** Arrows' goose-feather fletching, pale and dark. */
const FLETCH = Object.assign(mat('#ddd6c6', 0.8, 0, DoubleSide), { name: 'pale feathers' });
const FLETCH_DARK = Object.assign(mat('#3b3431', 0.8, 0, DoubleSide), { name: 'dark feathers' });
/** Water welling up: clear, catching the light. */
const SPRING_WATER = Object.assign(new MeshStandardMaterial({ color: '#9fc3cf', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.72 }), { name: 'spring water' });
/** Wet earth round a spring. */
const WET_EARTH = Object.assign(mat('#3e3225', 0.55), { name: 'wet earth' });
/** Dark red lacquer set in gold frames. */
const LACQUER_RED = Object.assign(mat('#4d0d10', 0.45), { name: 'red lacquer' });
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

  /** Every mesh of a built object (a scroll, a weapon), placed by `matrix`. */
  addObject(object: Object3D, matrix = new Matrix4()): this {
    object.updateMatrixWorld(true);
    object.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || Array.isArray(m.material)) return;
      this.add(m.geometry, m.material, matrix.clone().multiply(m.matrixWorld));
    });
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
      // Light itself (a flame, its glow) neither casts a shadow nor takes one.
      const glows = !!material.userData.akritiGlows;
      mesh.castShadow = !glows;
      mesh.receiveShadow = !glows;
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

/** A matrix placing a unit shape at `at`, its +Y turned to `dir`, scaled. */
function along(at: [number, number, number], dir: [number, number, number], scale: [number, number, number] = [1, 1, 1]): Matrix4 {
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...dir).normalize());
  return new Matrix4().compose(new Vector3(...at), q, new Vector3(...scale));
}

/**
 * A lion's head in gold, facing +Z, `s` its skull's radius, as on a throne's
 * arms: a broad skull, heavy brows over ruby eyes, the bridge of the nose
 * running down to a broad muzzle, the jaw dropped open, small ears, and a
 * mane of curled scrolls in two rings round the face.
 */
function lionHead(b: Batch, at: [number, number, number], s: number): void {
  const o = new Matrix4().makeTranslation(...at);
  const ball = new SphereGeometry(1, 18, 12);
  const blob = (m: Material, size: [number, number, number], p: [number, number, number]) =>
    b.add(ball, m, o.clone().multiply(new Matrix4().compose(new Vector3(p[0] * s, p[1] * s, p[2] * s), new Quaternion(), new Vector3(size[0] * s, size[1] * s, size[2] * s))));
  blob(M.gold, [0.8, 0.85, 0.75], [0, 0, 0]);
  blob(M.gold, [0.19, 0.15, 0.42], [0, 0.02, 0.58]);
  blob(M.gold, [0.52, 0.34, 0.4], [0, -0.3, 0.56]);
  blob(M.gold, [0.21, 0.13, 0.12], [0, -0.12, 0.98]);
  blob(M.gold, [0.36, 0.14, 0.32], [0, -0.6, 0.44]);
  blob(M.ruby, [0.2, 0.08, 0.2], [0, -0.5, 0.5]);
  for (const x of [-1, 1]) {
    blob(M.gold, [0.3, 0.13, 0.2], [x * 0.3, 0.26, 0.6]);
    blob(M.ruby, [0.08, 0.07, 0.06], [x * 0.3, 0.11, 0.72]);
    blob(M.gold, [0.16, 0.2, 0.1], [x * 0.62, 0.66, 0.05]);
    // Fangs at the corners of the open mouth.
    b.add(new ConeGeometry(0.05 * s, 0.2 * s, 8), M.ivory, o.clone().multiply(new Matrix4().compose(new Vector3(x * 0.2 * s, -0.48 * s, 0.82 * s), new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI), new Vector3(1, 1, 1))));
  }
  // The mane: curled scrolls radiating round the face, a second ring of larger ones behind.
  for (const [ring, n, len, z, phase] of [[0.78, 18, 0.55, 0, 0], [0.95, 14, 0.7, -0.3, 0.5]] as const) {
    for (let k = 0; k < n; k++) {
      const a = ((k + phase) / n) * Math.PI * 2;
      const scroll = scrollAt(paisley(len * s, (k % 2 ? 1 : -1) * 1.5, M.gold as unknown as typeof M.ruby, 0.5), [Math.cos(a) * ring * s, Math.sin(a) * ring * s - 0.08 * s, z * s], [Math.cos(a), Math.sin(a), 0.25], [0, 0, 1]);
      b.addObject(scroll, o);
    }
  }
}

/** A turned post (a baluster) from y0 to y1 at (x, z), radius r. */
function baluster(x: number, z: number, y0: number, y1: number, r: number): BufferGeometry {
  const h = y1 - y0;
  const pts: P2[] = [[r * 1.3, 0], [r * 1.3, 0.06 * h], [r * 0.9, 0.1 * h], [r * 1.25, 0.22 * h], [r * 0.8, 0.4 * h], [r * 0.7, 0.62 * h], [r * 1.1, 0.78 * h], [r * 0.85, 0.88 * h], [r * 1.3, 0.94 * h], [r * 1.3, h]];
  const g = lathe(pts, 20);
  g.translate(x, y0, z);
  return g;
}

/** A shape with straight sides and an arched top (a throne's back): half width `hw`, from `y0` to the shoulders at `ys`, the crest at `yc`. */
function archedPanel(hw: number, y0: number, ys: number, yc: number): Shape {
  const s = new Shape();
  s.moveTo(-hw, y0);
  s.lineTo(-hw, ys);
  // An ogee-like crest: swelling up from the shoulders to a point at the middle.
  s.bezierCurveTo(-hw * 0.7, ys + (yc - ys) * 0.15, -hw * 0.35, ys + (yc - ys) * 0.55, 0, yc);
  s.bezierCurveTo(hw * 0.35, ys + (yc - ys) * 0.55, hw * 0.7, ys + (yc - ys) * 0.15, hw, ys);
  s.lineTo(hw, y0);
  s.closePath();
  return s;
}

/**
 * The throne (*simhasana*): a gold seat wide enough for two on a two-step
 * marble dais; a red velvet cushion; arms on turned posts ending in lions'
 * heads; a high back with an arched crest, a velvet panel framed in gold, and
 * on the crest a sun disc, for the solar line of Ikshvaku (our touch, not
 * Valmiki's).
 */
function simhasana(): GroupT {
  const { dais, seat, back } = SIMHASANA;
  const b = new Batch();
  // The dais: two marble steps, gold bands round their tops.
  const stepTop = dais.step * 2;
  const lower = { hw: dais.width / 2, hd: dais.depth / 2, z: 0 };
  const upper = { hw: dais.width / 2 - 0.15, hd: dais.depth / 2 - 0.2, z: -0.2 };
  for (const [st, y0] of [[lower, 0], [upper, dais.step]] as const) {
    const g = sweepRect(st.hw, st.hd, 0.01, [[[0, 0], [0, dais.step - 0.03]], [[0, dais.step - 0.03], [0.005, dais.step - 0.028]], [[0.005, dais.step - 0.028], [0.005, dais.step - 0.006]], [[0.005, dais.step - 0.006], [0, dais.step]]]);
    g.translate(0, y0, st.z);
    b.add(g, MARBLE);
    const top = capRect(st.hw, st.hd, 0.01, y0 + dais.step);
    top.translate(0, 0, st.z);
    b.add(top, MARBLE);
    const band = sweepRect(st.hw + 0.006, st.hd + 0.006, 0.016, [[[0, dais.step - 0.026], [0, dais.step - 0.008]]]);
    band.translate(0, y0, st.z);
    b.add(band, M.gold);
  }
  // The seat's base: gold, a plinth moulding, a lip under the cushion, three lacquer panels on its front.
  const hw = seat.width / 2;
  const hd = seat.depth / 2;
  const zc = seat.front - hd;
  const baseTop = seat.top - 0.12;
  const h = baseTop - stepTop;
  const base = sweepRect(hw, hd, 0.02, [[[0, 0], [0, 0.04]], [[0, 0.04], [-0.03, 0.05]], [[-0.03, 0.05], [-0.03, h - 0.06]], [[-0.03, h - 0.06], [0.02, h - 0.045]], [[0.02, h - 0.045], [0.02, h]]]);
  base.translate(0, stepTop, zc);
  b.add(base, M.gold);
  const baseCap = capRect(hw + 0.02, hd + 0.02, 0.04, baseTop);
  baseCap.translate(0, 0, zc);
  b.add(baseCap, M.gold);
  const panelW = (seat.width - 0.3) / 3;
  for (let k = 0; k < 3; k++) {
    const x = -hw + 0.15 + panelW * (k + 0.5);
    const y = stepTop + h / 2;
    b.add(new BoxGeometry(panelW - 0.08, h - 0.2, 0.02), LACQUER_RED, new Matrix4().makeTranslation(x, y, seat.front - 0.02));
    b.add(new TorusGeometry(0.06, 0.012, 8, 24), M.gold, new Matrix4().makeTranslation(x, y, seat.front - 0.006));
    b.add(new SphereGeometry(0.03, 12, 8), M.ruby, new Matrix4().makeTranslation(x, y, seat.front - 0.006));
  }
  // The cushion: red velvet, its edges rounded.
  const cushion = sweepRect(hw - 0.03, hd - 0.03, 0.05, [[[-0.02, 0], [0, 0.03], [0, 0.08], [-0.03, 0.112], [-0.06, 0.12]]]);
  cushion.translate(0, baseTop, zc);
  b.add(cushion, VELVET_RED);
  const cushionTop = capRect(hw - 0.09, hd - 0.09, 0.004, seat.top);
  cushionTop.translate(0, 0, zc);
  b.add(cushionTop, VELVET_RED);
  // The back: gold, arched, a velvet panel on its face framed in gold, the sun disc on its crest.
  const zb = seat.front - seat.depth;
  const shoulders = back - 0.42;
  const backG = new ExtrudeGeometry(archedPanel(hw + 0.05, baseTop, shoulders, back), { depth: 0.1, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 24 });
  backG.translate(0, 0, zb - 0.1);
  b.add(backG, M.gold);
  const inner = new ExtrudeGeometry(archedPanel(hw - 0.12, seat.top + 0.04, shoulders - 0.08, back - 0.2), { depth: 0.02, bevelEnabled: false, curveSegments: 24 });
  inner.translate(0, 0, zb + 0.012);
  b.add(inner, VELVET_RED);
  const rim = archedPanel(hw - 0.12, seat.top + 0.04, shoulders - 0.08, back - 0.2).getSpacedPoints(90);
  rim.forEach((p, i) => {
    if (i === 0) return;
    const q = rim[i - 1]!;
    const mid: [number, number, number] = [(p.x + q.x) / 2, (p.y + q.y) / 2, zb + 0.034];
    const len = Math.hypot(p.x - q.x, p.y - q.y);
    if (len < 1e-4) return;
    b.add(new CylinderGeometry(0.016, 0.016, len + 0.004, 8), M.gold, along(mid, [p.x - q.x, p.y - q.y, 0]));
  });
  // The sun disc: a boss with a ruby, a ring of rays, standing on the crest.
  const sun: [number, number, number] = [0, back + 0.1, zb - 0.05];
  b.add(new CylinderGeometry(0.15, 0.15, 0.05, 40), M.gold, new Matrix4().makeRotationX(Math.PI / 2).premultiply(new Matrix4().makeTranslation(...sun)));
  b.add(new SphereGeometry(0.06, 16, 10), M.ruby, new Matrix4().compose(new Vector3(sun[0], sun[1], sun[2] + 0.03), new Quaternion(), new Vector3(1, 1, 0.5)));
  const ray = new ConeGeometry(1, 1, 4);
  ray.translate(0, 0.5, 0);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const len = k % 2 ? 0.1 : 0.15;
    b.add(ray, M.gold, along([sun[0] + Math.cos(a) * 0.14, sun[1] + Math.sin(a) * 0.14, sun[2]], [Math.cos(a), Math.sin(a), 0], [0.035, len, 0.015]));
  }
  // Finials at the shoulders.
  for (const x of [-1, 1]) {
    const fx = x * (hw + 0.05);
    b.add(baluster(fx, zb - 0.05, shoulders, shoulders + 0.12, 0.03), M.gold);
    b.add(new SphereGeometry(0.05, 14, 10), M.gold, new Matrix4().makeTranslation(fx, shoulders + 0.16, zb - 0.05));
    b.add(new ConeGeometry(0.02, 0.08, 10), M.gold, new Matrix4().makeTranslation(fx, shoulders + 0.24, zb - 0.05));
  }
  // The arms: a rail on turned posts each side, a velvet panel under it, a lion's head at its front.
  const armTop = seat.top + 0.24;
  for (const x of [-1, 1]) {
    const ax = x * (hw + 0.07);
    b.add(new BoxGeometry(0.12, 0.06, seat.depth + 0.04), M.gold, new Matrix4().makeTranslation(ax, armTop, zc - 0.02));
    b.add(baluster(ax, seat.front - 0.06, stepTop, armTop - 0.03, 0.04), M.gold);
    b.add(baluster(ax, zb + 0.05, stepTop, armTop - 0.03, 0.035), M.gold);
    b.add(new BoxGeometry(0.03, armTop - baseTop - 0.08, seat.depth - 0.2), VELVET_RED, new Matrix4().makeTranslation(ax, (armTop + baseTop) / 2 - 0.02, zc - 0.02));
    lionHead(b, [ax, armTop + 0.04, seat.front + 0.06], 0.085);
  }
  return b.build();
}

/** A smooth tube through points. */
function tubeGeo(points: [number, number, number][], radius: number, segments = 48, radial = 8): BufferGeometry {
  return new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal'), segments, radius, radial, false);
}

/** A small temple bell hanging from `at`: a flared cup, a ring above it, a clapper showing below. */
function bell(b: Batch, at: [number, number, number], size: number): void {
  const cup = lathe(([[0.001, 0], [0.35, 0.02], [0.6, -0.25], [0.75, -0.75], [0.95, -1], [0.9, -1.02]] as P2[]).map(([r, y]) => [r * size, y * size] as P2), 16);
  cup.translate(at[0], at[1] - 0.25 * size, at[2]);
  b.add(cup, M.gold);
  b.add(new TorusGeometry(0.18 * size, 0.06 * size, 6, 12), M.gold, new Matrix4().makeTranslation(at[0], at[1] - 0.05 * size, at[2]));
  b.add(new SphereGeometry(0.22 * size, 8, 6), M.gold, new Matrix4().makeTranslation(at[0], at[1] - 1.3 * size, at[2]));
}

/** A swallow-tailed pennant on a staff at x = 0, flying towards +X from `y0` to `y1`, rippling. */
function pennant(length: number, y0: number, y1: number): BufferGeometry {
  const U = 24;
  const V = 6;
  const pos: number[] = [];
  const h = y1 - y0;
  for (let i = 0; i <= U; i++) {
    const u = i / U;
    // Tapering to the tail, a notch cut into its end.
    const half = (h / 2) * (1 - 0.55 * u);
    const mid = y1 - h / 2 - 0.12 * u * u;
    for (let j = 0; j <= V; j++) {
      const v = -1 + (2 * j) / V;
      const notch = u > 0.82 ? ((u - 0.82) / 0.18) * 0.18 * length * (1 - Math.abs(v)) : 0;
      const x = u * length - notch;
      pos.push(x, mid + v * half, 0.07 * Math.sin(u * Math.PI * 3 + v * 0.4) * u);
    }
  }
  const index: number[] = [];
  for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
    const a = i * (V + 1) + j;
    index.push(a, a + 1, a + V + 1, a + 1, a + V + 2, a + V + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * The chariot (*ratha*), after the epic's war chariots (docs/references/props.md):
 * two great wheels of sixteen spokes, iron-tyred, on an axle under a box of
 * red lacquer framed in gold; gold rails on turned posts, little bells hung
 * from them, quivers tied at the back; the driver's seat at the front under a
 * high dashboard; a canopy on four posts, a red dome ribbed in gold with a
 * pearl fringe; the standard on its staff behind, the emblem disc on top, a
 * saffron pennant; and the pole rising forward to the yoke at the horses'
 * withers.
 */
function ratha(): GroupT {
  const { wheel: w, box, yoke } = RATHA;
  const b = new Batch();
  const axleZ = -0.1;
  const zc = (box.front + box.back) / 2;
  const depth = box.front - box.back;
  // The wheels: felloe, iron tyre, a gold band inside, sixteen spokes, the hub and its linchpin.
  for (const sx of [-1, 1]) {
    const x = sx * w.track;
    const onAxle = (g: BufferGeometry) => {
      g.rotateY(Math.PI / 2);
      g.translate(x, w.radius, axleZ);
      return g;
    };
    b.add(onAxle(new TorusGeometry(w.radius - 0.05, 0.048, 10, 72)), TEAK);
    b.add(onAxle(new TorusGeometry(w.radius - 0.012, 0.016, 6, 72)), IRON);
    b.add(onAxle(new TorusGeometry(w.radius - 0.1, 0.012, 6, 72)), M.gold);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const len = w.radius - 0.2;
      const spoke = new CylinderGeometry(0.014, 0.022, len, 8);
      spoke.translate(0, 0.1 + len / 2, 0);
      spoke.rotateX(a);
      spoke.translate(x, w.radius, axleZ);
      b.add(spoke, TEAK);
    }
    const hub = new CylinderGeometry(0.09, 0.11, 0.34, 18);
    hub.rotateZ(Math.PI / 2);
    hub.translate(x, w.radius, axleZ);
    b.add(hub, TEAK);
    for (const dx of [-0.15, 0.15]) b.add(onAxle(new TorusGeometry(0.1, 0.014, 6, 24)), M.gold, new Matrix4().makeTranslation(dx, 0, 0));
    b.add(new BoxGeometry(0.03, 0.12, 0.03), IRON, new Matrix4().makeTranslation(x + sx * 0.21, w.radius, axleZ));
  }
  const axle = new CylinderGeometry(0.045, 0.045, w.track * 2 + 0.36, 14);
  axle.rotateZ(Math.PI / 2);
  axle.translate(0, w.radius, axleZ);
  b.add(axle, TEAK);
  // Under the box: two beams on the axle, the floor on them.
  for (const x of [-0.45, 0.45]) b.add(new BoxGeometry(0.1, 0.1, depth), TEAK, new Matrix4().makeTranslation(x, box.floor - 0.13, zc));
  b.add(new BoxGeometry(box.hw * 2, 0.08, depth), TEAK, new Matrix4().makeTranslation(0, box.floor - 0.04, zc));
  b.add(new BoxGeometry(box.hw * 2 + 0.03, 0.03, depth + 0.03), M.gold, new Matrix4().makeTranslation(0, box.floor - 0.07, zc));
  // The sides: lacquer panels framed in gold, rails on turned posts above them, bells hung from the rails.
  const panelTop = box.floor + 0.4;
  const railY = box.floor + 0.86;
  for (const sx of [-1, 1]) {
    const x = sx * box.hw;
    b.add(new BoxGeometry(0.04, 0.4, depth), LACQUER_RED, new Matrix4().makeTranslation(x, box.floor + 0.2, zc));
    for (const y of [box.floor + 0.015, panelTop]) b.add(new BoxGeometry(0.06, 0.035, depth + 0.02), M.gold, new Matrix4().makeTranslation(x, y, zc));
    for (const z of [box.back + 0.02, box.back + 0.47, box.front - 0.55, box.front - 0.02]) b.add(baluster(x, z, panelTop, railY, 0.025), M.gold);
    b.add(tubeGeo([[x, railY, box.back], [x, railY, box.front - 0.1], [x, railY + 0.06, box.front + 0.02]], 0.022, 24), M.gold);
    for (let k = 0; k < 7; k++) bell(b, [x + sx * 0.03, railY - 0.02, box.back + 0.12 + k * 0.2], 0.035);
    // A quiver of arrows tied at the back corner, outside the box.
    const q = new Matrix4().compose(new Vector3(x + sx * 0.1, box.floor + 0.45, box.back + 0.12), new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.25), new Vector3(1, 1, 1));
    b.add(new CylinderGeometry(0.075, 0.06, 0.75, 14), M.leather, q);
    b.add(new TorusGeometry(0.075, 0.01, 6, 20).rotateX(Math.PI / 2).translate(0, 0.37, 0), M.gold, q);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const shaft = new CylinderGeometry(0.006, 0.006, 0.32, 6).translate(Math.cos(a) * 0.035, 0.5, Math.sin(a) * 0.035);
      b.add(shaft, M.bamboo, q);
      b.add(new ConeGeometry(0.02, 0.1, 3).translate(Math.cos(a) * 0.035, 0.62, Math.sin(a) * 0.035), M.feather, q);
    }
  }
  // The front: a high dashboard with an arched top, lacquer framed in gold, a gold rosette on it.
  const dash = new ExtrudeGeometry(archedPanel(box.hw, box.floor, box.floor + 0.82, box.floor + 1.02), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1, curveSegments: 24 });
  dash.translate(0, 0, box.front - 0.05);
  b.add(dash, LACQUER_RED);
  const rim = archedPanel(box.hw, box.floor, box.floor + 0.82, box.floor + 1.02).getSpacedPoints(80).map((p) => [p.x, p.y, box.front + 0.012] as [number, number, number]);
  b.add(tubeGeo(rim.filter((p) => p[1] > box.floor + 0.01), 0.018, 120), M.gold);
  b.add(new TorusGeometry(0.13, 0.02, 8, 32), M.gold, new Matrix4().makeTranslation(0, box.floor + 0.55, box.front + 0.015));
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    b.add(new SphereGeometry(0.045, 12, 8), M.gold, new Matrix4().compose(new Vector3(Math.cos(a) * 0.08, box.floor + 0.55 + Math.sin(a) * 0.08, box.front + 0.02), new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), a), new Vector3(1.3, 0.55, 0.5)));
  }
  b.add(new SphereGeometry(0.04, 12, 8), M.ruby, new Matrix4().makeTranslation(0, box.floor + 0.55, box.front + 0.03));
  // The driver's seat: a low cushioned box at the front.
  b.add(new BoxGeometry(0.62, 0.32, 0.32), TEAK, new Matrix4().makeTranslation(0, box.floor + 0.16, box.front - 0.24));
  b.add(new BoxGeometry(0.64, 0.06, 0.34), VELVET_RED, new Matrix4().makeTranslation(0, box.floor + 0.35, box.front - 0.24));
  // The canopy: four turned posts, a frame, a red dome ribbed in gold with a pearl fringe and a finial.
  const top = box.floor + 2.0;
  const posts: [number, number][] = [[-0.7, box.back + 0.05], [0.7, box.back + 0.05], [-0.7, box.front - 0.08], [0.7, box.front - 0.08]];
  for (const [x, z] of posts) b.add(baluster(x, z, box.floor, top, 0.03), M.gold);
  const cz = (box.back + 0.05 + box.front - 0.08) / 2;
  for (const z of [box.back + 0.05, box.front - 0.08]) b.add(new BoxGeometry(1.5, 0.06, 0.06), M.gold, new Matrix4().makeTranslation(0, top, z));
  for (const x of [-0.7, 0.7]) b.add(new BoxGeometry(0.06, 0.06, box.front - box.back - 0.13), M.gold, new Matrix4().makeTranslation(x, top, cz));
  const domeR = 0.98;
  const dome: P2[] = [[domeR, 0], [domeR * 0.97, 0.08], [domeR * 0.88, 0.22], [domeR * 0.72, 0.38], [domeR * 0.5, 0.5], [domeR * 0.26, 0.57], [0.02, 0.6]];
  const domeG = lathe(dome, 48);
  domeG.translate(0, top + 0.03, cz);
  b.add(domeG, CANOPY);
  b.add(new TorusGeometry(domeR, 0.03, 8, 64).rotateX(Math.PI / 2).translate(0, top + 0.03, cz), M.gold);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    b.add(tubeGeo(dome.map(([r, y]) => [Math.cos(a) * (r + 0.01), top + 0.03 + y + 0.005, cz + Math.sin(a) * (r + 0.01)] as [number, number, number]), 0.016, 24, 6), M.gold);
  }
  const pearl = new SphereGeometry(0.018, 8, 6);
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2;
    for (let j = 0; j < 4; j++) b.add(pearl, M.pearl, new Matrix4().makeTranslation(Math.cos(a) * domeR, top - 0.02 - j * 0.04, cz + Math.sin(a) * domeR));
  }
  b.add(lathe([[0.001, 0], [0.09, 0.02], [0.11, 0.1], [0.06, 0.18], [0.03, 0.22], [0.05, 0.26], [0.001, 0.42]], 20).translate(0, top + 0.6, cz), M.gold);
  // The standard: a staff behind the box, the emblem disc and a finial on top, a saffron pennant below them.
  // Clear of the canopy's dome, on a bracket out from under the floor.
  const staffZ = box.back - 0.36;
  b.add(new BoxGeometry(0.12, 0.08, 0.42), TEAK, new Matrix4().makeTranslation(0, box.floor - 0.1, box.back - 0.17));
  const staff = new CylinderGeometry(0.03, 0.035, 5.2 - (box.floor - 0.1), 12);
  staff.translate(0, (5.2 + box.floor - 0.1) / 2, staffZ);
  b.add(staff, TEAK);
  for (let k = 0; k < 6; k++) b.add(new TorusGeometry(0.036, 0.009, 6, 16).rotateX(Math.PI / 2).translate(0, box.floor + 0.5 + k * 0.75, staffZ), M.gold);
  b.add(new CylinderGeometry(0.2, 0.2, 0.03, 36).rotateX(Math.PI / 2).translate(0, 5.0, staffZ), M.gold);
  b.add(new TorusGeometry(0.2, 0.018, 8, 36).translate(0, 5.0, staffZ + 0.005), M.gold);
  b.add(new SphereGeometry(0.06, 14, 10), M.ruby, new Matrix4().makeTranslation(0, 5.0, staffZ + 0.02));
  b.add(lathe([[0.001, 0], [0.05, 0.02], [0.06, 0.08], [0.02, 0.14], [0.001, 0.3]], 16).translate(0, 5.2, staffZ), M.gold);
  b.add(pennant(1.3, 4.25, 4.75).translate(0.03, 0, staffZ), SAFFRON);
  // The pole: from under the box forward, rising to the yoke, gold bands on it and a knob at its tip.
  const pole: [number, number, number][] = [[0, box.floor - 0.16, axleZ], [0, box.floor - 0.16, box.front], [0, 1.02, 1.3], [0, 1.38, 2.08], [0, yoke.y - 0.05, yoke.z], [0, yoke.y - 0.02, yoke.z + 0.18]];
  b.add(tubeGeo(pole, 0.05, 64, 10), TEAK);
  const curve = new CatmullRomCurve3(pole.map((p) => new Vector3(...p)), false, 'centripetal');
  for (const u of [0.3, 0.5, 0.7, 0.85]) {
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    b.add(new TorusGeometry(0.052, 0.012, 6, 20).rotateX(Math.PI / 2), M.gold, along([p.x, p.y, p.z], [t.x, t.y, t.z]));
  }
  b.add(new SphereGeometry(0.07, 14, 10), M.gold, new Matrix4().makeTranslation(0, yoke.y - 0.02, yoke.z + 0.22));
  // The yoke: a crossbar over the pole, resting on the pole horses' yoke saddles, gold caps at its ends.
  const yokeBar = new CylinderGeometry(0.045, 0.045, 1.4, 12);
  yokeBar.rotateZ(Math.PI / 2);
  yokeBar.translate(0, yoke.y, yoke.z);
  b.add(yokeBar, TEAK);
  for (const x of [-0.72, 0.72]) b.add(new SphereGeometry(0.06, 12, 8), M.gold, new Matrix4().makeTranslation(x, yoke.y, yoke.z));
  pearl.dispose();
  return b.build();
}

/** A feather vane's outline (out from the shaft, along it): low at the front, cut in a curve at the back. */
const VANE = (() => {
  const v = new Shape();
  v.moveTo(0.004, 0);
  v.quadraticCurveTo(0.016, 0.02, 0.017, 0.05);
  v.lineTo(0.016, 0.1);
  v.quadraticCurveTo(0.012, 0.115, 0.004, 0.125);
  v.closePath();
  return v;
})();

/**
 * An arrow planted head-down in the earth: its head buried `bury` deep, the
 * shaft rising to the nock, three feathers near the top (none on a broken
 * one). `dir` is the shaft's direction from the head up, `spin` its turn.
 */
function plantedArrow(b: Batch, at: [number, number], dir: Vector3, length: number, bury: number, spin: number, dark: boolean, broken: boolean): void {
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize()).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), spin));
  const base = new Vector3(at[0], 0, at[1]).addScaledVector(dir.clone().normalize(), -bury);
  const m = new Matrix4().compose(base, q, new Vector3(1, 1, 1));
  const head = new ConeGeometry(0.009, 0.07, 6);
  head.rotateX(Math.PI);
  head.translate(0, 0.035, 0);
  b.add(head, IRON, m);
  const shaft = new CylinderGeometry(0.0042, 0.0045, length - 0.06, 6, 1, !broken);
  shaft.translate(0, 0.06 + (length - 0.06) / 2, 0);
  b.add(shaft, M.bamboo, m);
  if (broken) return;
  for (let k = 0; k < 3; k++) {
    const vane = new ShapeGeometry(VANE);
    vane.translate(0, length - 0.16, 0);
    vane.rotateY((k / 3) * Math.PI * 2);
    b.add(vane, dark ? FLETCH_DARK : FLETCH, m);
  }
  const nock = new CylinderGeometry(0.0055, 0.005, 0.02, 6);
  nock.translate(0, length - 0.01, 0);
  b.add(nock, M.dark, m);
}

/**
 * The bed of arrows (*sharashayya*): Bhishma fell pierced by so many arrows
 * that his body did not touch the ground (Bhishma Parva 120, Ganguli's
 * numbering). Arrows stand heads-down in the earth, feathers up, thick under
 * where the body lies (along X, the head towards −X), their shafts passing
 * through it, more round its edges leaning out, some broken; three at the
 * head cross to cradle it, the pillow of arrows Arjuna shot into the earth.
 */
function sharashayya(): GroupT {
  const { length, width, pillow } = SHARASHAYYA;
  const b = new Batch();
  const rand = rng(1581);
  const x0 = -length / 2 + 0.12;
  const x1 = length / 2;
  // Under the body: the shafts rise through where it lies, their feathers above it.
  for (let i = 0; i < 70; i++) {
    const x = x0 + rand() * (x1 - x0);
    // Narrower at the head and the feet, as a body is.
    const u = (x - x0) / (x1 - x0);
    const half = (width / 2) * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.15)));
    const z = (rand() * 2 - 1) * half;
    const tilt = rand() * 0.42;
    const a = rand() * Math.PI * 2;
    const dir = new Vector3(Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a));
    const broken = rand() < 0.1;
    plantedArrow(b, [x, z], dir, broken ? 0.6 + rand() * 0.15 : 0.86 + rand() * 0.12, 0.09, rand() * 6, rand() < 0.35, broken);
  }
  // Round the edges: leaning out, fewer further off.
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2;
    const r = 1 + rand() * 0.35;
    const x = Math.cos(a) * (length / 2) * r;
    const z = Math.sin(a) * (width / 2 + 0.08) * r;
    const out = new Vector3(Math.cos(a), 0, Math.sin(a) * 2).normalize();
    const tilt = 0.2 + rand() * 0.45;
    const dir = new Vector3(0, Math.cos(tilt), 0).addScaledVector(out, Math.sin(tilt));
    const broken = rand() < 0.2;
    plantedArrow(b, [x, z], dir, broken ? 0.45 + rand() * 0.2 : 0.84 + rand() * 0.14, 0.09, rand() * 6, rand() < 0.35, broken);
  }
  // The pillow: two arrows crossing under the head, a third behind it.
  const [px, py] = pillow;
  for (const s of [-1, 1]) {
    const z0 = s * 0.17;
    const dir = new Vector3(0.04, py + 0.09, -z0);
    plantedArrow(b, [px, z0], dir, 0.95, 0.09, s, false, false);
  }
  plantedArrow(b, [px - 0.12, 0], new Vector3(0.18, 1, 0), 0.95, 0.09, 0.5, true, false);
  return b.build();
}

/**
 * The spring Arjuna drew from the earth for Bhishma's thirst (Bhishma Parva
 * 121, Ganguli's numbering): his arrow standing where it struck the ground on
 * Bhishma's right, a pool welling up round it in a ring of wet earth, and a
 * jet of water rising from it in an arc towards its front, to a lying
 * figure's lips.
 */
function spring(): GroupT {
  const b = new Batch();
  const rand = rng(1211);
  // Wet earth, then the pool, their edges uneven.
  const blot = (r: number, y: number, n = 40) => {
    const shape = new Shape();
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI * 2;
      const rr = r * (1 + 0.12 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 7));
      if (k === 0) shape.moveTo(Math.cos(a) * rr, -Math.sin(a) * rr);
      else shape.lineTo(Math.cos(a) * rr, -Math.sin(a) * rr);
    }
    const g = new ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    return g;
  };
  b.add(blot(0.55, 0.004), WET_EARTH);
  b.add(blot(0.3, 0.012), SPRING_WATER);
  b.add(new TorusGeometry(0.06, 0.012, 6, 20).rotateX(Math.PI / 2).translate(0, 0.016, 0), FLETCH);
  // Arjuna's arrow, standing in the pool.
  plantedArrow(b, [0.02, 0.01], new Vector3(0.05, 1, 0.03), 0.9, 0.12, 0.3, false, false);
  // The jet: rising, then arching over towards its front (+Z), thinning as it goes.
  const path: [number, number, number][] = [[0, 0.01, 0], [0, 0.35, 0.02], [0, 0.7, 0.08], [0, 0.88, 0.22], [0, 0.86, 0.38], [0, 0.78, 0.46]];
  const jet = tubeGeo(path, 0.022, 48, 10);
  const pos = jet.getAttribute('position');
  const curve = new CatmullRomCurve3(path.map((p) => new Vector3(...p)), false, 'centripetal');
  const c = new Vector3();
  for (let i = 0; i <= 48; i++) {
    curve.getPointAt(i / 48, c);
    const k = 1 - 0.6 * (i / 48);
    for (let j = 0; j <= 10; j++) {
      const v = i * 11 + j;
      pos.setXYZ(v, c.x + (pos.getX(v) - c.x) * k, c.y + (pos.getY(v) - c.y) * k, c.z + (pos.getZ(v) - c.z) * k);
    }
  }
  jet.computeVertexNormals();
  b.add(jet, SPRING_WATER);
  // Drops thrown off the jet and splashing in the pool.
  const drop = new SphereGeometry(0.008, 8, 6);
  for (let i = 0; i < 26; i++) {
    const u = rand();
    curve.getPointAt(u, c);
    b.add(drop, SPRING_WATER, new Matrix4().makeTranslation(c.x + (rand() - 0.5) * 0.08, c.y + (rand() - 0.5) * 0.06, c.z + (rand() - 0.5) * 0.08));
  }
  return b.build();
}

/** The line of Pinaka's limb: +Y along the bow from grip to tip, bending back (−Z) towards the tips, recurving at them. */
function pinakaLimb(y: number): number {
  const u = Math.abs(y) / PINAKA.half;
  return 0.03 - 0.24 * u * u + 0.07 * Math.max(0, u - 0.85) / 0.15;
}

/** The limb's radius: thick by the grip, tapering to the tips. */
const pinakaRadius = (u: number) => 0.024 - 0.011 * u;

/**
 * One limb of Pinaka from `y0` to `y1` along the bow: lacquer banded in gold
 * every 15 cm, a gold finial at the tip (when `tip`), all placed by `m`.
 */
function pinakaLimbParts(b: Batch, y0: number, y1: number, tip: boolean, m: Matrix4): void {
  const n = 24;
  const pts: Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const y = y0 + ((y1 - y0) * i) / n;
    pts.push(new Vector3(0, y, pinakaLimb(y)));
  }
  const curve = new CatmullRomCurve3(pts);
  const g = new TubeGeometry(curve, 48, 1, 10, false);
  const pos = g.getAttribute('position');
  const c = new Vector3();
  for (let i = 0; i <= 48; i++) {
    curve.getPointAt(i / 48, c);
    const r = pinakaRadius(Math.abs(c.y) / PINAKA.half);
    for (let j = 0; j <= 10; j++) {
      const v = i * 11 + j;
      pos.setXYZ(v, c.x + (pos.getX(v) - c.x) * r, c.y + (pos.getY(v) - c.y) * r, c.z + (pos.getZ(v) - c.z) * r);
    }
  }
  g.computeVertexNormals();
  b.add(g, PINAKA_LACQUER, m);
  const sign = Math.sign(y1 - y0) || 1;
  for (let y = 0.12; y < Math.abs(y1) - 0.05; y += 0.15) {
    const yy = sign * y;
    if ((yy - y0) * (yy - y1) > 0) continue;
    const r = pinakaRadius(y / PINAKA.half);
    const t = new Vector3(0, 1, (pinakaLimb(yy + 0.01) - pinakaLimb(yy - 0.01)) / 0.02).normalize();
    b.add(new CylinderGeometry(r + 0.004, r + 0.004, 0.018, 12), M.gold, m.clone().multiply(along([0, yy, pinakaLimb(yy)], [t.x, t.y, t.z])));
  }
  if (tip) {
    const y = y1;
    b.add(new SphereGeometry(0.022, 12, 8), M.gold, m.clone().multiply(new Matrix4().makeTranslation(0, y, pinakaLimb(y))));
    b.add(new ConeGeometry(0.012, 0.07, 10), M.gold, m.clone().multiply(along([0, y + sign * 0.04, pinakaLimb(y) + 0.01], [0, sign, 0.15])));
  }
}

/**
 * Pinaka, Shiva's bow (Bala Kanda 66–67), held at its middle as the ordinary
 * bow is, near twice its length (2.3 m): deep blue-black, banded in gold,
 * gold finials at its tips, the grip bound in gold wire, strung.
 */
function pinaka(): GroupT {
  const b = new Batch();
  const id = new Matrix4();
  pinakaLimbParts(b, 0, PINAKA.half, true, id);
  pinakaLimbParts(b, 0, -PINAKA.half, true, id);
  b.add(new CylinderGeometry(0.018, 0.018, 0.12, 14), M.gold, new Matrix4().makeTranslation(0, 0, pinakaLimb(0) - 0.004));
  for (const y of [-0.066, 0.066]) b.add(new TorusGeometry(0.022, 0.006, 6, 16).rotateX(Math.PI / 2), M.ruby, new Matrix4().makeTranslation(0, y, pinakaLimb(0) - 0.004));
  const tip = PINAKA.half - 0.02;
  b.add(tubeGeo([[0, -tip, pinakaLimb(tip) - 0.006], [0, 0, PINAKA.string], [0, tip, pinakaLimb(tip) - 0.006]], 0.0028, 8, 6), GUT);
  return b.build();
}

/**
 * Pinaka broken in the middle, as it broke when Rama drew it (Bala Kanda 67):
 * its two halves lying on the ground where they fell, splintered at the
 * break, the string snapped and lying loose.
 */
function pinakaBroken(): GroupT {
  const b = new Batch();
  const rand = rng(67);
  // Each half lies on its side (the bow's plane flat on the ground: its thickness, X, upright), turned apart from the other.
  const lay = (spin: number, dx: number, dz: number) =>
    new Matrix4().makeTranslation(dx, 0.026, dz).multiply(new Matrix4().makeRotationY(spin)).multiply(new Matrix4().makeRotationZ(Math.PI / 2));
  const halves: [number, Matrix4][] = [
    [1, lay(-0.35, -0.05, 0.04)],
    [-1, lay(0.5, 0.12, -0.02)],
  ];
  for (const [side, m] of halves) {
    pinakaLimbParts(b, side * 0.03, side * PINAKA.half, true, m);
    // Splinters at the break: slivers of the limb standing out from its end.
    for (let k = 0; k < 6; k++) {
      const a = rand() * Math.PI * 2;
      const len = 0.05 + rand() * 0.08;
      const sliver = new ConeGeometry(0.005, len, 4);
      sliver.translate(0, -side * len / 2, 0);
      b.add(sliver, PINAKA_LACQUER, m.clone().multiply(new Matrix4().makeTranslation(Math.cos(a) * 0.012, side * 0.03, pinakaLimb(0) + Math.sin(a) * 0.012)));
    }
    // The string's end, loose from the tip.
    const y = side * (PINAKA.half - 0.02);
    b.add(tubeGeo([[0, y, pinakaLimb(y)], [0.05, y * 0.75, pinakaLimb(y) - 0.08], [-0.03, y * 0.45, pinakaLimb(y) - 0.1], [0.02, y * 0.2, pinakaLimb(y) - 0.18]], 0.0028, 24, 5), GUT, m);
  }
  return b.build();
}

/**
 * Pinaka's chest (Bala Kanda 67): the iron chest the bow was kept in, on a
 * low cart of eight solid wheels that five thousand men hauled in before
 * Rama, its pole and hauling ropes in front; gold bands and bosses on it,
 * garlands of marigold hung along its sides and over its open lid, sandal
 * paste on its front; red cloth inside, where the bow lay.
 */
function pinakaChest(): GroupT {
  const { length, width, height, deck } = PINAKA.chest;
  const b = new Batch();
  const hl = length / 2;
  const hw = width / 2;
  /** The axles' height: the wheels' radius and their iron tyres'. */
  const AXLE = 0.232;
  // The cart: a deck on two beams, eight solid wheels, a pole and two ropes forward (+Z is its front, the pole's end).
  b.add(new BoxGeometry(width + 0.3, 0.08, length + 0.2), TEAK, new Matrix4().makeTranslation(0, deck - 0.04, 0));
  for (const x of [-0.32, 0.32]) b.add(new BoxGeometry(0.1, 0.1, length + 0.1), TEAK, new Matrix4().makeTranslation(x, deck - 0.13, 0));
  for (const x of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const z = -hl + 0.3 + (k * (length - 0.6)) / 3;
      const wheel = new CylinderGeometry(0.22, 0.22, 0.1, 28);
      wheel.rotateZ(Math.PI / 2);
      wheel.translate(x * (hw + 0.22), AXLE, z);
      b.add(wheel, TEAK);
      b.add(new TorusGeometry(0.22, 0.012, 6, 28).rotateY(Math.PI / 2).translate(x * (hw + 0.22), AXLE, z), IRON);
      b.add(new TorusGeometry(0.06, 0.02, 6, 16).rotateY(Math.PI / 2).translate(x * (hw + 0.28), AXLE, z), M.gold);
    }
  }
  for (let k = 0; k < 4; k++) {
    const z = -hl + 0.3 + (k * (length - 0.6)) / 3;
    const axle = new CylinderGeometry(0.035, 0.035, width + 0.6, 10);
    axle.rotateZ(Math.PI / 2);
    axle.translate(0, AXLE, z);
    b.add(axle, TEAK);
  }
  b.add(tubeGeo([[0, deck - 0.1, hl], [0, deck - 0.05, hl + 0.6], [0, deck + 0.05, hl + 1.1]], 0.04, 16, 8), TEAK);
  b.add(new CylinderGeometry(0.03, 0.03, 0.8, 10).rotateZ(Math.PI / 2).translate(0, deck + 0.05, hl + 1.1), TEAK);
  for (const x of [-0.38, 0.38]) b.add(tubeGeo([[x, deck + 0.05, hl + 1.1], [x * 1.2, 0.2, hl + 1.9], [x * 1.4, 0.02, hl + 2.6], [x * 1.5, 0.01, hl + 3.2]], 0.014, 24, 6), M.rope);
  // The chest: black iron, gold bands round it, bosses along them; a plinth moulding at its foot.
  const y0 = deck;
  b.add(new BoxGeometry(width + 0.06, 0.06, length + 0.06), IRON, new Matrix4().makeTranslation(0, y0 + 0.03, 0));
  const wall = 0.04;
  b.add(new BoxGeometry(width, 0.04, length), IRON, new Matrix4().makeTranslation(0, y0 + 0.08, 0));
  for (const x of [-1, 1]) b.add(new BoxGeometry(wall, height, length), IRON, new Matrix4().makeTranslation(x * (hw - wall / 2), y0 + height / 2 + 0.06, 0));
  for (const z of [-1, 1]) b.add(new BoxGeometry(width, height, wall), IRON, new Matrix4().makeTranslation(0, y0 + height / 2 + 0.06, z * (hl - wall / 2)));
  // Red cloth lining the inside, where the bow lay.
  b.add(new BoxGeometry(width - 2 * wall - 0.01, 0.03, length - 2 * wall - 0.01), VELVET_RED, new Matrix4().makeTranslation(0, y0 + 0.115, 0));
  const top = y0 + height + 0.06;
  for (let k = 0; k < 5; k++) {
    const z = -hl + 0.2 + (k * (length - 0.4)) / 4;
    for (const x of [-1, 1]) {
      b.add(new BoxGeometry(0.012, height - 0.04, 0.08), M.gold, new Matrix4().makeTranslation(x * (hw + 0.006), y0 + 0.06 + height / 2, z));
      for (const y of [0.2, 0.45]) b.add(new SphereGeometry(0.022, 10, 8), M.gold, new Matrix4().makeTranslation(x * (hw + 0.014), y0 + y, z));
    }
  }
  for (const x of [-1, 1]) b.add(new BoxGeometry(0.014, 0.05, length + 0.02), M.gold, new Matrix4().makeTranslation(x * (hw + 0.007), top - 0.03, 0));
  for (const z of [-1, 1]) b.add(new BoxGeometry(width + 0.02, 0.05, 0.014), M.gold, new Matrix4().makeTranslation(0, top - 0.03, z * (hl + 0.007)));
  // The lid: hinged along the back edge (−X), standing open past upright.
  const lid = new Matrix4().makeTranslation(-hw, top, 0).multiply(new Matrix4().makeRotationZ(1.95));
  b.add(new BoxGeometry(width + 0.04, 0.05, length + 0.04), IRON, lid.clone().multiply(new Matrix4().makeTranslation(hw, 0.025, 0)));
  for (let k = 0; k < 5; k++) {
    const z = -hl + 0.2 + (k * (length - 0.4)) / 4;
    b.add(new BoxGeometry(width + 0.05, 0.012, 0.08), M.gold, lid.clone().multiply(new Matrix4().makeTranslation(hw, 0.056, z)));
  }
  // Sandal paste on its front (+X face): three broad stripes, a red dot.
  for (const dy of [-0.06, 0, 0.06]) b.add(new BoxGeometry(0.004, 0.026, 0.42), M.ash, new Matrix4().makeTranslation(hw + 0.02, y0 + 0.36 + dy, 0));
  b.add(new SphereGeometry(0.03, 10, 8), M.kumkum, new Matrix4().compose(new Vector3(hw + 0.02, y0 + 0.36, 0), new Quaternion(), new Vector3(0.2, 1, 1)));
  // Marigold garlands swagged along both sides, and one over the lid's edge.
  const bloom = new SphereGeometry(0.024, 8, 6);
  const swag = (x: number, y: number, z0: number, z1: number, sag: number) => {
    for (let k = 0; k <= 22; k++) {
      const t = k / 22;
      b.add(bloom, k % 5 === 2 ? M.hibiscus : M.marigold, new Matrix4().makeTranslation(x, y - sag * Math.sin(Math.PI * t), z0 + (z1 - z0) * t));
    }
  };
  for (const x of [-1, 1]) for (let k = 0; k < 4; k++) swag(x * (hw + 0.035), top - 0.06, -hl + 0.2 + (k * (length - 0.4)) / 4, -hl + 0.2 + ((k + 1) * (length - 0.4)) / 4, 0.16);
  return b.build();
}

/**
 * One paduka's outline, in the sole's plane (x across, y along, toes +y): a
 * round heel, a waist under the arch, the ball widest on the big-toe side
 * (−x for the right foot, mirrored by `side`), the toes rounding off.
 */
function padukaOutline(side: 1 | -1, scale = 1): Shape {
  const { length, width } = PADUKA;
  const h = length / 2;
  const w = width / 2;
  // The shape's −y becomes the world's +Z once laid flat (see `flat`).
  const p = (x: number, y: number): [number, number] => [side * x * scale, -y * scale];
  const s = new Shape();
  s.moveTo(...p(0, -h));
  s.bezierCurveTo(...p(w * 0.85, -h), ...p(w * 0.86, -h * 0.55), ...p(w * 0.74, -h * 0.3));
  s.bezierCurveTo(...p(w * 0.66, -h * 0.05), ...p(w * 0.98, h * 0.2), ...p(w * 0.98, h * 0.45));
  s.bezierCurveTo(...p(w * 0.98, h * 0.75), ...p(w * 0.5, h * 0.98), ...p(-w * 0.15, h));
  s.bezierCurveTo(...p(-w * 0.8, h * 1.0), ...p(-w * 1.02, h * 0.7), ...p(-w * 1.0, h * 0.42));
  s.bezierCurveTo(...p(-w * 0.98, h * 0.15), ...p(-w * 0.74, -h * 0.05), ...p(-w * 0.78, -h * 0.3));
  s.bezierCurveTo(...p(-w * 0.86, -h * 0.55), ...p(-w * 0.85, -h), ...p(0, -h));
  return s;
}

/** A flat shape extruded `depth` up from `y0`, lying in the XZ plane, its −y towards +Z. */
function flat(shape: Shape, depth: number, y0: number, bevel = 0): BufferGeometry {
  const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 20 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0 + bevel, 0);
  return g;
}

/**
 * Padukas (Ayodhya Kanda 112): Rama's wooden sandals decked with gold, the
 * pair Bharata carried on his head to Nandigrama and set on the throne to rule
 * in his name. Each a sole of dark wood with a gold plate on it, rubies set in
 * a lotus at the heel and a line up to the toes, a beaded gold rim, and the
 * gold toe knob (*gutti*) gripped between the first two toes.
 */
function paduka(): GroupT {
  const b = new Batch();
  const { length, width, sole, gap } = PADUKA;
  const h = length / 2;
  const bead = new SphereGeometry(0.0042, 8, 6);
  const gem = new SphereGeometry(0.006, 10, 8);
  for (const side of [1, -1] as const) {
    // The right sandal on +X, its big toe inward (−X); the left mirrored.
    const x0 = side * (width / 2 + gap / 2);
    const at = new Matrix4().makeTranslation(x0, 0, 0);
    b.add(flat(padukaOutline(side === 1 ? 1 : -1), sole - 0.006, 0, 0.003), TEAK, at);
    b.add(flat(padukaOutline(side === 1 ? 1 : -1, 0.9), 0.0025, sole - 0.0005), M.gold, at);
    // The beaded rim: gold beads round the plate's edge.
    const rim = padukaOutline(side === 1 ? 1 : -1, 0.95).getSpacedPoints(54);
    for (const q of rim.slice(0, -1)) b.add(bead, M.gold, new Matrix4().makeTranslation(x0 + q.x, sole + 0.0025, -q.y));
    // Rubies: a lotus of six round one at the heel, a line of five up the middle to the ball.
    const heel = -h * 0.55;
    b.add(gem, M.ruby, new Matrix4().makeTranslation(x0, sole + 0.003, heel));
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      b.add(gem, M.ruby, new Matrix4().compose(new Vector3(x0 + Math.cos(a) * 0.017, sole + 0.0025, heel + Math.sin(a) * 0.017), new Quaternion(), new Vector3(0.8, 0.6, 0.8)));
    }
    for (let k = 1; k <= 5; k++) b.add(bead, M.pearl, new Matrix4().makeTranslation(x0, sole + 0.003, heel + k * 0.033));
    // The toe knob, between the big toe and the next: a gold stem and a lotus bud on it.
    const kx = x0 - side * width * 0.16;
    const kz = h * 0.66;
    b.add(new CylinderGeometry(0.0055, 0.008, 0.036, 12), M.gold, new Matrix4().makeTranslation(kx, sole + 0.018, kz));
    const bud = new SphereGeometry(0.013, 14, 10);
    bud.scale(1, 1.15, 1);
    b.add(bud, M.gold, new Matrix4().makeTranslation(kx, sole + 0.045, kz));
    b.add(new ConeGeometry(0.006, 0.014, 10), M.gold, new Matrix4().makeTranslation(kx, sole + 0.062, kz));
    b.add(new TorusGeometry(0.0085, 0.0022, 6, 14).rotateX(Math.PI / 2), M.ruby, new Matrix4().makeTranslation(kx, sole + 0.036, kz));
  }
  return b.build();
}

/** A boat's hull, painted by height: tar below the waterline, the wood's own brown, a red ochre band under the gunwale. */
const HULL = Object.assign(new MeshStandardMaterial({ color: '#ffffff', roughness: 0.78, vertexColors: true }), { name: 'boat hull' });
/** Weathered boat timber: floorboards, thwarts, oars. */
const BOAT_WOOD = Object.assign(mat('#6b4a2e', 0.85), { name: 'boat timber' });

/** The hull's lines, u along it from the stern (−1) to the prow (+1). */
const naukaLines = {
  /** Half its beam at the gunwale. */
  half: (u: number) => (NAUKA.beam / 2) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.4)), 0.55),
  /** The keel's height: flat amidships, rising towards each end. */
  keel: (u: number) => 0.34 * Math.pow(Math.max(0, (Math.abs(u) - 0.5) / 0.5), 2),
  /** The gunwale's height: sweeping up to the stem heads. */
  sheer: (u: number) =>
    NAUKA.depth +
    (u > 0 ? (NAUKA.prow - NAUKA.depth) * Math.pow(Math.max(0, (u - 0.55) / 0.45), 2.2) : (NAUKA.stern - NAUKA.depth) * Math.pow(Math.max(0, (-u - 0.6) / 0.4), 2.2)),
};

/**
 * A point on the hull's section at u, v from the keel's middle (0) round the
 * bilge to the gunwale (±1): a flat bottom, a round turn of the bilge, the
 * sides rising to the sheer; `inset` moves it in by the planking's thickness.
 */
function naukaPoint(u: number, v: number, inset = 0): Vector3 {
  const b = Math.max(0, naukaLines.half(u) - inset);
  const yb = naukaLines.keel(u) + inset;
  const ys = naukaLines.sheer(u);
  const a = Math.abs(v);
  const flatPart = 0.35;
  let x: number;
  let y: number;
  if (a < flatPart) {
    x = 0.7 * b * (a / flatPart);
    y = yb;
  } else {
    const t = ((a - flatPart) / (1 - flatPart)) * (Math.PI / 2);
    x = b * (0.7 + 0.3 * Math.sin(t));
    y = yb + (ys - yb) * (1 - Math.cos(t));
  }
  return new Vector3(Math.sign(v) * x, y, (u * NAUKA.length) / 2);
}

/** The hull's skin as a grid, its faces turned outward (or inward, for the inside). */
function naukaSkin(inset: number, outward: boolean, paint: (y: number, u: number) => Color | null): BufferGeometry {
  const nu = 72;
  const nv = 64;
  const pos: number[] = [];
  const col: number[] = [];
  for (let i = 0; i <= nu; i++) {
    const s = -1 + (2 * i) / nu;
    const u = Math.sin((s * Math.PI) / 2);
    for (let j = 0; j <= nv; j++) {
      // Rows closer together towards the gunwales, where the paint's bands are.
      const sv = -1 + (2 * j) / nv;
      const p = naukaPoint(u, Math.sign(sv) * (1 - Math.pow(1 - Math.abs(sv), 1.6)), inset);
      pos.push(p.x, p.y, p.z);
      const c = paint(p.y, u) ?? new Color('#ffffff');
      col.push(c.r, c.g, c.b);
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j;
      const b = a + nv + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Which way the faces turned: the normal at the +X gunwale amidships.
  const k = (nu / 2) * (nv + 1) + nv;
  const facesOut = g.getAttribute('normal').getX(k) > 0;
  if (facesOut !== outward) {
    for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2]!, idx[t + 1]!];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  return g;
}

/**
 * A wooden river boat (*nauka*), Guha's boat in which Rama, Sita and
 * Lakshmana crossed the Ganga (Ayodhya Kanda 52): 6.4 m, planked, tarred below
 * the waterline, a red ochre band under its gunwale, its prow sweeping up to a
 * curled stem head, floorboards, four thwarts, two oars shipped across them and
 * a steering oar at the stern. Resting on the shore its keel is on the ground;
 * *Float it on the water* sets it afloat at a set's water.
 */
function nauka(): GroupT {
  const b = new Batch();
  const tar = new Color('#1d1813');
  const wood = new Color('#7a5434');
  const ochre = new Color('#9c3b22');
  const pale = new Color('#d8c9a0');
  const paint = (y: number, u: number) => {
    const sheer = naukaLines.sheer(u);
    if (y < NAUKA.waterline + 0.03) return tar;
    if (y > sheer - 0.1) return ochre;
    if (y > sheer - 0.13) return pale;
    return wood;
  };
  b.add(naukaSkin(0, true, paint), HULL);
  b.add(naukaSkin(0.03, false, (y) => (y < NAUKA.floor ? new Color('#3a2a1c') : wood)), HULL);
  // The gunwales: a rail along each side's top, covering the planking's edge.
  for (const side of [-1, 1]) {
    const rail: [number, number, number][] = [];
    for (let i = 0; i <= 40; i++) {
      const u = -0.985 + (1.97 * i) / 40;
      const p = naukaPoint(u, side, 0.015);
      rail.push([p.x, p.y + 0.006, p.z]);
    }
    b.add(tubeGeo(rail, 0.026, 120, 8), BOAT_WOOD);
    // Strakes: the planks' edges standing proud along the outside.
    for (const v of [0.56, 0.74, 0.88]) {
      const line: [number, number, number][] = [];
      for (let i = 0; i <= 40; i++) {
        const u = -0.97 + (1.94 * i) / 40;
        const p = naukaPoint(u, side * v, -0.004);
        line.push([p.x, p.y, p.z]);
      }
      b.add(tubeGeo(line, 0.007, 120, 5), BOAT_WOOD);
    }
  }
  // The stem heads: the prow curling forward and over, the stern post plainer.
  const stemTop = (u: number) => naukaPoint(u, 0, 0).setY(naukaLines.sheer(u));
  const prow = stemTop(1);
  b.add(tubeGeo([[0, prow.y - 0.5, prow.z - 0.08], [0, prow.y - 0.15, prow.z], [0, prow.y + 0.08, prow.z + 0.06], [0, prow.y + 0.16, prow.z - 0.02], [0, prow.y + 0.1, prow.z - 0.1], [0, prow.y + 0.03, prow.z - 0.06]], 0.045, 40, 10), BOAT_WOOD);
  b.add(new SphereGeometry(0.03, 10, 8), M.gold, new Matrix4().makeTranslation(0, prow.y + 0.03, prow.z - 0.06));
  const stern = stemTop(-1);
  b.add(tubeGeo([[0, stern.y - 0.4, stern.z + 0.06], [0, stern.y, stern.z], [0, stern.y + 0.12, stern.z - 0.05]], 0.04, 24, 10), BOAT_WOOD);
  // A painted eye on each bow, for the boat to see its way.
  for (const side of [-1, 1]) {
    const u = 0.82;
    const p = naukaPoint(u, side * 0.93, -0.004);
    const n = naukaPoint(u, side * 0.93, -0.03).sub(p).normalize();
    const eye = new Matrix4().compose(p, new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), n.negate()), new Vector3(1.6, 1, 1));
    b.add(new CircleGeometry(0.05, 20), M.pearl, eye);
    b.add(new CircleGeometry(0.024, 16).translate(0.006, 0, 0.002), IRON, eye);
  }
  // The floorboards: planks laid across the ribs, where the bottom is below them.
  const deck: Vector3[] = [];
  const halfAt = (u: number) => {
    // The inside's half-width at the floor's height.
    let x = 0;
    for (let j = 0; j <= 40; j++) {
      const p = naukaPoint(u, j / 40, 0.03);
      if (p.y <= NAUKA.floor) x = p.x;
    }
    return x - 0.01;
  };
  const uEnds = [-0.78, 0.8];
  for (let i = 0; i <= 24; i++) {
    const u = uEnds[0]! + ((uEnds[1]! - uEnds[0]!) * i) / 24;
    deck.push(new Vector3(halfAt(u), 0, (u * NAUKA.length) / 2));
  }
  const outline = new Shape();
  deck.forEach((p, i) => (i ? outline.lineTo(p.x, -p.z) : outline.moveTo(p.x, -p.z)));
  for (let i = deck.length - 1; i >= 0; i--) outline.lineTo(-deck[i]!.x, -deck[i]!.z);
  b.add(flat(outline, 0.025, NAUKA.floor - 0.025), BOAT_WOOD);
  // The planks' seams across the floor.
  const zs = deck.map((p) => p.z);
  for (let z = Math.min(...zs) + 0.2; z < Math.max(...zs) - 0.1; z += 0.2) {
    const u = (2 * z) / NAUKA.length;
    const w = 2 * halfAt(u) - 0.02;
    if (w > 0.05) b.add(new BoxGeometry(w, 0.001, 0.008), IRON, new Matrix4().makeTranslation(0, NAUKA.floor + 0.0005, z));
  }
  // The ribs inside, rising from the floor to the gunwale.
  for (let i = -6; i <= 6; i++) {
    const u = i * 0.12;
    const rib: [number, number, number][] = [];
    for (let j = -10; j <= 10; j++) {
      const p = naukaPoint(u, j / 10, 0.04);
      if (p.y >= NAUKA.floor - 0.01) rib.push([p.x, p.y, p.z]);
    }
    if (rib.length > 3) {
      const mid = rib.findIndex((p, k) => k > 0 && Math.sign(p[0]) !== Math.sign(rib[k - 1]![0]));
      for (const part of mid > 0 ? [rib.slice(0, mid), rib.slice(mid)] : [rib]) if (part.length > 1) b.add(tubeGeo(part, 0.016, 16, 5), BOAT_WOOD);
    }
  }
  // The thwarts across it, resting on the sides.
  for (const z of NAUKA.thwarts) {
    const u = (2 * z) / NAUKA.length;
    let x = 0;
    for (let j = 0; j <= 40; j++) {
      const p = naukaPoint(u, j / 40, 0.03);
      if (p.y <= NAUKA.thwart) x = p.x;
    }
    b.add(new BoxGeometry(2 * x + 0.02, 0.04, 0.22), BOAT_WOOD, new Matrix4().makeTranslation(0, NAUKA.thwart, z));
  }
  // Two oars shipped along the sides, resting on the thwarts, clear of where a figure stands.
  for (const [x, handle, tip] of [[0.4, 0.75, -2.15], [-0.4, -0.75, 2.15]] as const) {
    const y = NAUKA.thwart + 0.042;
    const loomEnd = tip + Math.sign(handle - tip) * 0.5;
    b.add(tubeGeo([[x, y, handle], [x, y, loomEnd]], 0.024, 2, 10), BOAT_WOOD);
    const blade = new BoxGeometry(0.16, 0.016, 0.58);
    blade.translate(x, y, tip + Math.sign(handle - tip) * 0.24);
    b.add(blade, BOAT_WOOD);
  }
  // The steering oar: lashed to a post at the stern's quarter, its blade trailing behind, down to the keel's level.
  const post = naukaPoint(-0.86, 1, 0.02);
  b.add(new CylinderGeometry(0.03, 0.035, 0.34, 10), BOAT_WOOD, new Matrix4().makeTranslation(post.x, post.y + 0.12, post.z));
  const from = new Vector3(post.x - 0.1, post.y + 0.32, post.z + 0.9);
  const to = new Vector3(post.x + 0.08, 0.08, post.z - 1.35);
  const dir = to.clone().sub(from);
  const loom = new CylinderGeometry(0.03, 0.034, dir.length(), 10);
  const mid = from.clone().add(to).multiplyScalar(0.5);
  b.add(loom, BOAT_WOOD, along([mid.x, mid.y, mid.z], [dir.x, dir.y, dir.z]));
  const blade = new BoxGeometry(0.03, 0.62, 0.26);
  b.add(blade, BOAT_WOOD, along([to.x - dir.x * 0.08, to.y + 0.02 - dir.y * 0.08, to.z - dir.z * 0.08], [dir.x, dir.y, dir.z]));
  b.add(new TorusGeometry(0.05, 0.012, 6, 14).rotateX(Math.PI / 2), M.rope, new Matrix4().makeTranslation(post.x, post.y + 0.24, post.z));
  return b.build();
}

/** Fired clay: a diya. */
const TERRACOTTA = Object.assign(mat('#a5532e', 0.9), { name: 'terracotta' });
/** Lamp oil (ghee), dark and glossy. */
const OIL = Object.assign(mat('#6e4510', 0.15, 0), { name: 'lamp oil' });
/** A cotton wick. */
const WICK = Object.assign(mat('#efe6d2', 0.95), { name: 'wick' });
/** Polished brass: a standing lamp. */
const BRASS = Object.assign(mat('#c09438', 0.3, 1), { name: 'brass' });
/** A flame: its body and its hotter core, glowing in their own light. */
const FLAME = Object.assign(new MeshStandardMaterial({ color: '#000000', emissive: '#ff6d0a', emissiveIntensity: 1.5, roughness: 1, transparent: true, opacity: 0.9, depthWrite: false }), { name: 'flame' });
const FLAME_CORE = Object.assign(new MeshStandardMaterial({ color: '#000000', emissive: '#ffc94a', emissiveIntensity: 1.8, roughness: 1 }), { name: 'flame core' });
/** The glow round a flame: brightest face-on to the eye, fading to its rim, added to what is behind it (left out of model exports). */
const GLOW = Object.assign(
  new ShaderMaterial({
    uniforms: { uColour: { value: new Color('#ffab4a') }, uStrength: { value: 0.55 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uColour; uniform float uStrength; varying vec3 vN; varying vec3 vV; void main() { float f = pow(max(dot(normalize(vN), normalize(vV)), 0.0), 2.5) * uStrength; gl_FragColor = vec4(uColour * f, f); }',
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  }),
  { name: 'flame glow' },
);

for (const m of [FLAME, FLAME_CORE, GLOW]) m.userData.akritiGlows = true;

/** A flame standing at `at`, `h` tall: a teardrop, its core, the glow round it. */
export function flame(b: Batch, at: [number, number, number], h: number): void {
  const drop = (s: number): P2[] => [[0, 0], [0.16 * s, 0.05 * s], [0.26 * s, 0.2 * s], [0.24 * s, 0.42 * s], [0.14 * s, 0.7 * s], [0.04 * s, 0.93 * s], [0, s]];
  const m = new Matrix4().makeTranslation(...at);
  b.add(lathe(drop(h), 14), FLAME, m);
  b.add(lathe(drop(h * 0.5), 10), FLAME_CORE, m.clone().multiply(new Matrix4().makeTranslation(0, h * 0.04, 0)));
  b.add(new SphereGeometry(h * 1.6, 14, 10), GLOW, m.clone().multiply(new Matrix4().makeTranslation(0, h * 0.45, 0)));
}

/** A lamp's group with its light, the flame's warm glow, set for the scene to add. */
function lit(group: GroupT, lights: ItemLight[]): GroupT {
  group.userData.akritiLights = lights;
  return group;
}

/**
 * A clay diya: a small fired bowl pinched to a spout at its front (+Z), ghee
 * in it, a cotton wick laid in the spout and lit. Held on the palm (for an
 * aarti) or set down.
 */
function dipa(): GroupT {
  const b = new Batch();
  const { radius: R, spout, height: H } = DIPA;
  const bowl = lathe([[0, 0], [R * 0.55, 0], [R * 0.82, H * 0.25], [R, H * 0.8], [R * 1.02, H], [R * 0.9, H * 0.98], [R * 0.78, H * 0.6], [R * 0.4, H * 0.3], [0, H * 0.28]], 48);
  // The spout: the rim drawn out towards +Z, narrowing to a lip, a little raised.
  const pos = bowl.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 1e-6) continue;
    const a = Math.atan2(x, z);
    const bump = Math.exp(-Math.pow(a / 0.42, 2)) * Math.pow(r / R, 2);
    const k = 1 + (spout / R) * bump;
    pos.setXYZ(i, x * k * (1 - 0.35 * bump), pos.getY(i) + 0.004 * bump, z * k);
  }
  bowl.computeVertexNormals();
  b.add(bowl, TERRACOTTA);
  b.add(disc(R * 0.78, H * 0.62, 40), OIL);
  const tip: [number, number, number] = [0, H + 0.006, R + spout * 0.85];
  b.add(tubeGeo([[0, H * 0.6, R * 0.1], [0, H * 0.66, R * 0.75], [0, H * 0.9, R + spout * 0.5], tip], 0.0028, 16, 6), WICK);
  flame(b, [tip[0], tip[1] + 0.001, tip[2]], 0.036);
  return lit(b.build(), [{ at: [tip[0], tip[1] + 0.03, tip[2]], colour: '#ffad5a', ...DIPA.light }]);
}

/**
 * A tall brass standing lamp (*kuthuvilakku*), as lit before a shrine or at a
 * court: a broad stepped foot, a stem of knops and rings, a wide oil bowl with
 * five wicks round its rim, each alight, a smaller tier above and a swan
 * (*annam*) on its top.
 */
function vilakku(): GroupT {
  const b = new Batch();
  const { bowl: by, radius: br, foot, top } = VILAKKU;
  // Foot, stem and bowl as one turned profile: the foot's steps, the knops up the stem, the bowl's flare.
  const knop = (y: number, r: number, h: number): P2[] => [[0.028, y - h / 2], [r * 0.8, y - h * 0.3], [r, y], [r * 0.8, y + h * 0.3], [0.028, y + h / 2]];
  const profile: P2[] = [
    [0, 0], [foot, 0], [foot, 0.025], [foot * 0.9, 0.035], [foot * 0.88, 0.06], [foot * 0.7, 0.08], [foot * 0.62, 0.11], [foot * 0.4, 0.14], [0.06, 0.18], [0.04, 0.22],
    ...knop(0.29, 0.06, 0.08), [0.026, 0.4], ...knop(0.5, 0.045, 0.06), [0.024, 0.62], ...knop(0.72, 0.065, 0.1), [0.025, 0.84], [0.04, 0.9], [0.06, 0.94],
    [br * 0.6, by - 0.05], [br * 0.9, by - 0.025], [br, by], [br * 0.97, by + 0.006], [br * 0.86, by - 0.01], [br * 0.5, by - 0.035], [0.03, by - 0.04],
    [0.022, by + 0.08], ...knop(by + 0.14, 0.04, 0.06), [0.02, by + 0.2], [0.05, by + 0.23], [0.075, by + 0.25], [0.078, by + 0.26], [0.06, by + 0.26], [0.02, by + 0.27],
    [0.02, top - 0.1], [0.04, top - 0.08], [0.0, top - 0.08],
  ];
  b.add(lathe(profile, 48), BRASS);
  b.add(disc(br * 0.85, by - 0.014, 48), OIL);
  // The swan on its top: body, the neck curving up and forward, the head, the tail swept up.
  const sy = top - 0.08;
  const body = new SphereGeometry(0.045, 16, 12);
  body.scale(0.8, 0.7, 1.2);
  b.add(body, BRASS, new Matrix4().makeTranslation(0, sy + 0.03, 0));
  b.add(tubeGeo([[0, sy + 0.04, 0.04], [0, sy + 0.08, 0.06], [0, sy + 0.11, 0.045], [0, sy + 0.13, 0.055]], 0.011, 16, 8), BRASS);
  b.add(new SphereGeometry(0.016, 12, 10), BRASS, new Matrix4().makeTranslation(0, sy + 0.135, 0.058));
  b.add(new ConeGeometry(0.006, 0.025, 8), BRASS, along([0, sy + 0.132, 0.078], [0, -0.2, 1]));
  b.add(tubeGeo([[0, sy + 0.04, -0.04], [0, sy + 0.07, -0.07], [0, sy + 0.1, -0.075]], 0.012, 12, 8), BRASS);
  // Five wicks round the rim, each in its notch, each alight.
  const lights: ItemLight[] = [{ at: [0, by + 0.12, 0], colour: '#ffad5a', ...VILAKKU.light }];
  for (let k = 0; k < VILAKKU.wicks; k++) {
    const a = (k / VILAKKU.wicks) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const tip: [number, number, number] = [s * (br - 0.004), by + 0.012, c * (br - 0.004)];
    b.add(tubeGeo([[s * br * 0.55, by - 0.02, c * br * 0.55], [s * br * 0.85, by - 0.008, c * br * 0.85], tip], 0.003, 10, 6), WICK);
    flame(b, tip, 0.045);
  }
  return lit(b.build(), lights);
}

export const PROP_BUILDERS: Record<string, () => GroupT> = {
  plinth,
  padmapitha,
  simhasana,
  ratha,
  sharashayya,
  spring,
  pinaka,
  'pinaka-broken': pinakaBroken,
  'pinaka-chest': pinakaChest,
  paduka,
  nauka,
  dipa,
  vilakku,
};
