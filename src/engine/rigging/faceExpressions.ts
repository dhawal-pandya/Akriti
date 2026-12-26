import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Matrix3, Matrix4, Vector3, type SkinnedMesh } from 'three';
import type { RigBinding } from './rigBinding';
import { addFeatureMorphs } from './faceFeatures';

/**
 * Face expressions (Roadmap 2, Phase 9). The bundled bodies have no face
 * shapes, so they are made here, once per body, as morph targets: the face
 * is measured at rest (the eyeballs give the eyes, the brow mesh the brows,
 * the profile down the middle of the face the nose and mouth), and each
 * expression is a set of smooth pushes around those points, plus the
 * eyelids turning over the eyeball. Like the body's shape morphs they are
 * added to the shared geometry and blended on the GPU, so poses, extra arms
 * and exports all follow.
 *
 * Strength is calibrated so that about 50% is the expression as it is
 * usually shown and 100% is pushed to the extreme. The eyelids turn, so a
 * straight blend from rest to full would cut through the eyeball halfway:
 * each expression is stored in FACE_STEPS steps (exact at 25, 50, 75 and
 * 100%), blended one after another.
 *
 * - serene: the eyes lowered (closed at 100%), a faint smile, as many
 *   murtis are made;
 * - smile: the mouth's corners up and back, the cheeks lifted, a slight
 *   narrowing of the eyes;
 * - fierce (raudra): the inner brows drawn down and together, the eyes wide,
 *   the nostrils flared, the mouth's corners pulled down.
 */
export const FACE_EXPRESSIONS = ['serene', 'smile', 'fierce'] as const;
export type FaceExpressionId = (typeof FACE_EXPRESSIONS)[number];
const PREFIX = 'akriti:face-';
/** Steps per expression (see above). */
export const FACE_STEPS = 4;
/** The morph name of one step of an expression (1-based). */
export const faceMorphName = (e: FaceExpressionId, step: number) => `${PREFIX}${e}-${step}`;

type V3 = [number, number, number];

/** Where the face's features are, in figure space at rest (metres; +X the figure's left, +Y up, +Z forward). */
export interface FaceLandmarks {
  /** Eyeball centres and radius. */
  eye: { L: V3; R: V3; radius: number };
  /** Inner and outer ends of each brow. */
  brow: { innerL: V3; outerL: V3; innerR: V3; outerR: V3 };
  noseTip: V3;
  /** The line between the lips, on the middle of the face. */
  mouth: V3;
  corner: { L: V3; R: V3 };
}

/** Vertices of a mesh in figure space at rest. */
function figurePositions(mesh: SkinnedMesh, toFigure: Matrix4): Float32Array {
  const pos = mesh.geometry.getAttribute('position');
  const M = new Matrix4().multiplyMatrices(toFigure, mesh.matrixWorld);
  const out = new Float32Array(pos.count * 3);
  const p = new Vector3();
  for (let i = 0; i < pos.count; i++) p.fromBufferAttribute(pos, i).applyMatrix4(M).toArray(out, i * 3);
  return out;
}

/** Each vertex's skin weight on the head bone. */
function headWeights(mesh: SkinnedMesh, binding: RigBinding): Float32Array {
  const geo = mesh.geometry;
  const si = geo.getAttribute('skinIndex');
  const sw = geo.getAttribute('skinWeight');
  const out = new Float32Array(geo.getAttribute('position').count);
  if (!si || !sw) return out.fill(1);
  const head = binding.bones.get('head');
  const headIndex = mesh.skeleton.bones.findIndex((b) => b === head);
  for (let i = 0; i < out.length; i++)
    for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === headIndex) out[i]! += sw.getComponent(i, k);
  return out;
}

/** Measures the face (at rest). Null when the body has no eyeballs to measure from. */
export function measureFace(body: Float32Array, head: Float32Array, eyes: Float32Array | null, brows: Float32Array | null): FaceLandmarks | null {
  if (!eyes || eyes.length < 6) return null;
  // Eyes: the two eyeballs, on either side of the middle.
  const box = (side: 1 | -1) => {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < eyes.length; i += 3) {
      if (Math.sign(eyes[i]!) !== side) continue;
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k]!, eyes[i + k]!);
        hi[k] = Math.max(hi[k]!, eyes[i + k]!);
      }
    }
    return { centre: [0, 1, 2].map((k) => (lo[k]! + hi[k]!) / 2) as V3, radius: (hi[1]! - lo[1]!) / 2 };
  };
  const eL = box(1);
  const eR = box(-1);
  const radius = (eL.radius + eR.radius) / 2;
  const eyeY = (eL.centre[1] + eR.centre[1]) / 2;
  const eyeZ = (eL.centre[2] + eR.centre[2]) / 2;
  const eyeX = (eL.centre[0] - eR.centre[0]) / 2;

  // Brows: the ends of the brow mesh on each side; else placed from the eyes.
  const browEnds = (side: 1 | -1): [V3, V3] => {
    let inner: V3 | null = null;
    let outer: V3 | null = null;
    if (brows)
      for (let i = 0; i < brows.length; i += 3) {
        const x = brows[i]! * side;
        if (x <= 0) continue;
        const p: V3 = [brows[i]!, brows[i + 1]!, brows[i + 2]!];
        if (!inner || x < inner[0] * side) inner = p;
        if (!outer || x > outer[0] * side) outer = p;
      }
    return [
      inner ?? [side * (eyeX - 0.014), eyeY + 0.016, eyeZ + 0.012],
      outer ?? [side * (eyeX + 0.02), eyeY + 0.014, eyeZ - 0.004],
    ];
  };
  const [innerL, outerL] = browEnds(1);
  const [innerR, outerR] = browEnds(-1);

  // The profile down the middle of the face: the nose tip is its most forward
  // point below the eyes; the line between the lips is the deepest point
  // between the two lips, below it.
  const mid: V3[] = [];
  for (let i = 0; i < body.length; i += 3) {
    if (head[i / 3]! < 0.5 || Math.abs(body[i]!) > 0.0025) continue;
    const y = body[i + 1]!;
    if (y > eyeY - 0.015 || y < eyeY - 0.12 || body[i + 2]! < eyeZ - 0.01) continue;
    mid.push([body[i]!, y, body[i + 2]!]);
  }
  if (mid.length < 4) return null;
  const noseTip = mid.filter((p) => p[1] > eyeY - 0.07).reduce((a, b) => (b[2] > a[2] ? b : a));
  // The lips: the two forward bulges below the nose; the mouth is the deepest point between them.
  const below = mid.filter((p) => p[1] < noseTip[1] - 0.012 && p[1] > noseTip[1] - 0.06).sort((a, b) => b[1] - a[1]);
  let mouth = below[Math.floor(below.length / 2)] ?? noseTip;
  if (below.length >= 3) {
    // The highest forward point (upper lip), then the deepest point under it before the profile comes forward again.
    let top = 0;
    for (let i = 1; i < below.length && below[i]![1] > noseTip[1] - 0.035; i++) if (below[i]![2] > below[top]![2]) top = i;
    let deep = Math.min(top + 1, below.length - 1);
    for (let i = deep; i < below.length && below[i]![1] > below[top]![1] - 0.022; i++) if (below[i]![2] < below[deep]![2]) deep = i;
    mouth = below[deep]!;
  }

  // The mouth's corners: at the mouth's height, about under the inner edge of each iris.
  const corner = (side: 1 | -1): V3 => {
    const want = [side * eyeX * 0.78, mouth[1]];
    let best: V3 | null = null;
    let bestD = Infinity;
    for (let i = 0; i < body.length; i += 3) {
      if (head[i / 3]! < 0.5 || body[i + 2]! < mouth[2] - 0.035) continue;
      const d = Math.hypot(body[i]! - want[0]!, body[i + 1]! - want[1]!);
      // Of the points near that spot, the outermost surface (largest z).
      const score = d + Math.max(0, mouth[2] - body[i + 2]!) * 0.2;
      if (score < bestD) {
        bestD = score;
        best = [body[i]!, body[i + 1]!, body[i + 2]!];
      }
    }
    return best ?? [want[0]!, want[1]!, mouth[2] - 0.012];
  };

  return { eye: { L: eL.centre, R: eR.centre, radius }, brow: { innerL, outerL, innerR, outerR }, noseTip, mouth, corner: { L: corner(1), R: corner(-1) } };
}

/** A smooth push: full at `at`, fading over `r` metres. */
interface Push {
  at: V3;
  r: number;
  d: V3;
}

/** An eyelid turning over its eyeball (degrees; + closes the upper lid / raises the lower one). */
interface Lid {
  upper: number;
  lower: number;
}

interface ExpressionDef {
  /** The pushes as first tuned (about 40% on the strength scale)… */
  pushes: (f: FaceLandmarks) => Push[];
  /** …times this at 100%. */
  scale: number;
  /** The eyelids at 100%. */
  lids: Lid;
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mirror = (d: V3, side: 1 | -1): V3 => [d[0] * side, d[1], d[2]];

function smilePushes(f: FaceLandmarks, k: number): Push[] {
  const out: Push[] = [];
  for (const side of [1, -1] as const) {
    const corner = side === 1 ? f.corner.L : f.corner.R;
    const eye = side === 1 ? f.eye.L : f.eye.R;
    out.push({ at: corner, r: 0.014, d: mirror([0.0036 * k, 0.0058 * k, -0.0028 * k], side) });
    // The cheek lifts under the eye.
    out.push({ at: add([eye[0], eye[1] - 0.032, eye[2] + 0.004], [0, 0, 0]), r: 0.02, d: mirror([0.0008 * k, 0.0032 * k, 0.0018 * k], side) });
  }
  out.push({ at: add(f.mouth, [0, 0.003, 0]), r: 0.009, d: [0, 0.0007 * k, -0.0004 * k] });
  return out;
}

const EXPRESSIONS: Record<FaceExpressionId, ExpressionDef> = {
  serene: {
    pushes: (f) => [
      ...smilePushes(f, 0.35),
      // The brows at ease, a little raised.
      ...(['L', 'R'] as const).flatMap((s) => [
        { at: f.brow[`inner${s}`], r: 0.014, d: [0, 0.0008, 0] as V3 },
        { at: f.brow[`outer${s}`], r: 0.014, d: [0, 0.0005, 0] as V3 },
      ]),
    ],
    scale: 2.5,
    lids: { upper: 56, lower: 7 },
  },
  smile: { pushes: (f) => smilePushes(f, 1), scale: 2.6, lids: { upper: 10, lower: 16 } },
  fierce: {
    pushes: (f) => {
      const out: Push[] = [];
      for (const side of [1, -1] as const) {
        const s = side === 1 ? 'L' : 'R';
        out.push({ at: f.brow[`inner${s}`], r: 0.014, d: mirror([-0.003, -0.0055, 0.0016], side) });
        out.push({ at: f.brow[`outer${s}`], r: 0.014, d: mirror([0, 0.0022, 0], side) });
        // The mouth's corners drawn down; the nostrils flared.
        out.push({ at: f.corner[s], r: 0.013, d: mirror([0.001, -0.0048, 0.0004], side) });
        out.push({ at: [side * 0.016, f.noseTip[1] - 0.008, f.noseTip[2] - 0.012], r: 0.008, d: mirror([0.0016, 0.0008, 0], side) });
      }
      // The lower lip pushed out and down a little.
      out.push({ at: add(f.mouth, [0, -0.006, 0]), r: 0.01, d: [0, -0.0012, 0.0012] });
      return out;
    },
    scale: 2.4,
    lids: { upper: -28, lower: -11 },
  },
};

/**
 * Figure-space displacements (metres) of every vertex for an expression at a
 * strength (0–1; 1 is the extreme). Nothing that starts outside an eyeball
 * ends up inside it (or closer to it than it started, within 0.6 mm).
 */
export function expressionDisplacements(
  expression: FaceExpressionId,
  f: FaceLandmarks,
  positions: Float32Array,
  head: Float32Array,
  withLids: boolean,
  amount = 1,
): Float32Array {
  const def = EXPRESSIONS[expression];
  const pushes = def.pushes(f);
  const k = def.scale * amount;
  const count = positions.length / 3;
  const out = new Float32Array(count * 3);
  const p = new Vector3();
  const q = new Vector3();
  const c = new Vector3();
  const rel = new Vector3();
  const axis = new Vector3(1, 0, 0);
  const eyes = [new Vector3(...f.eye.L), new Vector3(...f.eye.R)];
  const clearance = f.eye.radius + 0.0006;
  for (let i = 0; i < count; i++) {
    const h = head[i]!;
    if (h <= 0.01) continue;
    p.fromArray(positions, i * 3);
    let dx = 0;
    let dy = 0;
    let dz = 0;
    for (const push of pushes) {
      const d2 = (p.x - push.at[0]) ** 2 + (p.y - push.at[1]) ** 2 + (p.z - push.at[2]) ** 2;
      const w = Math.exp(-d2 / (push.r * push.r));
      if (w < 1e-3) continue;
      dx += push.d[0] * w * k;
      dy += push.d[1] * w * k;
      dz += push.d[2] * w * k;
    }
    if (withLids) {
      for (const centre of eyes) {
        rel.copy(p).sub(centre);
        const dist = rel.length();
        // The lids: skin over the front of the eyeball, out to a few millimetres beyond it.
        if (dist > f.eye.radius + 0.009 || rel.z < -f.eye.radius * 0.2 || Math.abs(rel.x) > f.eye.radius * 1.6) continue;
        const upper = rel.y >= 0;
        const angle = (upper ? def.lids.upper : -def.lids.lower) * amount * (Math.PI / 180);
        if (!angle) continue;
        // Most at the lid's edge (on the eyeball), less further out; none past the corners of the eye.
        const edge = Math.exp(-(((dist - f.eye.radius) / 0.0045) ** 2));
        const across = Math.max(0, 1 - (Math.abs(rel.x) / (f.eye.radius * 1.5)) ** 2);
        const t = angle * edge * across;
        if (Math.abs(t) < 1e-4) continue;
        // About the eye's left-right axis: + turns the front of the lid down.
        const moved = rel.clone().applyAxisAngle(axis, t);
        dx += moved.x - rel.x;
        dy += moved.y - rel.y;
        dz += moved.z - rel.z;
      }
    }
    dx *= h;
    dy *= h;
    dz *= h;
    // Keep clear of the eyeballs, whatever moved the point.
    q.set(p.x + dx, p.y + dy, p.z + dz);
    for (const centre of eyes) {
      const before = p.distanceTo(centre);
      const floor = Math.min(before, clearance);
      c.copy(q).sub(centre);
      if (before < f.eye.radius * 0.98 || c.z < -f.eye.radius * 0.5 || c.length() >= floor) continue;
      q.copy(centre).add(c.setLength(floor));
    }
    out[i * 3] = q.x - p.x;
    out[i * 3 + 1] = q.y - p.y;
    out[i * 3 + 2] = q.z - p.z;
  }
  return out;
}

/**
 * Adds the expression morphs to the body and its brows (once per geometry;
 * the eyeballs do not change). Returns the landmarks, or null when the face
 * could not be measured (no expressions then).
 */
export function addFaceMorphs(body: SkinnedMesh, brows: SkinnedMesh | null, eyes: SkinnedMesh | null, binding: RigBinding, toFigure: Matrix4): FaceLandmarks | null {
  const geo = body.geometry;
  if (geo.userData.akritiFace !== undefined) {
    body.updateMorphTargets();
    brows?.updateMorphTargets();
    return geo.userData.akritiFace as FaceLandmarks | null;
  }
  const bodyPos = figurePositions(body, toFigure);
  const head = headWeights(body, binding);
  const face = measureFace(bodyPos, head, eyes ? figurePositions(eyes, toFigure) : null, brows ? figurePositions(brows, toFigure) : null);
  geo.userData.akritiFace = face;
  if (!face) return null;
  addMorphs(body, toFigure, (e, a) => expressionDisplacements(e, face, bodyPos, head, true, a));
  // Face features (Phase 13.5): the muzzle, brow, jaw, nose and cheek sliders.
  addFeatureMorphs(body, toFigure, face, bodyPos, head);
  if (brows) {
    const bp = figurePositions(brows, toFigure);
    const bh = headWeights(brows, binding);
    // The brow mesh (which carries the lashes too) rides on the skin: the same pushes and lids.
    addMorphs(brows, toFigure, (e, a) => expressionDisplacements(e, face, bp, bh, true, a));
    addFeatureMorphs(brows, toFigure, face, bp, bh);
  }
  return face;
}

function addMorphs(mesh: SkinnedMesh, toFigure: Matrix4, displacements: (e: FaceExpressionId, amount: number) => Float32Array) {
  const geo = mesh.geometry;
  if (geo.userData.akritiFaceMorphs) {
    mesh.updateMorphTargets();
    return;
  }
  const pos = geo.getAttribute('position');
  const count = pos.count;
  const toGeo = new Matrix3().setFromMatrix4(new Matrix4().multiplyMatrices(toFigure, mesh.matrixWorld)).invert();
  const computed = (offset: Float32Array | null) => {
    const g = new BufferGeometry();
    const a = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) a[i] = (pos.array as ArrayLike<number>)[i]! + (offset ? offset[i]! : 0);
    g.setAttribute('position', new BufferAttribute(a, 3));
    if (geo.index) g.setIndex(geo.index);
    g.computeVertexNormals();
    return g.getAttribute('normal').array as Float32Array;
  };
  const base = computed(null);
  const positions = (geo.morphAttributes.position ??= []);
  const normals = (geo.morphAttributes.normal ??= []);
  // Line the normal list up with the positions first (three needs both lists to match).
  while (normals.length < positions.length) normals.unshift(new Float32BufferAttribute(new Float32Array(count * 3), 3));
  const d = new Vector3();
  for (const e of FACE_EXPRESSIONS) {
    // Each step is the change from the previous step's shape (relative morphs add up).
    let prevLocal = new Float32Array(count * 3);
    let prevNormals = base;
    for (let step = 1; step <= FACE_STEPS; step++) {
      const fig = displacements(e, step / FACE_STEPS);
      const local = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) d.fromArray(fig, i * 3).applyMatrix3(toGeo).toArray(local, i * 3);
      const shaped = computed(local);
      const dp = new Float32Array(count * 3);
      const dn = new Float32Array(count * 3);
      for (let i = 0; i < count * 3; i++) {
        dp[i] = local[i]! - prevLocal[i]!;
        dn[i] = shaped[i]! - prevNormals[i]!;
      }
      const pa = new Float32BufferAttribute(dp, 3);
      pa.name = faceMorphName(e, step);
      const na = new Float32BufferAttribute(dn, 3);
      na.name = faceMorphName(e, step);
      positions.push(pa);
      normals.push(na);
      prevLocal = local;
      prevNormals = shaped;
    }
  }
  geo.morphTargetsRelative = true;
  geo.userData.akritiFaceMorphs = true;
  mesh.updateMorphTargets();
}

/** Shows an expression (or none) on a mesh that has the face morphs. */
export function setFaceMorphs(mesh: SkinnedMesh, expression: FaceExpressionId | null, amount: number): void {
  const dict = mesh.morphTargetDictionary;
  const inf = mesh.morphTargetInfluences;
  if (!dict || !inf) return;
  const a = Math.min(1, Math.max(0, amount)) * FACE_STEPS;
  for (const e of FACE_EXPRESSIONS)
    for (let step = 1; step <= FACE_STEPS; step++) {
      const i = dict[faceMorphName(e, step)];
      // Steps fill one after another: at 40%, step 1 is full and step 2 is 60% on.
      if (i !== undefined) inf[i] = e === expression ? Math.min(1, Math.max(0, a - (step - 1))) : 0;
    }
}
