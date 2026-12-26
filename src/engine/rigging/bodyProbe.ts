import { Matrix3, Matrix4, Vector3, type Bone, type Object3D, type SkinnedMesh } from 'three';
import type { Pose, Vec3 } from '../../types/pose';
import { lowestSkinnedPoint } from './grounding';
import { applyPose, type RigBinding } from './rigBinding';

/**
 * Measurements on a figure's real skinned mesh: joint positions, the palms,
 * fingertips, soles, skin points near a body part. Shared by the pose lab
 * (Node tests and authoring) and the running app (contact solving, collision,
 * fitting), so both measure exactly the same thing.
 *
 * Coordinates are figure space: metres, +X = figure's left, +Y up, +Z = facing
 * direction; the floor is y = 0 once the pose is grounded. In the app the
 * figure's placement (move / rotate / scale) is undone first.
 *
 * `set()` poses the skeleton it measures. In the app that skeleton is the one
 * on screen, so callers put the stored pose back when they are done (all
 * within one frame, so nothing flickers).
 */

export type BodySide = 'L' | 'R';
export type ProbeDigit = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';

export interface Palm {
  /** Point on the palm's skin surface, centre of the palm. */
  surface: Vector3;
  /** Unit vector the palm faces (out of the palm). */
  normal: Vector3;
  /** Unit vector from wrist towards the finger roots. */
  fingers: Vector3;
}

export interface BodyProbe {
  binding: RigBinding;
  meshes: SkinnedMesh[];
  /** The body's main skinned mesh. */
  body: SkinnedMesh;
  /** Applies a pose; `hips` 'ground' rests the lowest skin point on the floor. */
  set(joints: Pose, hips?: Vec3 | 'ground'): void;
  pos(jointId: string): Vector3;
  /** A joint's bone matrix in figure space (a new matrix). */
  boneMatrix(jointId: string): Matrix4;
  /** Any bone's matrix in figure space (e.g. an extra arm's), for the skeleton as currently posed. */
  figureMatrixOf(bone: Bone): Matrix4;
  /** Figure space → world (the figure's placement). */
  figureToWorld(): Matrix4;
  palm(side: BodySide): Palm;
  /** Fingertip estimate: past the last joint by most of the last phalanx. */
  tip(digit: ProbeDigit, side: BodySide): Vector3;
  /** Lowest skin point (all meshes). */
  lowest(): number;
  /** Lowest skin point estimated from every `stride`th vertex of the body (fast, for solvers). */
  lowestApprox(stride?: number): number;
  /** Skinned vertices mostly weighted to a joint. */
  vertsOf(jointId: string, minWeight?: number): Vector3[];
  /** Vertex indices of the body mesh weighted to a joint (cached). */
  vertexIndices(jointId: string, minWeight: number): number[];
  /** Positions of body-mesh vertices by index. */
  vertices(indices: readonly number[]): Vector3[];
  /** Lowest figure-space height among body-mesh vertices (no allocation; for solvers). */
  minY(indices: readonly number[]): number;
  /** Distance from a figure-space point to the nearest of these body-mesh vertices (no allocation). */
  minDistance(indices: readonly number[], point: Vector3): number;
  /** Body-mesh vertex indices of the skin round a knee (shin skin within 9 cm of the knee, found at rest). */
  kneeIndices(side: BodySide): number[];
  /** Body-mesh vertex indices of a forearm's skin, elbow to wrist (every other vertex). */
  forearmIndices(side: BodySide): number[];
  /** Body-mesh vertex indices of a foot's sole (foot and toes, found at rest as the lowest skin of the foot). */
  soleIndices(side: BodySide): number[];
  /** Skin points with outward normals; valid in the rest pose only, where skinned and bind geometry coincide. */
  restSurfaceOf(jointId: string, minWeight?: number): { p: Vector3; n: Vector3 }[];
}

/** Builds a probe over a bound skeleton and its skinned meshes. The rest-pose palm depth is measured here. */
export function createBodyProbe(root: Object3D, binding: RigBinding, meshes: SkinnedMesh[]): BodyProbe {
  const body = [...meshes].sort((a, b) => b.geometry.getAttribute('position').count - a.geometry.getAttribute('position').count)[0]!;
  const indexCache = new Map<string, number[]>();
  const toFigure = new Matrix4();
  const toFigureFromMesh = new Matrix4();

  // Figure space = the root's parent space (identity in the lab).
  const refresh = () => {
    root.updateMatrixWorld(true);
    if (root.parent) toFigure.copy(root.parent.matrixWorld).invert();
    else toFigure.identity();
    toFigureFromMesh.multiplyMatrices(toFigure, body.matrixWorld);
  };

  const pos = (id: string) => {
    const bone = binding.bones.get(id);
    if (!bone) throw new Error(`No joint ${id}`);
    bone.updateWorldMatrix(true, false);
    return new Vector3().setFromMatrixPosition(bone.matrixWorld).applyMatrix4(toFigure);
  };

  function vertexIndices(jointId: string, minWeight: number): number[] {
    const key = `${jointId}@${minWeight}`;
    let list = indexCache.get(key);
    if (!list) {
      const bone = binding.bones.get(jointId);
      if (!bone) throw new Error(`No joint ${jointId}`);
      const bi = body.skeleton.bones.indexOf(bone);
      const si = body.geometry.getAttribute('skinIndex');
      const sw = body.geometry.getAttribute('skinWeight');
      list = [];
      for (let v = 0; v < si.count; v++) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (si.getComponent(v, k) === bi) w += sw.getComponent(v, k);
        if (w >= minWeight) list.push(v);
      }
      indexCache.set(key, list);
    }
    return list;
  }

  const vertices = (indices: readonly number[]) => indices.map((v) => body.getVertexPosition(v, new Vector3()).applyMatrix4(toFigureFromMesh));
  const scratch = new Vector3();
  const minY = (indices: readonly number[]) => {
    let min = Infinity;
    for (const v of indices) {
      const y = body.getVertexPosition(v, scratch).applyMatrix4(toFigureFromMesh).y;
      if (y < min) min = y;
    }
    return min;
  };

  function rawPalm(side: BodySide) {
    const wrist = pos(`hand.${side}`);
    const middle = pos(`middle1.${side}`);
    const fingers = middle.clone().sub(wrist).normalize();
    const across = pos(`index1.${side}`).sub(pos(`pinky1.${side}`)).normalize();
    // L: fingers × across faces the palm; R is the mirror image.
    const normal = side === 'L' ? fingers.clone().cross(across) : across.clone().cross(fingers);
    normal.sub(fingers.clone().multiplyScalar(normal.dot(fingers))).normalize();
    return { wrist, middle, fingers, normal };
  }

  const set = (joints: Pose, hips: Vec3 | 'ground' = 'ground') => {
    if (hips === 'ground') {
      applyPose(binding, joints, [0, 0, 0]);
      const low = lowestSkinnedPoint(root, meshes);
      applyPose(binding, joints, [0, -low, 0]);
    } else {
      applyPose(binding, joints, hips);
    }
    refresh();
  };

  // Palm skin depth below the hand bone axis, measured at rest on this body.
  applyPose(binding, {});
  refresh();
  const palmDepth = { L: 0, R: 0 };
  for (const side of ['L', 'R'] as const) {
    const wrist = pos(`hand.${side}`);
    const n = rawPalm(side).normal;
    for (const v of vertices(vertexIndices(`hand.${side}`, 0.6))) palmDepth[side] = Math.max(palmDepth[side], v.clone().sub(wrist).dot(n));
  }
  const knees = { L: [] as number[], R: [] as number[] };
  for (const side of ['L', 'R'] as const) {
    const k = pos(`shin.${side}`);
    const idx = vertexIndices(`shin.${side}`, 0.3);
    const ps = vertices(idx);
    knees[side] = idx.filter((_, i) => ps[i]!.distanceTo(k) < 0.09);
  }
  const forearms = { L: [] as number[], R: [] as number[] };
  for (const side of ['L', 'R'] as const) forearms[side] = vertexIndices(`forearm.${side}`, 0.3).filter((_, i) => i % 2 === 0);
  const soles = { L: [] as number[], R: [] as number[] };
  for (const side of ['L', 'R'] as const) {
    const idx = [...new Set([...vertexIndices(`foot.${side}`, 0.3), ...vertexIndices(`toes.${side}`, 0.3)])];
    const ps = vertices(idx);
    const minY = Math.min(...ps.map((p) => p.y));
    soles[side] = idx.filter((_, i) => ps[i]!.y < minY + 0.015);
  }

  return {
    binding,
    meshes,
    body,
    set,
    pos,
    boneMatrix(id) {
      const bone = binding.bones.get(id);
      if (!bone) throw new Error(`No joint ${id}`);
      bone.updateWorldMatrix(true, false);
      return new Matrix4().multiplyMatrices(toFigure, bone.matrixWorld);
    },
    figureMatrixOf(bone) {
      bone.updateWorldMatrix(true, false);
      return new Matrix4().multiplyMatrices(toFigure, bone.matrixWorld);
    },
    figureToWorld() {
      refresh();
      return toFigure.clone().invert();
    },
    palm(side) {
      const { wrist, middle, fingers, normal } = rawPalm(side);
      // Centre of the palm: 55% of the way to the finger roots, on the skin.
      const surface = wrist.lerp(middle, 0.55).add(normal.clone().multiplyScalar(palmDepth[side]));
      return { surface, normal, fingers };
    },
    tip(digit, side) {
      const a = pos(`${digit}2.${side}`);
      const b = pos(`${digit}3.${side}`);
      return b.clone().add(b.clone().sub(a).multiplyScalar(digit === 'thumb' ? 0.85 : 0.9));
    },
    lowest: () => {
      const y = lowestSkinnedPoint(root, meshes);
      refresh();
      // lowestSkinnedPoint measures in the root's frame; the root sits at the figure origin.
      return y;
    },
    lowestApprox(stride = 6) {
      refresh();
      const count = body.geometry.getAttribute('position').count;
      const v = new Vector3();
      let min = Infinity;
      for (let i = 0; i < count; i += stride) {
        body.getVertexPosition(i, v).applyMatrix4(toFigureFromMesh);
        if (v.y < min) min = v.y;
      }
      return min;
    },
    vertsOf(jointId, minWeight = 0.5) {
      refresh();
      return vertices(vertexIndices(jointId, minWeight));
    },
    vertexIndices,
    vertices,
    soleIndices: (side) => soles[side],
    minY,
    minDistance(indices, point) {
      let best = Infinity;
      for (const v of indices) {
        const d = body.getVertexPosition(v, scratch).applyMatrix4(toFigureFromMesh).distanceToSquared(point);
        if (d < best) best = d;
      }
      return Math.sqrt(best);
    },
    kneeIndices: (side) => knees[side],
    forearmIndices: (side) => forearms[side],
    restSurfaceOf(jointId, minWeight = 0.5) {
      refresh();
      const normals = body.geometry.getAttribute('normal');
      const nm = new Matrix3().getNormalMatrix(toFigureFromMesh);
      return vertexIndices(jointId, minWeight).map((v) => ({
        p: body.getVertexPosition(v, new Vector3()).applyMatrix4(toFigureFromMesh),
        n: new Vector3().fromBufferAttribute(normals, v).applyMatrix3(nm).normalize(),
      }));
    },
  };
}

// ---- measurements built on a probe -----------------------------------------

/** Heights above the floor of a foot's heel, toes, inner and outer edges (lowest skin points). */
export function soleHeights(probe: BodyProbe, side: BodySide) {
  const foot = probe.vertsOf(`foot.${side}`, 0.5);
  const toes = probe.vertsOf(`toes.${side}`, 0.5);
  const ankle = probe.pos(`foot.${side}`);
  const fwd = probe.pos(`toes.${side}`).sub(ankle);
  fwd.y = 0;
  fwd.normalize();
  const minY = (ps: Vector3[]) => ps.reduce((m, p) => Math.min(m, p.y), Infinity);
  const outward = new Vector3(0, 1, 0).cross(fwd).multiplyScalar(side === 'L' ? 1 : -1);
  const all = [...foot, ...toes];
  return {
    heel: minY(foot.filter((p) => p.clone().sub(ankle).dot(fwd) < 0)),
    toe: minY(toes),
    inner: minY(all.filter((p) => p.clone().sub(ankle).dot(outward) < 0)),
    outer: minY(all.filter((p) => p.clone().sub(ankle).dot(outward) >= 0)),
  };
}

/** Lowest skin point of a knee (shin vertices near the knee joint). */
export function kneeHeight(probe: BodyProbe, side: BodySide): number {
  return probe.minY(probe.kneeIndices(side));
}

/** Distance from a point to the nearest skin vertex weighted to any of the joints. */
export function skinDistance(probe: BodyProbe, point: Vector3, joints: string[]): number {
  let best = Infinity;
  for (const j of joints) best = Math.min(best, probe.minDistance(probe.vertexIndices(j, 0.3), point));
  return best;
}

/** Lowest skin point among vertices weighted to the joints. */
export function lowestOf(probe: BodyProbe, joints: string[]): number {
  return Math.min(...joints.flatMap((j) => probe.vertsOf(j, 0.3).map((q) => q.y)));
}
