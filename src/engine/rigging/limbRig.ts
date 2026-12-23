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

/**
 * Additional arms (ADR 0004).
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
 */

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

export interface ArmTemplate {
  side: 'L' | 'R';
  geometry: BufferGeometry;
  /** For each template vertex, the source mesh vertex it came from (tests, diagnostics). */
  sourceIndex: Uint32Array;
  bones: ArmTemplateBone[];
  boneInverses: Matrix4[];
  bindMatrix: Matrix4;
  /** Rest position of the base upper arm (shoulder joint) in figure space. */
  shoulder: Vector3;
  /**
   * Closes the cut at the shoulder, in the upper-arm bone's local space: a
   * sphere over the cut's edge loop, flattened along `axis` (from the cut into
   * the arm) so it does not bulge out of the body. `uv` is the mean texture
   * coordinate of one of the cut's edge vertices: the cap samples the shoulder's own skin
   * there, not the whole texture atlas.
   */
  cap: { center: Vector3; radius: number; axis: Vector3; uv: [number, number] | null } | null;
}

/** Cuts a side's arm out of a skinned body mesh. Call with the rig binding of the same figure. */
export function buildArmTemplate(binding: RigBinding, mesh: SkinnedMesh, side: 'L' | 'R'): ArmTemplate | null {
  const upperId = `upperArm.${side}`;
  const upper = binding.bones.get(upperId);
  const restU = binding.restInRoot.get(upperId);
  const parentRestU = binding.parentRestInRoot.get(upperId);
  const restLocalU = binding.rest.get(upperId);
  if (!upper || !restU || !parentRestU || !restLocalU) return null;
  const skeleton = mesh.skeleton;
  if (!skeleton.bones.includes(upper)) return null;

  // Chain bones in parent-before-child order.
  const inSkeleton = new Set(skeleton.bones);
  const chain: Bone[] = [];
  upper.traverse((o) => {
    if ((o as Bone).isBone && inSkeleton.has(o as Bone)) chain.push(o as Bone);
  });
  const chainIndexOfBone = new Map(chain.map((b, i) => [b, i]));
  const chainIndexOfSkel = new Map<number, number>();
  skeleton.bones.forEach((b, i) => {
    const ci = chainIndexOfBone.get(b);
    if (ci !== undefined) chainIndexOfSkel.set(i, ci);
  });

  const geo = mesh.geometry;
  const skinIndex = geo.getAttribute('skinIndex');
  const skinWeight = geo.getAttribute('skinWeight');
  const position = geo.getAttribute('position');
  if (!skinIndex || !skinWeight || !position) return null;
  const vertexCount = position.count;

  // Share of each vertex's weight that is on the chain.
  const chainShare = new Float32Array(vertexCount);
  for (let v = 0; v < vertexCount; v++) {
    let on = 0;
    let all = 0;
    for (let k = 0; k < skinIndex.itemSize; k++) {
      const w = skinWeight.getComponent(v, k);
      all += w;
      if (chainIndexOfSkel.has(skinIndex.getComponent(v, k))) on += w;
    }
    chainShare[v] = all > 0 ? on / all : 0;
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
    if (chainShare[a]! < ARM_WEIGHT_THRESHOLD || chainShare[b]! < ARM_WEIGHT_THRESHOLD || chainShare[c]! < ARM_WEIGHT_THRESHOLD) continue;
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

  // Re-skin onto the chain: off-chain influence (shoulder blend) follows the upper arm.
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
  // Generated shape morphs (Phase 5.5) come along, so an extra arm takes the body's muscle and weight
  // (not the face's expressions: they never reach an arm).
  for (const [name, list] of Object.entries(geo.morphAttributes) as [keyof BufferGeometry['morphAttributes'], (BufferAttribute | InterleavedBufferAttribute)[]][]) {
    out.morphAttributes[name] = list.filter((a) => !a.name.startsWith('akriti:face-')).map((a) => {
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
  const boneInverses = chain.map((b) => skeleton.boneInverses[skeleton.bones.indexOf(b)]!.clone());

  return {
    side,
    geometry: out,
    sourceIndex: Uint32Array.from(sourceIndex),
    bones,
    boneInverses,
    bindMatrix: mesh.bindMatrix.clone(),
    shoulder,
    cap: shoulderCap(out, boneInverses[0]!, mesh.bindMatrix),
  };
}

/** Finds the open edge loop(s) of the cut and fits a sphere over them (upper-arm local space). */
function shoulderCap(geo: BufferGeometry, upperInverse: Matrix4, bindMatrix: Matrix4): ArmTemplate['cap'] {
  const pos = geo.getAttribute('position');
  const index = geo.getIndex()!;
  // Weld by position so UV seams are not mistaken for open edges.
  const keyOf = new Map<string, number>();
  const weld = new Int32Array(pos.count);
  for (let v = 0; v < pos.count; v++) {
    const k = `${pos.getX(v).toFixed(5)},${pos.getY(v).toFixed(5)},${pos.getZ(v).toFixed(5)}`;
    let w = keyOf.get(k);
    if (w === undefined) keyOf.set(k, (w = v));
    weld[v] = w;
  }
  const edges = new Map<string, number>();
  for (let t = 0; t < index.count; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = weld[index.getX(t + e)]!;
      const b = weld[index.getX(t + ((e + 1) % 3))]!;
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      edges.set(k, (edges.get(k) ?? 0) + 1);
    }
  }
  const boundary = new Set<number>();
  for (const [k, n] of edges) {
    if (n !== 1) continue;
    const [a, b] = k.split('_').map(Number);
    boundary.add(a!);
    boundary.add(b!);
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

/** Rotation of the arm's mounted frame relative to the figure (side-symmetric attach angles). */
export function mountRotation(side: 'L' | 'R', rotation: readonly [number, number, number], target = new Quaternion()): Quaternion {
  const r: JointRotation = { x: rotation[0], y: rotation[1], z: rotation[2] };
  return jointRotationToQuaternion(`upperArm.${side}`, r, target);
}

/** Rest matrix (figure space) of the socket an arm hangs from: shoulder + offset, mount rotation, length scale. */
export function socketMatrixInFigure(template: Pick<ArmTemplate, 'side' | 'shoulder'>, attach: LimbAttach, target = new Matrix4()): Matrix4 {
  const sx = template.side === 'L' ? 1 : -1;
  _p.set(template.shoulder.x + sx * attach.offset[0], template.shoulder.y + attach.offset[1], template.shoulder.z + attach.offset[2]);
  mountRotation(template.side, attach.rotation, _q);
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

/** One additional arm in the scene: socket, cloned chain and skinned mesh. */
export class LimbRig {
  readonly socket = new Object3D();
  readonly bones: Bone[];
  readonly byId = new Map<CanonicalJointId, Bone>();
  readonly jointOfBone = new Map<Bone, CanonicalJointId>();
  readonly mesh: SkinnedMesh;
  /** Closes the cut at the shoulder (rigid with the upper arm). */
  readonly cap: Mesh | null;
  readonly template: ArmTemplate;
  private parentRest = new Matrix4();
  private readonly anchors = new Map<CanonicalJointId, Quaternion>();

  constructor(template: ArmTemplate, material: Material, limbId: string) {
    this.template = template;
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

  setMaterial(material: Material): void {
    this.mesh.material = material;
    if (this.cap) this.cap.material = material;
  }

  /** Invalidate skinned bounds after a change so picking recomputes them lazily. */
  markBoundsDirty(): void {
    const m = this.mesh as unknown as { boundingSphere: unknown; boundingBox: unknown };
    m.boundingSphere = null;
    m.boundingBox = null;
  }

  /** Hangs the socket from a torso bone whose rest matrix (figure space) is `parentRestInFigure`. */
  mount(parent: Object3D, parentRestInFigure: Matrix4): void {
    this.parentRest.copy(parentRestInFigure);
    if (this.socket.parent !== parent) parent.add(this.socket);
  }

  setAttach(attach: LimbAttach): void {
    socketMatrixInFigure(this.template, attach, _m);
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
   * Follows the body's arm sculpt (Phase 5.5): arm length moves the elbow and
   * wrist along their bones, hand size scales the hand, and the mass morphs
   * match the body. The arm's own length scale (attach.scale) stays separate.
   */
  setShape(armLength: number, handSize: number, influences: Record<string, number> | null): void {
    this.template.bones.forEach((b, i) => {
      const bone = this.bones[i]!;
      const base = b.id?.replace(/\.(L|R)$/, '');
      bone.position.copy(b.position);
      bone.scale.copy(b.scale);
      if (base === 'forearm' || base === 'hand') bone.position.multiplyScalar(armLength);
      if (base === 'hand') bone.scale.multiplyScalar(handSize);
    });
    const dict = this.mesh.morphTargetDictionary;
    const inf = this.mesh.morphTargetInfluences;
    if (dict && inf && influences) for (const [name, i] of Object.entries(dict)) if (name.startsWith('akriti:')) inf[i] = influences[name.slice(7)] ?? 0;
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
