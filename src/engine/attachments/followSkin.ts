import { Matrix4, Vector3, type Bone, type BufferAttribute, type Object3D, type SkinnedMesh } from 'three';

/**
 * Strands that follow the skin they grow from (Roadmap 2, Phase 12).
 *
 * Facial hair hangs on the head bone, but the skin of the jaw, the chin and
 * the throat is shared with the neck: a head turned far on its neck slides
 * the chin 1–2 cm against anything fixed to the head, and the skin comes out
 * through the beard. Each strand here takes the skin weights round its root,
 * from the skinned mesh its bone drives (the body's, or an extra head's), and
 * is carried by those bones' motion relative to the head bone, as the skin
 * under it is. The strand keeps its shape (it moves rigidly with its root).
 *
 * Runs as the scene's matrices are updated before each draw, after the head
 * and the bones above it, and only when those bones have moved relative to
 * the head. The head's own motion needs nothing (the strands already hang on
 * it). Morphs (the expressions) are not followed.
 */

interface SkinBinding {
  body: SkinnedMesh;
  /** Index of the bone the strands hang on, in the body's skeleton. */
  head: number;
  /** Skeleton indices of the bones that move any strand. */
  bones: number[];
  /** Per strand, its weight for each of `bones` (count × bones.length). */
  weights: Float32Array;
}

/** How far round a root the skin's weights are blended (nearest vertices). */
const NEAREST = 3;

const _m = new Matrix4();
const _f = new Matrix4();
const _fi = new Matrix4();
const _kh = new Matrix4();
const _v = new Vector3();

/** The bone an object hangs under (its nearest ancestor that is a bone). */
function boneAbove(o: Object3D): Bone | null {
  let p = o.parent;
  while (p && !(p as Bone).isBone) p = p.parent;
  return (p as Bone | null) ?? null;
}

/** The skinned mesh (most vertices) whose skeleton has this bone, anywhere in the object's scene (a head form excepted). */
function skinOf(bone: Bone): SkinnedMesh | null {
  let top: Object3D = bone;
  while (top.parent) top = top.parent;
  let best: SkinnedMesh | null = null;
  top.traverse((o) => {
    const s = o as SkinnedMesh;
    // Not a head form or body fur skinned to the body's skeleton (a vanara's): the body's own skin.
    if (!s.isSkinnedMesh || s.userData.akritiHeadForm || s.userData.akritiBodyFur || !s.skeleton?.bones.includes(bone)) return;
    if (!best || s.geometry.getAttribute('position').count > best.geometry.getAttribute('position').count) best = s;
  });
  return best;
}

/** World = F · Σ w · (bone world · bone inverse) · bindMatrix · p: F is the identity for an attached bind. */
function bindFrame(body: SkinnedMesh, out: Matrix4): Matrix4 {
  return body.bindMode === 'detached' ? out.copy(body.matrixWorld).multiply(_m.copy(body.bindMatrix).invert()) : out.identity();
}

/** A bone's skinning matrix (bone world · bone inverse). */
function offsetOf(body: SkinnedMesh, i: number, out: Matrix4): Matrix4 {
  return out.multiplyMatrices(body.skeleton.bones[i]!.matrixWorld, body.skeleton.boneInverses[i]!);
}

/** Binds the strands (in `mesh`'s frame, as `rest`) to the skin under their roots. Null when there is no skin to follow. */
function bindToSkin(mesh: Object3D, rest: Float32Array, count: number, n: number): SkinBinding | null {
  const bone = boneAbove(mesh);
  if (!bone) return null;
  const body = skinOf(bone);
  if (!body) return null;
  const head = body.skeleton.bones.indexOf(bone);
  const g = body.geometry;
  const position = g.getAttribute('position') as BufferAttribute;
  const skinIndex = g.getAttribute('skinIndex') as BufferAttribute | undefined;
  const skinWeight = g.getAttribute('skinWeight') as BufferAttribute | undefined;
  if (!skinIndex || !skinWeight) return null;

  // The roots in the body's bind space: p = G⁻¹ · K_h⁻¹ · F⁻¹ · mesh world · q (G the bind matrix, K_h the head's skinning matrix).
  bindFrame(body, _f);
  const toBind = new Matrix4()
    .copy(body.bindMatrix)
    .invert()
    .multiply(offsetOf(body, head, _kh).invert())
    .multiply(_fi.copy(_f).invert())
    .multiply(mesh.matrixWorld);
  const roots = new Float32Array(count * 3);
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let s = 0; s < count; s++) {
    _v.fromArray(rest, s * n * 3).applyMatrix4(toBind).toArray(roots, s * 3);
    for (let c = 0; c < 3; c++) {
      lo[c] = Math.min(lo[c]!, roots[s * 3 + c]!);
      hi[c] = Math.max(hi[c]!, roots[s * 3 + c]!);
    }
  }

  // The skin round the roots (as drawn: an extra head's mesh shares the whole body's vertices but draws only its own), shaped by the body's morphs.
  const used = g.index ? new Uint8Array(position.count) : null;
  if (used && g.index) {
    const index = g.index.array as ArrayLike<number>;
    for (let k = 0; k < index.length; k++) used[index[k]!] = 1;
  }
  const morphs = g.morphAttributes.position ?? [];
  const influence = body.morphTargetInfluences ?? [];
  const margin = 0.06;
  const candidates: number[] = [];
  const at: number[] = [];
  for (let i = 0; i < position.count; i++) {
    if (used && !used[i]) continue;
    _v.fromBufferAttribute(position, i);
    if (_v.x < lo[0]! - margin || _v.y < lo[1]! - margin || _v.z < lo[2]! - margin || _v.x > hi[0]! + margin || _v.y > hi[1]! + margin || _v.z > hi[2]! + margin) continue;
    for (let k = 0; k < morphs.length; k++) {
      const w = influence[k] ?? 0;
      if (w) _v.addScaledVector(new Vector3().fromBufferAttribute(morphs[k]!, i), g.morphTargetsRelative ? w : 0);
    }
    candidates.push(i);
    at.push(_v.x, _v.y, _v.z);
  }
  if (!candidates.length) return null;

  // Each root's weights: its nearest vertices' weights, blended by inverse distance.
  const perStrand: Map<number, number>[] = [];
  const boneSet = new Set<number>();
  const best: { d: number; i: number }[] = [];
  for (let s = 0; s < count; s++) {
    best.length = 0;
    const rx = roots[s * 3]!;
    const ry = roots[s * 3 + 1]!;
    const rz = roots[s * 3 + 2]!;
    for (let c = 0; c < candidates.length; c++) {
      const d = (at[c * 3]! - rx) ** 2 + (at[c * 3 + 1]! - ry) ** 2 + (at[c * 3 + 2]! - rz) ** 2;
      if (best.length < NEAREST || d < best[best.length - 1]!.d) {
        best.push({ d, i: candidates[c]! });
        best.sort((a, b) => a.d - b.d);
        if (best.length > NEAREST) best.pop();
      }
    }
    const weights = new Map<number, number>();
    let total = 0;
    for (const { d, i } of best) {
      const k = 1 / (Math.sqrt(d) + 1e-4);
      for (let j = 0; j < skinIndex.itemSize; j++) {
        const w = skinWeight.getComponent(i, j) * k;
        if (w <= 0) continue;
        const b = skinIndex.getComponent(i, j);
        weights.set(b, (weights.get(b) ?? 0) + w);
        total += w;
      }
    }
    for (const [b, w] of weights) {
      weights.set(b, w / total);
      boneSet.add(b);
    }
    perStrand.push(weights);
  }
  // The head's own weight needs no motion: leave it out of the list (its matrix is the identity).
  boneSet.delete(head);
  const bones = [...boneSet];
  const weights = new Float32Array(count * bones.length);
  perStrand.forEach((m, s) => bones.forEach((b, j) => (weights[s * bones.length + j] = m.get(b) ?? 0)));
  return { body, head, bones, weights };
}

/**
 * Makes a strand mesh follow the skin: `rest` holds the strands (count × n
 * points, in the mesh's frame) as grown; `draw` rewrites the mesh from points.
 */
export function followSkin(mesh: Object3D, rest: Float32Array, count: number, n: number, draw: (points: Float32Array) => void): void {
  let binding: SkinBinding | null | undefined;
  let last: Float32Array | null = null;
  const out = new Float32Array(rest.length);
  const base = mesh.updateMatrixWorld.bind(mesh);
  mesh.updateMatrixWorld = (force?: boolean) => {
    base(force);
    if (binding === undefined) binding = bindToSkin(mesh, rest, count, n);
    if (!binding || !binding.bones.length) return;
    const { body, head, bones, weights } = binding;
    // Each bone's motion relative to the head since the bind, in the mesh's frame: D = W⁻¹ · F · K_b · K_h⁻¹ · F⁻¹ · W.
    bindFrame(body, _f);
    _fi.copy(_f).invert();
    offsetOf(body, head, _kh).invert();
    const W = mesh.matrixWorld;
    const Wi = _m.copy(W).invert();
    const D = new Float32Array(bones.length * 16);
    const k = new Matrix4();
    bones.forEach((b, j) => {
      k.copy(Wi).multiply(_f).multiply(offsetOf(body, b, new Matrix4())).multiply(_kh).multiply(_fi).multiply(W);
      D.set(k.elements, j * 16);
    });
    if (last && D.every((v, i) => Math.abs(v - last![i]!) < 1e-7)) return;
    last = D;
    const B = bones.length;
    for (let s = 0; s < count; s++) {
      // S = (1 − Σw) · I + Σ w · D_b: the head's share stays put.
      const e = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      let moved = 0;
      for (let j = 0; j < B; j++) {
        const w = weights[s * B + j]!;
        if (!w) continue;
        moved += w;
        for (let c = 0; c < 16; c++) e[c]! += w * D[j * 16 + c]!;
      }
      const still = 1 - moved;
      e[0]! += still;
      e[5]! += still;
      e[10]! += still;
      e[15]! += still;
      for (let p = 0; p < n; p++) {
        const i = (s * n + p) * 3;
        const x = rest[i]!;
        const y = rest[i + 1]!;
        const z = rest[i + 2]!;
        out[i] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
        out[i + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
        out[i + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
      }
    }
    draw(out);
  };
}
