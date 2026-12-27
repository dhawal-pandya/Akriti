import { BufferAttribute, Matrix3, Matrix4, SkinnedMesh, Vector3, type Bone, type BufferGeometry, type Object3D, type ShaderMaterial, type Skeleton } from 'three';
import type { RigBinding } from '../rigging/rigBinding';
import { FUR_GLOSS, FUR_ROOT, FUR_SKIN_ATTRIBUTE, FUR_WIDTH } from './apeHead';
import { strandMesh } from './strandHair';

/**
 * A vanara's fur over the body (Phase 13.7, your follow-up): carried on from
 * the ape head's collar over the shoulders, down the back to the waist and
 * down the arms to the wrists; the chest, belly, the arms' inner side and
 * the hands bare.
 *
 * - Where it grows is a field over the body's skin (`furCoverage`), from the
 *   skin weights (which part of the body a vertex belongs to) and which way
 *   the skin faces, in the body's bind pose. The same field marks the skin
 *   furred (`FUR_SKIN_ATTRIBUTE`), so the skin shader gives it the fur's
 *   colour (`withFurSkin`) and fewer strands read as dense fur.
 * - The strands (`growBodyFur`) are rooted over that skin by area and
 *   coverage, on the body as it is shaped (its morphs), and lie along a flow:
 *   down the back, out over the shoulders, down the arms towards the hands.
 *   Each takes the skin weights where it is rooted, and is drawn as a mesh
 *   skinned to the body's own skeleton, so the graphics card carries it with
 *   the skin through every pose (the strand shader skins, `strandHair.ts`).
 */

export const BODY_FUR_POINTS = 4;
/** Strands over the body, by hair detail (none drawn Solid: the skin's colour carries it). */
export const BODY_FUR_COUNT = { low: 7000, medium: 18000, high: 28000 } as const;
export type BodyFurQuality = keyof typeof BODY_FUR_COUNT | 'solid';

/** The body's parts that grow fur (or bound it). */
type Part = 'torso' | 'neck' | 'clavicle' | 'upperArm' | 'forearm' | 'hand' | 'other';
const PARTS: Part[] = ['torso', 'neck', 'clavicle', 'upperArm', 'forearm', 'hand', 'other'];

/** Fur length per part (m): a mantle over the shoulders, shorter down the forearms. */
const LENGTH: Record<Part, [number, number]> = {
  torso: [0.022, 0.034],
  neck: [0.024, 0.036],
  clavicle: [0.03, 0.045],
  upperArm: [0.018, 0.028],
  forearm: [0.013, 0.021],
  hand: [0.01, 0.012],
  other: [0.015, 0.02],
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function partOf(id: string): Part {
  const base = id.replace(/\.(L|R)$/, '');
  if (base.startsWith('spine')) return 'torso';
  if (base === 'neck') return 'neck';
  if (base === 'clavicle') return 'clavicle';
  if (base === 'upperArm') return 'upperArm';
  if (base === 'forearm') return 'forearm';
  if (base === 'hand' || /^(thumb|index|middle|ring|pinky)/.test(base)) return 'hand';
  return 'other';
}

/** Each skeleton bone's part: that of its nearest joint up the chain (twist and extra spine bones go with theirs). */
function boneParts(skeleton: Skeleton, binding: RigBinding): number[] {
  const joints = new Map<Object3D, string>();
  for (const [id, bone] of binding.bones) joints.set(bone, id);
  return skeleton.bones.map((bone) => {
    let o: Object3D | null = bone;
    while (o && !joints.has(o)) o = o.parent;
    return PARTS.indexOf(o ? partOf(joints.get(o)!) : 'other');
  });
}

/** The frame the body's skin is bound in (its bind matrix applied: +Y up, +Z the figure's front). */
interface BindFrame {
  toWorld: Matrix4;
  normal: Matrix3;
  fromWorld: Matrix4;
  /** A bone's place at bind, by skeleton index. */
  boneAt: (i: number) => Vector3;
  /** A joint's place at bind (null when the rig has no such joint). */
  joint: (id: string) => Vector3 | null;
}

function bindFrame(body: SkinnedMesh, binding: RigBinding): BindFrame {
  const skeleton = body.skeleton;
  const boneAt = (i: number) => new Vector3().setFromMatrixPosition(new Matrix4().copy(skeleton.boneInverses[i]!).invert());
  return {
    toWorld: body.bindMatrix.clone(),
    normal: new Matrix3().getNormalMatrix(body.bindMatrix),
    fromWorld: body.bindMatrix.clone().invert(),
    boneAt,
    joint: (id) => {
      const bone = binding.bones.get(id);
      const i = bone ? skeleton.bones.indexOf(bone as Bone) : -1;
      return i >= 0 ? boneAt(i) : null;
    },
  };
}

/** Per vertex: its weight on each part (vertices × PARTS). */
function partWeights(g: BufferGeometry, parts: number[]): Float32Array {
  const n = g.getAttribute('position').count;
  const index = g.getAttribute('skinIndex');
  const weight = g.getAttribute('skinWeight');
  const out = new Float32Array(n * PARTS.length);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 4; k++) {
      const w = weight.getComponent(i, k);
      if (w > 0) out[i * PARTS.length + parts[index.getComponent(i, k)]!]! += w;
    }
  return out;
}

interface Anatomy {
  frame: BindFrame;
  /** The waist line: fur fades out above it (the cloth starts below). */
  waist: number;
  /** Per side (0 left, 1 right): shoulder, elbow and wrist. */
  arm: { shoulder: Vector3; elbow: Vector3; wrist: Vector3 }[];
}

function anatomy(body: SkinnedMesh, binding: RigBinding): Anatomy | null {
  const frame = bindFrame(body, binding);
  const spine = frame.joint('spine1');
  const pelvis = frame.joint('pelvis');
  const arm = (['L', 'R'] as const).map((s) => ({ shoulder: frame.joint(`upperArm.${s}`), elbow: frame.joint(`forearm.${s}`), wrist: frame.joint(`hand.${s}`) }));
  if (!spine || !pelvis || arm.some((a) => !a.shoulder || !a.elbow || !a.wrist)) return null;
  return { frame, waist: spine.y + 0.25 * (spine.y - pelvis.y), arm: arm as Anatomy['arm'] };
}

const _n = new Vector3();
const _a = new Vector3();
const _m = new Vector3();

/**
 * How furred the skin is at a point (0 … 1), from its parts' weights and
 * which way it faces (bind frame): the back of the torso and neck above the
 * waist, the shoulders, and the arms but for their inner side, fading out
 * towards the wrists; never the hands.
 */
function coverAt(w: ArrayLike<number>, o: number, p: Vector3, n: Vector3, a: Anatomy): number {
  const W = (part: Part) => w[o + PARTS.indexOf(part)]!;
  const back = smooth(0.2, -0.35, n.z);
  const waist = smooth(a.waist, a.waist + 0.08, p.y);
  const torso = (W('torso') + W('neck')) * back * waist;
  // Over the shoulders: their top and back.
  const shoulder = W('clavicle') * Math.max(back, smooth(-0.1, 0.5, n.y));
  // The arms: all round but for the side facing the body, fading out over the last few centimetres to the wrist.
  const side = a.arm[p.x >= 0 ? 0 : 1]!;
  const upper = W('upperArm');
  const fore = W('forearm');
  let arms = 0;
  if (upper + fore > 0) {
    _a.subVectors(fore > upper ? side.wrist : side.elbow, fore > upper ? side.elbow : side.shoulder).normalize();
    // The side facing the body when the arm hangs: in towards it and down (in any bind pose, T or A).
    _m.set(-Math.sign(p.x || 1), -1, 0);
    _m.addScaledVector(_a, -_m.dot(_a)).normalize();
    _n.copy(n).addScaledVector(_a, -n.dot(_a));
    const inner = _n.lengthSq() > 1e-6 ? _n.normalize().dot(_m) : 0;
    arms = (upper + fore) * smooth(0.6, 0.1, inner) * smooth(0.04, 0.1, p.distanceTo(side.wrist));
  }
  return Math.min(1, torso + shoulder + arms) * (1 - Math.min(1, W('hand') * 1.5));
}

const coverCache = new WeakMap<BufferGeometry, Float32Array>();

/**
 * The fur's cover over the body's skin, per vertex (cached per geometry), and
 * set on the geometry as its furred-skin weight, which the skin shader reads.
 */
export function furCoverage(body: SkinnedMesh, binding: RigBinding): Float32Array | null {
  const g = body.geometry;
  const cached = coverCache.get(g);
  if (cached) return cached;
  const a = anatomy(body, binding);
  if (!a || !g.getAttribute('skinIndex') || !g.getAttribute('normal')) return null;
  const w = partWeights(g, boneParts(body.skeleton, binding));
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const out = new Float32Array(pos.count);
  const p = new Vector3();
  const n = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(a.frame.toWorld);
    n.fromBufferAttribute(nor, i).applyMatrix3(a.frame.normal).normalize();
    out[i] = coverAt(w, i * PARTS.length, p, n, a);
  }
  if (!g.getAttribute(FUR_SKIN_ATTRIBUTE)) g.setAttribute(FUR_SKIN_ATTRIBUTE, new BufferAttribute(out, 1));
  coverCache.set(g, out);
  return out;
}

function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface BodyFurStrands {
  count: number;
  /** count × BODY_FUR_POINTS points, in the body geometry's frame (its morphs applied). */
  points: Float32Array;
  widths: Float32Array;
  /** Per strand: four bones and their weights (the skin's where it is rooted). */
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
  /** Per strand: the cover where it is rooted. */
  cover: Float32Array;
}

/**
 * The strands: rooted by area × cover over the body's skin as it is shaped
 * now (its morphs applied), each lying along the fur's flow, shorter where
 * the cover thins so the edges feather. The same body and count give the
 * same fur.
 */
export function bodyFurStrands(body: SkinnedMesh, binding: RigBinding, count: number, seed = 11): BodyFurStrands | null {
  const g = body.geometry;
  const cover = furCoverage(body, binding);
  const a = anatomy(body, binding);
  const index = g.getIndex();
  if (!cover || !a || !index) return null;
  const parts = boneParts(body.skeleton, binding);
  const w = partWeights(g, parts);
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const sIndex = g.getAttribute('skinIndex');
  const sWeight = g.getAttribute('skinWeight');
  const morphs = g.morphAttributes.position ?? [];
  const influence = body.morphTargetInfluences ?? [];
  const live = morphs.map((m, k) => [m, influence[k] ?? 0] as const).filter(([, v]) => v !== 0);

  // The body as shaped (geometry frame), and in the bind frame for the field and flow.
  const shaped = (i: number, out: Vector3) => {
    out.fromBufferAttribute(pos, i);
    for (const [m, v] of live) {
      out.x += m.getX(i) * v;
      out.y += m.getY(i) * v;
      out.z += m.getZ(i) * v;
    }
    return out;
  };

  // Triangles weighted by their area and cover (drawn triangles only: the head's are hidden).
  const tris = index.count / 3;
  const cdf = new Float64Array(tris);
  const A = new Vector3();
  const B = new Vector3();
  const C = new Vector3();
  let total = 0;
  for (let t = 0; t < tris; t++) {
    const i0 = index.getX(t * 3);
    const i1 = index.getX(t * 3 + 1);
    const i2 = index.getX(t * 3 + 2);
    const c = (cover[i0]! + cover[i1]! + cover[i2]!) / 3;
    if (c > 0.02) {
      shaped(i0, A).applyMatrix4(a.frame.toWorld);
      shaped(i1, B).applyMatrix4(a.frame.toWorld);
      shaped(i2, C).applyMatrix4(a.frame.toWorld);
      total += B.sub(A).cross(C.sub(A)).length() * 0.5 * c;
    }
    cdf[t] = total;
  }
  if (total <= 0) return null;

  const rand = random(seed);
  const n = BODY_FUR_POINTS;
  const out: BodyFurStrands = {
    count,
    points: new Float32Array(count * n * 3),
    widths: new Float32Array(count),
    skinIndex: new Uint16Array(count * 4),
    skinWeight: new Float32Array(count * 4),
    cover: new Float32Array(count),
  };
  const root = new Vector3();
  const normal = new Vector3();
  const flow = new Vector3();
  const dir = new Vector3();
  const q = new Vector3();
  const v = new Vector3();
  const pw = new Float32Array(PARTS.length);
  const bones = new Map<number, number>();
  for (let s = 0; s < count; s++) {
    // A triangle by weight, a point in it.
    const r = rand() * total;
    let lo = 0;
    let hi = tris - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid]! < r) lo = mid + 1;
      else hi = mid;
    }
    const vs = [index.getX(lo * 3), index.getX(lo * 3 + 1), index.getX(lo * 3 + 2)];
    let u = rand();
    let t = rand();
    if (u + t > 1) {
      u = 1 - u;
      t = 1 - t;
    }
    const bary = [1 - u - t, u, t];
    root.set(0, 0, 0);
    normal.set(0, 0, 0);
    pw.fill(0);
    bones.clear();
    let c = 0;
    vs.forEach((vi, k) => {
      const b = bary[k]!;
      root.addScaledVector(shaped(vi, v), b);
      normal.addScaledVector(v.fromBufferAttribute(nor, vi), b);
      c += cover[vi]! * b;
      for (let j = 0; j < PARTS.length; j++) pw[j]! += w[vi * PARTS.length + j]! * b;
      for (let j = 0; j < 4; j++) {
        const wt = sWeight.getComponent(vi, j) * b;
        if (wt > 0) bones.set(sIndex.getComponent(vi, j), (bones.get(sIndex.getComponent(vi, j)) ?? 0) + wt);
      }
    });
    // Its four strongest bones, as the skin's.
    const top = [...bones].sort((x, y) => y[1] - x[1]).slice(0, 4);
    const sum = top.reduce((acc, [, wt]) => acc + wt, 0) || 1;
    top.forEach(([bone, wt], j) => {
      out.skinIndex[s * 4 + j] = bone;
      out.skinWeight[s * 4 + j] = wt / sum;
    });
    out.cover[s] = c;

    // In the bind frame: the flow (down the back, out over the shoulders, down the arms), on the skin's plane.
    root.applyMatrix4(a.frame.toWorld);
    normal.applyMatrix3(a.frame.normal).normalize();
    const sx = root.x >= 0 ? 1 : -1;
    const side = a.arm[root.x >= 0 ? 0 : 1]!;
    const P = (part: Part) => pw[PARTS.indexOf(part)]!;
    // Down the back, leaning outward away from the spine (none on it, so there is no parting).
    flow.set(0.35 * sx * smooth(0, 0.07, Math.abs(root.x)), -1, -0.1).multiplyScalar(P('torso') + P('neck') + P('other'));
    flow.addScaledVector(q.set(sx, -0.45, -0.1).normalize(), P('clavicle'));
    flow.addScaledVector(q.subVectors(side.elbow, side.shoulder).normalize(), P('upperArm'));
    flow.addScaledVector(q.subVectors(side.wrist, side.elbow).normalize(), P('forearm') + P('hand'));
    flow.addScaledVector(normal, -flow.dot(normal));
    if (flow.lengthSq() < 1e-8) flow.set(0, -1, 0).addScaledVector(normal, normal.y);
    flow.normalize();
    // Length by part, shorter where the cover thins; lifted a little off the skin, laid back along the flow.
    let len = 0;
    for (const part of PARTS) {
      const [l0, l1] = LENGTH[part];
      len += P(part) * (l0 + (l1 - l0) * rand());
    }
    len *= 0.35 + 0.65 * smooth(0, 0.8, c);
    const lift = 0.22 + 0.18 * rand();
    dir.copy(flow).multiplyScalar(1 - lift).addScaledVector(normal, lift).normalize();
    // Rooted just under the skin, so no root floats over it.
    root.addScaledVector(normal, -0.0012);
    for (let k = 0; k < n; k++) {
      const x = k / (n - 1);
      const lay = 0.4 * x * x;
      v.copy(root)
        .addScaledVector(dir, len * x)
        .addScaledVector(q.subVectors(flow, dir), len * lay)
        .applyMatrix4(a.frame.fromWorld);
      v.toArray(out.points, (s * n + k) * 3);
    }
    out.widths[s] = 0.7 + 0.5 * rand();
  }
  return out;
}

const BODY_FUR = 'akritiBodyFur';

/**
 * Grows the body's fur inside `item` (a worn *Body fur*), skinned to the
 * body's skeleton, for this body as it is shaped and this detail; again when
 * either changes (`key`). Its colour is set every time.
 */
export function growBodyFur(item: Object3D, body: SkinnedMesh, binding: RigBinding, quality: BodyFurQuality, colour: string, key: string): void {
  const old = item.getObjectByName(BODY_FUR) as SkinnedMesh | undefined;
  const fullKey = `${key}|${quality}`;
  if (old && old.userData.key === fullKey) {
    (old.material as ShaderMaterial).uniforms.uColor!.value.set(colour);
    return;
  }
  if (old) {
    old.removeFromParent();
    old.geometry.dispose();
    (old.material as ShaderMaterial).dispose();
  }
  // The skin's furred weight, for its colour, at any detail.
  furCoverage(body, binding);
  if (quality === 'solid') return;
  const fur = bodyFurStrands(body, binding, BODY_FUR_COUNT[quality]);
  if (!fur) return;
  const n = BODY_FUR_POINTS;
  const strands = strandMesh(fur.count, n, FUR_WIDTH, fur.widths, colour, FUR_GLOSS, FUR_ROOT);
  strands.update(fur.points);
  // Every vertex of a strand takes its root's bones and weights.
  const verts = fur.count * n * 2;
  const skinIndex = new Uint16Array(verts * 4);
  const skinWeight = new Float32Array(verts * 4);
  for (let s = 0; s < fur.count; s++)
    for (let k = 0; k < n * 2; k++) {
      const vtx = s * n * 2 + k;
      for (let j = 0; j < 4; j++) {
        skinIndex[vtx * 4 + j] = fur.skinIndex[s * 4 + j]!;
        skinWeight[vtx * 4 + j] = fur.skinWeight[s * 4 + j]!;
      }
    }
  const geometry = strands.mesh.geometry;
  geometry.setAttribute('skinIndex', new BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(skinWeight, 4));
  const skinned = new SkinnedMesh(geometry, strands.mesh.material);
  skinned.name = BODY_FUR;
  // Its own geometry and material: freed with the item (figureParts).
  skinned.userData = { key: fullKey, akritiBodyFur: true, ownMaterial: true, ownGeometry: true };
  skinned.frustumCulled = false;
  // Never picked: the body under it is.
  skinned.raycast = () => {};
  skinned.bind(body.skeleton, body.bindMatrix);
  item.add(skinned);
}
