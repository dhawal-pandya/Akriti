import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  type InterleavedBufferAttribute,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  Object3D,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  Uint16BufferAttribute,
  Vector3,
  type Material,
  type TypedArray,
} from 'three';
import type { LimbAttach } from '../../types/figure';
import type { JointRotation, Pose } from '../../types/pose';
import type { CanonicalJointId } from './canonicalRig';
import { hasJointFrame, jointRotationToQuaternion } from './jointFrames';
import type { RigBinding } from './rigBinding';
import { setFaceMorphs, type FaceExpressionId } from './faceExpressions';

/** The body's sizes an extra limb follows (Phase 5.5 sculpt). */
export interface LimbSizes {
  armLength: number;
  handSize: number;
  headSize: number;
  neckLength: number;
}

/**
 * Additional arms and heads (ADR 0004).
 *
 * An ARM TEMPLATE is the body mesh's own arm, cut out once per side: the
 * triangles skinned (mostly) to the upper-arm chain, with that chain's bind
 * data. Every additional arm is an instance of a template with its own cloned
 * bone chain, hung from a SOCKET under a torso bone. Nothing about deities is
 * hard-coded: an arm is data (`LimbInstance`) + a template.
 *
 * Skinning uses the source mesh's bind matrix and the chain's original inverse
 * bind matrices in "attached" mode, so a vertex lands at
 *   Σ w · boneWorld · boneInverse · bindMatrix · v
 * — independent of where the arm mesh itself sits in the scene graph. With the
 * default attachment the cloned chain coincides with the real arm.
 *
 * Joint frames: pose values on an extra arm mean the same as on a base arm,
 * measured in the arm's MOUNTED frame (the figure axes turned by the shoulder
 * attachment rotation). So "raise 30°" lifts the arm 30° from where it is
 * mounted, and an elbow still bends like a hinge however the arm is mounted.
 *
 * A HEAD TEMPLATE (Roadmap 2, Phase 11) is cut the same way from the neck
 * chain: the head and the whole neck down to its base, with the eyes and
 * brows (their own meshes) as extra pieces. It keeps the face's expression
 * morphs, so every head takes the figure's expression. A head is mounted at
 * the base of the neck: offset [out, up, forward] from it, turned by
 * [nod, turn out, tilt out] in the neck's axes (mirrored for the right side).
 */

export type LimbKind = 'arm' | 'head';

/** Minimum share of a vertex's skin weight on the arm chain for it to belong to the arm. */
export const ARM_WEIGHT_THRESHOLD = 0.5;

export interface ArmTemplateBone {
  name: string;
  /** Canonical id (side-specific) or null for helper bones (finger tips). */
  id: CanonicalJointId | null;
  /** Index of the parent in the template's bone list; -1 for the upper arm. */
  parent: number;
  position: Vector3;
  /** Rest local rotation (for the upper arm: its rest rotation in figure space). */
  rest: Quaternion;
  scale: Vector3;
  /** Parent's rest rotation in the mounted frame (see jointFrames.ts). */
  P: Quaternion;
}

/** A further mesh of a template, on the same bones (a head's eyes and brows). */
export interface LimbPiece {
  geometry: BufferGeometry;
  boneInverses: Matrix4[];
  bindMatrix: Matrix4;
  /** The figure's own mesh it was cut from: the piece takes that mesh's material. */
  source: SkinnedMesh;
}

export interface ArmTemplate {
  kind: LimbKind;
  /** The side it was cut from (a head: 'L', mounted on either side). */
  side: 'L' | 'R';
  geometry: BufferGeometry;
  /** For each template vertex, the source mesh vertex it came from (tests, diagnostics). */
  sourceIndex: Uint32Array;
  bones: ArmTemplateBone[];
  boneInverses: Matrix4[];
  bindMatrix: Matrix4;
  /** Rest position of the chain's root joint (the shoulder; for a head, the base of the neck) in figure space. */
  shoulder: Vector3;
  /** Further meshes on the same bones. */
  pieces: LimbPiece[];
  /**
   * Closes the cut at the shoulder, in the upper-arm bone's local space: a
   * sphere over the cut's edge loop, flattened along `axis` (from the cut into
   * the arm) so it does not bulge out of the body. `uv` is the mean texture
   * coordinate of one of the cut's edge vertices: the cap samples the shoulder's own skin
   * there, not the whole texture atlas.
   */
  cap: { center: Vector3; radius: number; axis: Vector3; uv: [number, number] | null } | null;
}

/** The template's own name for a limb template (arms per side, one head). */
export type LimbTemplate = ArmTemplate;

/** Cuts a side's arm out of a skinned body mesh. Call with the rig binding of the same figure. */
export function buildArmTemplate(binding: RigBinding, mesh: SkinnedMesh, side: 'L' | 'R'): ArmTemplate | null {
  return buildTemplate(binding, mesh, 'arm', `upperArm.${side}`, side, []);
}

/**
 * A head's own neck: the body's neck below the jaw is skinned to the chest,
 * so a head is cut where its skin is mostly neck and head, and a neck is
 * grown down from that cut, along the neck's axis, widening a little like
 * a neck does towards the shoulders. Metres on the stock body.
 */
export const HEAD_NECK_LENGTH = 0.11;
const NECK_RINGS = 6;
const NECK_FLARE = 0.16;

/** Cuts the head and neck (and the eyes and brows, `pieces`) out of a skinned body. */
export function buildHeadTemplate(binding: RigBinding, mesh: SkinnedMesh, pieces: readonly SkinnedMesh[]): ArmTemplate | null {
  return buildTemplate(binding, mesh, 'head', 'neck', 'L', pieces);
}

interface Cut {
  geometry: BufferGeometry;
  sourceIndex: number[];
  boneInverses: Matrix4[];
}

/**
 * The triangles of `mesh` on the chain (share of skin weight ≥ the
 * threshold), re-skinned onto the chain. Off-chain influence follows the
 * chain's root. Null when no triangle is kept.
 */
function cutMesh(mesh: SkinnedMesh, chain: Bone[], keepFace: boolean): Cut | null {
  const skeleton = mesh.skeleton;
  const chainIndexOfBone = new Map(chain.map((b, i) => [b, i]));
  const chainIndexOfSkel = new Map<number, number>();
  skeleton.bones.forEach((b, i) => {
    const ci = chainIndexOfBone.get(b);
    if (ci !== undefined) chainIndexOfSkel.set(i, ci);
  });
  if (!chainIndexOfSkel.size) return null;

  const geo = mesh.geometry;
  const skinIndex = geo.getAttribute('skinIndex');
  const skinWeight = geo.getAttribute('skinWeight');
  const position = geo.getAttribute('position');
  if (!skinIndex || !skinWeight || !position) return null;
  const vertexCount = position.count;

  // Whether each vertex belongs: its share of weight on the chain.
  const keep = new Uint8Array(vertexCount);
  for (let v = 0; v < vertexCount; v++) {
    let on = 0;
    let all = 0;
    for (let k = 0; k < skinIndex.itemSize; k++) {
      const w = skinWeight.getComponent(v, k);
      all += w;
      if (chainIndexOfSkel.has(skinIndex.getComponent(v, k))) on += w;
    }
    const share = all > 0 ? on / all : 0;
    keep[v] = share >= ARM_WEIGHT_THRESHOLD ? 1 : 0;
  }

  const index = geo.getIndex();
  const triCount = index ? index.count / 3 : vertexCount / 3;
  const corner = (t: number, c: number) => (index ? index.getX(t * 3 + c) : t * 3 + c);
  const newIndexOf = new Int32Array(vertexCount).fill(-1);
  const sourceIndex: number[] = [];
  const triangles: number[] = [];
  for (let t = 0; t < triCount; t++) {
    const a = corner(t, 0);
    const b = corner(t, 1);
    const c = corner(t, 2);
    if (!keep[a] || !keep[b] || !keep[c]) continue;
    for (const v of [a, b, c]) {
      if (newIndexOf[v] === -1) {
        newIndexOf[v] = sourceIndex.length;
        sourceIndex.push(v);
      }
      triangles.push(newIndexOf[v]!);
    }
  }
  if (triangles.length === 0) return null;

  // Copy every non-skin attribute for the kept vertices.
  const out = new BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes)) {
    if (name === 'skinIndex' || name === 'skinWeight') continue;
    const a = attr as BufferAttribute;
    const size = a.itemSize;
    const Ctor = (a.array as TypedArray).constructor as new (n: number) => TypedArray;
    const arr = new Ctor(sourceIndex.length * size);
    sourceIndex.forEach((src, i) => {
      for (let k = 0; k < size; k++) arr[i * size + k] = a.getComponent(src, k);
    });
    out.setAttribute(name, new BufferAttribute(arr, size, a.normalized));
  }

  // Re-skin onto the chain: off-chain influence (shoulder blend, the chest under a neck) follows the root.
  const outIdx = new Uint16Array(sourceIndex.length * 4);
  const outW = new Float32Array(sourceIndex.length * 4);
  sourceIndex.forEach((src, i) => {
    const acc = new Map<number, number>();
    for (let k = 0; k < skinIndex.itemSize; k++) {
      const w = skinWeight.getComponent(src, k);
      if (w <= 0) continue;
      const ci = chainIndexOfSkel.get(skinIndex.getComponent(src, k)) ?? 0;
      acc.set(ci, (acc.get(ci) ?? 0) + w);
    }
    const top = [...acc].sort((x, y) => y[1] - x[1]).slice(0, 4);
    const total = top.reduce((s, [, w]) => s + w, 0) || 1;
    top.forEach(([ci, w], k) => {
      outIdx[i * 4 + k] = ci;
      outW[i * 4 + k] = w / total;
    });
    if (top.length === 0) outW[i * 4] = 1;
  });
  // Generated shape morphs (Phase 5.5) come along, so an extra arm takes the body's muscle and weight;
  // a head also keeps the face's expressions (they never reach an arm).
  for (const [name, list] of Object.entries(geo.morphAttributes) as [keyof BufferGeometry['morphAttributes'], (BufferAttribute | InterleavedBufferAttribute)[]][]) {
    out.morphAttributes[name] = list.filter((a) => keepFace || !a.name.startsWith('akriti:face-')).map((a) => {
      const size = a.itemSize;
      const arr = new Float32Array(sourceIndex.length * size);
      sourceIndex.forEach((src, i) => {
        for (let k = 0; k < size; k++) arr[i * size + k] = a.getComponent(src, k);
      });
      const copy = new Float32BufferAttribute(arr, size);
      copy.name = a.name;
      return copy;
    });
  }
  out.morphTargetsRelative = geo.morphTargetsRelative;
  out.setAttribute('skinIndex', new Uint16BufferAttribute(outIdx, 4));
  out.setAttribute('skinWeight', new Float32BufferAttribute(outW, 4));
  out.setIndex(triangles);
  out.computeBoundingSphere();
  const boneInverses = chain.map((b) => {
    const i = skeleton.bones.indexOf(b);
    return i >= 0 ? skeleton.boneInverses[i]!.clone() : b.matrixWorld.clone().invert();
  });
  return { geometry: out, sourceIndex, boneInverses };
}

function buildTemplate(binding: RigBinding, mesh: SkinnedMesh, kind: LimbKind, rootId: CanonicalJointId, side: 'L' | 'R', pieceMeshes: readonly SkinnedMesh[]): ArmTemplate | null {
  const root = binding.bones.get(rootId);
  const restU = binding.restInRoot.get(rootId);
  const parentRestU = binding.parentRestInRoot.get(rootId);
  const restLocalU = binding.rest.get(rootId);
  if (!root || !restU || !parentRestU || !restLocalU) return null;
  const skeleton = mesh.skeleton;
  if (!skeleton.bones.includes(root)) return null;

  // Chain bones in parent-before-child order.
  const inSkeleton = new Set(skeleton.bones);
  const chain: Bone[] = [];
  root.traverse((o) => {
    if ((o as Bone).isBone && inSkeleton.has(o as Bone)) chain.push(o as Bone);
  });
  const chainIndexOfBone = new Map(chain.map((b, i) => [b, i]));

  const cut = cutMesh(mesh, chain, kind === 'head');
  if (!cut) return null;
  // A head grows its own neck down from the cut, along the neck's axis.
  if (kind === 'head') {
    const at = (b: Bone) => new Vector3().setFromMatrixPosition(skeleton.boneInverses[skeleton.bones.indexOf(b)]!.clone().invert());
    const down = chain.length > 1 ? at(chain[0]!).sub(at(chain[1]!)).normalize() : new Vector3(0, -1, 0);
    growNeck(cut, openEdges(cut.geometry, mesh, cut.sourceIndex), down);
  }

  const restFigU = new Quaternion().copy(parentRestU).multiply(restLocalU);
  const shoulder = new Vector3().setFromMatrixPosition(restU);

  const bones: ArmTemplateBone[] = chain.map((bone, i) => {
    const id = binding.jointOfBone.get(bone) ?? null;
    const isRoot = i === 0;
    return {
      name: bone.name,
      id,
      parent: isRoot ? -1 : chainIndexOfBone.get(bone.parent as Bone)!,
      position: isRoot ? new Vector3() : bone.position.clone(),
      rest: isRoot ? restFigU.clone() : ((id ? binding.rest.get(id)?.clone() : undefined) ?? bone.quaternion.clone()),
      scale: bone.scale.clone(),
      P: isRoot ? new Quaternion() : ((id ? binding.parentRestInRoot.get(id)?.clone() : undefined) ?? new Quaternion()),
    };
  });

  const pieces: LimbPiece[] = [];
  for (const m of pieceMeshes) {
    if (m === mesh) continue;
    const c = cutMesh(m, chain, true);
    if (c) pieces.push({ geometry: c.geometry, boneInverses: c.boneInverses, bindMatrix: m.bindMatrix.clone(), source: m });
  }

  return {
    kind,
    side,
    geometry: cut.geometry,
    sourceIndex: Uint32Array.from(cut.sourceIndex),
    bones,
    boneInverses: cut.boneInverses,
    bindMatrix: mesh.bindMatrix.clone(),
    shoulder,
    pieces,
    cap: kind === 'head' ? null : shoulderCap(cut.geometry, cut.boneInverses[0]!, mesh.bindMatrix, mesh, cut.sourceIndex),
  };
}

/** Welds a geometry's vertices by position (UV seams are not open edges). */
function weldByPosition(geo: BufferGeometry): Int32Array {
  const pos = geo.getAttribute('position');
  const keyOf = new Map<string, number>();
  const weld = new Int32Array(pos.count);
  for (let v = 0; v < pos.count; v++) {
    const k = `${pos.getX(v).toFixed(5)},${pos.getY(v).toFixed(5)},${pos.getZ(v).toFixed(5)}`;
    let w = keyOf.get(k);
    if (w === undefined) keyOf.set(k, (w = v));
    weld[v] = w;
  }
  return weld;
}

/**
 * The edges the cut opened (closed in the source mesh: a head's eyelid
 * openings are left out), each as [from, to] in the order its triangle
 * runs, in the cut's vertex indices.
 */
function openEdges(geo: BufferGeometry, source: SkinnedMesh, sourceIndex: readonly number[]): [number, number][] {
  const index = geo.getIndex()!;
  const weld = weldByPosition(geo);
  const pos = geo.getAttribute('position');
  const key = (x: number, y: number, z: number) => `${x.toFixed(5)},${y.toFixed(5)},${z.toFixed(5)}`;
  const edgeKey = (a: number, b: number) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  const edges = new Map<string, { n: number; from: number; to: number }>();
  for (let t = 0; t < index.count; t += 3) {
    for (let e = 0; e < 3; e++) {
      const from = index.getX(t + e);
      const to = index.getX(t + ((e + 1) % 3));
      const k = edgeKey(weld[from]!, weld[to]!);
      const seen = edges.get(k);
      if (seen) seen.n++;
      else edges.set(k, { n: 1, from, to });
    }
  }
  // The same edges counted on the whole source mesh: an edge open there was open before the cut.
  const sPos = source.geometry.getAttribute('position');
  const sIndex = source.geometry.getIndex();
  const sWeld = new Map<number, number>();
  sourceIndex.forEach((src, i) => sWeld.set(src, weld[i]!));
  const keptAt = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) keptAt.set(key(pos.getX(i), pos.getY(i), pos.getZ(i)), weld[i]!);
  const welded = (src: number) => sWeld.get(src) ?? keptAt.get(key(sPos.getX(src), sPos.getY(src), sPos.getZ(src)));
  const sourceEdges = new Map<string, number>();
  const sTris = sIndex ? sIndex.count / 3 : sPos.count / 3;
  for (let t = 0; t < sTris; t++) {
    const c = [0, 1, 2].map((k) => welded(sIndex ? sIndex.getX(t * 3 + k) : t * 3 + k));
    for (let e = 0; e < 3; e++) {
      const a = c[e];
      const b = c[(e + 1) % 3];
      if (a === undefined || b === undefined) continue;
      const k = edgeKey(a, b);
      if (edges.has(k)) sourceEdges.set(k, (sourceEdges.get(k) ?? 0) + 1);
    }
  }
  const out: [number, number][] = [];
  for (const [k, e] of edges) if (e.n === 1 && (sourceEdges.get(k) ?? 0) >= 2) out.push([e.from, e.to]);
  return out;
}

/**
 * Grows a neck from a head's cut: the longest open loop is carried down
 * `HEAD_NECK_LENGTH` along `down` in rings, widening by `NECK_FLARE`, and
 * closed at the bottom. Each new vertex copies the loop vertex above it
 * (texture, morphs: the neck's thickness), skinned to the neck bone.
 */
function growNeck(cut: Cut, open: readonly [number, number][], down: Vector3): void {
  const geo = cut.geometry;
  const weld = weldByPosition(geo);
  // Chain the open edges into loops (by welded vertex) and keep the longest.
  const next = new Map<number, [number, number]>();
  for (const e of open) next.set(weld[e[0]]!, e);
  const used = new Set<number>();
  let loop: [number, number][] = [];
  for (const start of next.keys()) {
    if (used.has(start)) continue;
    const l: [number, number][] = [];
    for (let w: number | undefined = start; w !== undefined && !used.has(w); ) {
      used.add(w);
      const e = next.get(w);
      if (!e) break;
      l.push(e);
      w = weld[e[1]]!;
    }
    if (l.length > loop.length) loop = l;
  }
  const n = loop.length;
  if (n < 3) return;
  const pos = geo.getAttribute('position');
  const ring0 = loop.map(([a]) => new Vector3().fromBufferAttribute(pos, a));
  const c = ring0.reduce((s, p) => s.add(p), new Vector3()).divideScalar(n);
  const oldCount = pos.count;
  const added = n * NECK_RINGS + 1;
  const rep = (i: number) => loop[i]![0]; // the loop vertex a new vertex copies
  // Positions of the new rings and the bottom's middle.
  const ringAt = (t: number, i: number) => ring0[i]!.clone().sub(c).multiplyScalar(1 + NECK_FLARE * t).add(c).addScaledVector(down, HEAD_NECK_LENGTH * t);
  const bottom = c.clone().addScaledVector(down, HEAD_NECK_LENGTH + 0.012);
  const grown = (attr: BufferAttribute | InterleavedBufferAttribute) => {
    const size = attr.itemSize;
    const arr = new Float32Array((oldCount + added) * size);
    for (let v = 0; v < oldCount; v++) for (let k = 0; k < size; k++) arr[v * size + k] = attr.getComponent(v, k);
    let v = oldCount;
    for (let j = 1; j <= NECK_RINGS; j++) for (let i = 0; i < n; i++, v++) for (let k = 0; k < size; k++) arr[v * size + k] = attr.getComponent(rep(i), k);
    for (let k = 0; k < size; k++) arr[v * size + k] = attr.getComponent(rep(0), k);
    return arr;
  };
  for (const [name, attr] of Object.entries(geo.attributes)) {
    const a = attr as BufferAttribute;
    const arr = grown(a);
    const size = a.itemSize;
    let v = oldCount;
    const setVec = (target: Vector3) => {
      arr[v * size] = target.x;
      arr[v * size + 1] = target.y;
      arr[v * size + 2] = target.z;
    };
    if (name === 'position') {
      for (let j = 1; j <= NECK_RINGS; j++) for (let i = 0; i < n; i++, v++) setVec(ringAt(j / NECK_RINGS, i));
      setVec(bottom);
    } else if (name === 'normal') {
      const nrm = new Vector3();
      const radial = new Vector3();
      for (let j = 1; j <= NECK_RINGS; j++)
        for (let i = 0; i < n; i++, v++) {
          const t = j / NECK_RINGS;
          radial.copy(ring0[i]!).sub(c);
          radial.addScaledVector(down, -radial.dot(down)).normalize();
          nrm.fromBufferAttribute(a, loop[i]![0]).lerp(radial, Math.min(1, t * 2)).normalize();
          setVec(nrm);
        }
      setVec(down);
    } else if (name === 'skinIndex' || name === 'skinWeight') {
      for (; v < oldCount + added; v++) for (let k = 0; k < size; k++) arr[v * size + k] = name === 'skinWeight' && k === 0 ? 1 : 0;
    }
    const Ctor = (a.array as TypedArray).constructor as new (x: ArrayLike<number>) => TypedArray;
    geo.setAttribute(name, new BufferAttribute(name === 'skinIndex' ? new Uint16Array(arr) : a.array instanceof Float32Array ? arr : new Ctor(arr), size, a.normalized));
  }
  for (const [name, list] of Object.entries(geo.morphAttributes) as [keyof BufferGeometry['morphAttributes'], (BufferAttribute | InterleavedBufferAttribute)[]][]) {
    geo.morphAttributes[name] = list.map((m) => {
      const copy = new Float32BufferAttribute(grown(m), m.itemSize);
      copy.name = m.name;
      return copy;
    });
  }
  // Rings of quads, in the winding of the triangles above the cut (an open edge a→b is crossed b→a).
  const tris: number[] = Array.from(geo.getIndex()!.array as ArrayLike<number>);
  const ringIndex = (j: number, i: number) => (j === 0 ? loop[i]![0] : oldCount + (j - 1) * n + i);
  const ringIndexTo = (j: number, i: number) => (j === 0 ? loop[i]![1] : oldCount + (j - 1) * n + ((i + 1) % n));
  for (let j = 1; j <= NECK_RINGS; j++)
    for (let i = 0; i < n; i++) {
      const a = ringIndex(j - 1, i);
      const b = ringIndexTo(j - 1, i);
      const a2 = ringIndex(j, i);
      const b2 = ringIndexTo(j, i);
      tris.push(b, a, a2, b, a2, b2);
    }
  const centre = oldCount + added - 1;
  for (let i = 0; i < n; i++) tris.push(ringIndexTo(NECK_RINGS, i), ringIndex(NECK_RINGS, i), centre);
  geo.setIndex(tris);
  geo.computeBoundingSphere();
  // The new vertices come from the loop's vertices (for diagnostics, as the source vertex above them).
  for (let j = 1; j <= NECK_RINGS; j++) for (let i = 0; i < n; i++) cut.sourceIndex.push(cut.sourceIndex[loop[i]![0]]!);
  cut.sourceIndex.push(cut.sourceIndex[loop[0]![0]]!);
}

/**
 * Fits a sphere over the open edge loop(s) the cut made (an arm's shoulder),
 * in root-bone local space.
 */
function shoulderCap(geo: BufferGeometry, upperInverse: Matrix4, bindMatrix: Matrix4, source: SkinnedMesh, sourceIndex: readonly number[]): ArmTemplate['cap'] {
  const pos = geo.getAttribute('position');
  const boundary = new Set<number>();
  const weld = weldByPosition(geo);
  for (const [a, b] of openEdges(geo, source, sourceIndex)) {
    boundary.add(weld[a]!);
    boundary.add(weld[b]!);
  }
  if (boundary.size < 3) return null;
  const toLocal = new Matrix4().multiplyMatrices(upperInverse, bindMatrix);
  const pts = [...boundary].map((v) => new Vector3(pos.getX(v), pos.getY(v), pos.getZ(v)).applyMatrix4(toLocal));
  const center = pts.reduce((s, p) => s.add(p), new Vector3()).divideScalar(pts.length);
  const radius = pts.reduce((s, p) => s + p.distanceTo(center), 0) / pts.length;
  // Into the arm: from the cut towards the centroid of the whole arm.
  const mid = new Vector3();
  for (let v = 0; v < pos.count; v++) mid.add(new Vector3(pos.getX(v), pos.getY(v), pos.getZ(v)).applyMatrix4(toLocal));
  mid.divideScalar(pos.count);
  const axis = mid.sub(center).normalize();
  const uvAttr = geo.getAttribute('uv');
  let uv: [number, number] | null = null;
  if (uvAttr) {
    // A real skin texel: the edge vertex whose UV is nearest the edge's median UV (a mean could fall
    // between texture islands, where the atlas is not skin).
    const us = [...boundary].map((v) => uvAttr.getX(v)).sort((a, b) => a - b);
    const vs = [...boundary].map((v) => uvAttr.getY(v)).sort((a, b) => a - b);
    const mu = us[us.length >> 1]!;
    const mv = vs[vs.length >> 1]!;
    let best = Infinity;
    for (const v of boundary) {
      const d = (uvAttr.getX(v) - mu) ** 2 + (uvAttr.getY(v) - mv) ** 2;
      if (d < best) {
        best = d;
        uv = [uvAttr.getX(v), uvAttr.getY(v)];
      }
    }
  }
  return { center, radius, axis, uv };
}

// ---- attachment maths --------------------------------------------------------

const _m = new Matrix4();
const _inv = new Matrix4();
const _q = new Quaternion();
const _p = new Vector3();
const _s = new Vector3();

/**
 * Rotation of a limb's mounted frame relative to the figure (side-symmetric
 * attach angles): an arm's in the shoulder's axes; a head's in the neck's
 * ([nod, turn out, tilt out], mirrored on the right).
 */
export function mountRotation(side: 'L' | 'R', rotation: readonly [number, number, number], target = new Quaternion(), kind: LimbKind = 'arm'): Quaternion {
  if (kind === 'head') {
    const m = side === 'L' ? 1 : -1;
    return jointRotationToQuaternion('neck', { x: rotation[0], y: m * rotation[1], z: m * rotation[2] }, target);
  }
  const r: JointRotation = { x: rotation[0], y: rotation[1], z: rotation[2] };
  return jointRotationToQuaternion(`upperArm.${side}`, r, target);
}

/** Rest matrix (figure space) of the socket a limb hangs from: root joint + offset, mount rotation, size. */
export function socketMatrixInFigure(template: Pick<ArmTemplate, 'side' | 'shoulder'> & { kind?: LimbKind }, attach: LimbAttach, target = new Matrix4()): Matrix4 {
  const sx = template.side === 'L' ? 1 : -1;
  _p.set(template.shoulder.x + sx * attach.offset[0], template.shoulder.y + attach.offset[1], template.shoulder.z + attach.offset[2]);
  mountRotation(template.side, attach.rotation, _q, template.kind);
  _s.setScalar(attach.scale);
  return target.compose(_p, _q, _s);
}

// ---- runtime instance ----------------------------------------------------------

export interface JointHandle {
  bone: Bone;
  /** Parent's rest rotation in the joint's frame space (see applyPose). */
  P: Quaternion;
  /** Source mesh rest rotation of this joint in figure space, for attachment anchors. */
  anchor: Quaternion;
}

/** One additional arm or head in the scene: socket, cloned chain and skinned mesh(es). */
export class LimbRig {
  readonly socket = new Object3D();
  readonly bones: Bone[];
  readonly byId = new Map<CanonicalJointId, Bone>();
  readonly jointOfBone = new Map<Bone, CanonicalJointId>();
  readonly mesh: SkinnedMesh;
  /** The template's further meshes (a head's eyes and brows), on the same bones. */
  readonly pieces: SkinnedMesh[];
  /** Closes the cut at the shoulder (rigid with the upper arm). */
  readonly cap: Mesh | null;
  readonly template: ArmTemplate;
  /** The side it is mounted on (an arm's is its template's). */
  readonly side: 'L' | 'R';
  private parentRest = new Matrix4();
  private readonly anchors = new Map<CanonicalJointId, Quaternion>();

  constructor(template: ArmTemplate, material: Material, limbId: string, side: 'L' | 'R' = template.side) {
    this.template = template;
    this.side = side;
    this.socket.name = `limb-socket:${limbId}`;
    this.bones = template.bones.map((b) => {
      const bone = new Bone();
      bone.name = `${limbId}:${b.name}`;
      bone.position.copy(b.position);
      bone.quaternion.copy(b.rest);
      bone.scale.copy(b.scale);
      return bone;
    });
    template.bones.forEach((b, i) => {
      const bone = this.bones[i]!;
      (b.parent < 0 ? this.socket : this.bones[b.parent]!).add(bone);
      if (b.id) {
        this.byId.set(b.id, bone);
        this.jointOfBone.set(bone, b.id);
        // Anchor frame = the source joint's figure axes (P · rest), turned by the mount.
        this.anchors.set(b.id, b.parent < 0 ? b.rest.clone() : b.P.clone().multiply(b.rest));
      }
    });
    this.mesh = new SkinnedMesh(template.geometry, material);
    this.mesh.name = `limb:${limbId}`;
    this.mesh.userData.limbId = limbId;
    this.mesh.bindMode = 'attached';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.socket.add(this.mesh);
    this.mesh.bind(new Skeleton(this.bones, template.boneInverses.map((m) => m.clone())), template.bindMatrix);
    this.pieces = template.pieces.map((piece, i) => {
      const m = new SkinnedMesh(piece.geometry, piece.source.material);
      m.name = `limb-piece:${limbId}:${i}`;
      m.userData.limbId = limbId;
      m.bindMode = 'attached';
      m.frustumCulled = false;
      m.castShadow = true;
      m.receiveShadow = true;
      this.socket.add(m);
      m.bind(new Skeleton(this.bones, piece.boneInverses.map((b) => b.clone())), piece.bindMatrix);
      return m;
    });
    if (template.cap) {
      const { center, radius, axis, uv } = template.cap;
      const geo = new SphereGeometry(radius * 1.04, 20, 14);
      if (uv) {
        // One texel of shoulder skin everywhere (the sphere's own UVs would show the whole atlas).
        const a = geo.getAttribute('uv');
        for (let i = 0; i < a.count; i++) a.setXY(i, uv[0], uv[1]);
        a.needsUpdate = true;
      }
      this.cap = new Mesh(geo, material);
      // Flattened along the arm and nudged into it: closes the cut without a ball standing out of the back.
      this.cap.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), axis);
      this.cap.scale.set(1, 0.45, 1);
      this.cap.position.copy(center).addScaledVector(axis, radius * 0.12);
      this.cap.name = `limb-cap:${limbId}`;
      this.cap.userData.limbId = limbId;
      this.cap.userData.jointId = template.bones[0]!.id;
      this.cap.castShadow = true;
      this.bones[0]!.add(this.cap);
    } else {
      this.cap = null;
    }
  }

  /** The skin material; each piece takes its own mesh's current material (the eyes', the brows'). */
  setMaterial(material: Material): void {
    this.mesh.material = material;
    if (this.cap) this.cap.material = material;
    this.template.pieces.forEach((p, i) => (this.pieces[i]!.material = p.source.material));
  }

  /** Every skinned mesh of the limb. */
  get meshes(): SkinnedMesh[] {
    return [this.mesh, ...this.pieces];
  }

  /** Invalidate skinned bounds after a change so picking recomputes them lazily. */
  markBoundsDirty(): void {
    for (const mesh of this.meshes) {
      const m = mesh as unknown as { boundingSphere: unknown; boundingBox: unknown };
      m.boundingSphere = null;
      m.boundingBox = null;
    }
  }

  /** Hangs the socket from a torso bone whose rest matrix (figure space) is `parentRestInFigure`. */
  mount(parent: Object3D, parentRestInFigure: Matrix4): void {
    this.parentRest.copy(parentRestInFigure);
    if (this.socket.parent !== parent) parent.add(this.socket);
  }

  setAttach(attach: LimbAttach): void {
    socketMatrixInFigure({ kind: this.template.kind, side: this.side, shoulder: this.template.shoulder }, attach, _m);
    _m.premultiply(_inv.copy(this.parentRest).invert());
    _m.decompose(this.socket.position, this.socket.quaternion, this.socket.scale);
  }

  /** Same formula as the base rig (local = P⁻¹·q·P·rest), in the mounted frame. */
  applyPose(pose: Pose): void {
    this.template.bones.forEach((b, i) => {
      const bone = this.bones[i]!;
      const r = b.id ? pose[b.id] : undefined;
      if (b.id && r && hasJointFrame(b.id) && (r.x !== 0 || r.y !== 0 || r.z !== 0)) {
        jointRotationToQuaternion(b.id, r, _q);
        bone.quaternion.copy(b.P).invert().multiply(_q).multiply(b.P).multiply(b.rest);
      } else {
        bone.quaternion.copy(b.rest);
      }
    });
  }

  handle(id: CanonicalJointId): JointHandle | null {
    const i = this.template.bones.findIndex((b) => b.id === id);
    if (i < 0) return null;
    return { bone: this.bones[i]!, P: this.template.bones[i]!.P, anchor: this.anchors.get(id)! };
  }

  /**
   * Follows the body's sculpt (Phase 5.5): arm length moves the elbow and
   * wrist along their bones, hand size scales the hand; a head follows the
   * head size and neck length; the mass morphs match the body. The limb's
   * own size (attach.scale) stays separate.
   */
  setShape(sizes: LimbSizes, influences: Record<string, number> | null): void {
    this.template.bones.forEach((b, i) => {
      const bone = this.bones[i]!;
      const base = b.id?.replace(/\.(L|R)$/, '');
      bone.position.copy(b.position);
      bone.scale.copy(b.scale);
      if (base === 'forearm' || base === 'hand') bone.position.multiplyScalar(sizes.armLength);
      if (base === 'hand') bone.scale.multiplyScalar(sizes.handSize);
      // A head follows the head size and neck length.
      if (base === 'head') {
        bone.position.multiplyScalar(sizes.neckLength);
        bone.scale.multiplyScalar(sizes.headSize);
      }
    });
    // The mass morphs match the body's (a head's expression is set apart, by `setFace`).
    for (const mesh of this.meshes) {
      const dict = mesh.morphTargetDictionary;
      const inf = mesh.morphTargetInfluences;
      if (dict && inf && influences) for (const [name, i] of Object.entries(dict)) if (name.startsWith('akriti:') && !name.startsWith('akriti:face-')) inf[i] = influences[name.slice(7)] ?? 0;
    }
  }

  /** Shows the figure's expression on a head (and its brows). */
  setFace(expression: FaceExpressionId | null, amount: number): void {
    for (const mesh of this.meshes) setFaceMorphs(mesh, expression, amount);
  }

  setVisible(visible: boolean): void {
    this.socket.visible = visible;
  }

  /** Detaches from the scene; the template geometry is shared and not disposed here. */
  dispose(): void {
    this.socket.removeFromParent();
    this.mesh.skeleton.dispose();
    this.cap?.geometry.dispose();
  }
}
