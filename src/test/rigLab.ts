/**
 * Pose lab (tests and authoring, node only): a bundled body with its real
 * skeleton AND skinned mesh, so poses can be measured exactly as the app
 * renders them — joint positions, palm placement and facing, the lowest point
 * of the skin. Used by the preset contact tests and to solve contact poses
 * (palms together, hands on thighs…) per body instead of guessing values.
 *
 * Coordinates are figure space at the figure's rest placement: metres,
 * +X = figure's left, +Y up, +Z = facing direction, floor at y = 0 once grounded.
 */
import { Matrix3, Vector3, type SkinnedMesh } from 'three';
import { getBodyModel } from '../data/models/bodyModels';
import { lowestSkinnedPoint } from '../engine/rigging/grounding';
import { applyPose, bindRig, type RigBinding } from '../engine/rigging/rigBinding';
import { UE_MANNEQUIN_MAPPING } from '../engine/rigging/rigMappings';
import type { Pose, Vec3 } from '../types/pose';
import { findSkinnedMeshes, loadSkeletonFromGlb } from './glbSkeleton';

export interface Palm {
  /** Point on the palm's skin surface, centre of the palm. */
  surface: Vector3;
  /** Unit vector the palm faces (out of the palm). */
  normal: Vector3;
  /** Unit vector from wrist towards the finger roots. */
  fingers: Vector3;
}

export interface Lab {
  bodyId: string;
  binding: RigBinding;
  meshes: SkinnedMesh[];
  /** Applies a pose; `hips` defaults to the pose being grounded (lowest skin point at y = 0). */
  set(joints: Pose, hips?: Vec3 | 'ground'): void;
  pos(jointId: string): Vector3;
  palm(side: 'L' | 'R'): Palm;
  lowest(): number;
  /** Skinned vertices mostly weighted to a joint, in figure space (for contact checks). */
  vertsOf(jointId: string, minWeight?: number): Vector3[];
  /**
   * Skin points with their outward normals, for signed distances. Valid in the
   * rest pose only (`set({}, …)`), where skinned and bind geometry coincide.
   */
  restSurfaceOf(jointId: string, minWeight?: number): { p: Vector3; n: Vector3 }[];
}

const cache = new Map<string, Promise<Lab>>();

export function loadLab(bodyId: string): Promise<Lab> {
  let p = cache.get(bodyId);
  if (!p) {
    p = build(bodyId);
    cache.set(bodyId, p);
  }
  return p;
}

async function build(bodyId: string): Promise<Lab> {
  const model = getBodyModel(bodyId);
  if (!model) throw new Error(`Unknown body ${bodyId}`);
  const root = await loadSkeletonFromGlb(model.path, { meshes: true });
  const binding = bindRig(root, UE_MANNEQUIN_MAPPING);
  const meshes = findSkinnedMeshes(root);
  const body = [...meshes].sort((a, b) => b.geometry.getAttribute('position').count - a.geometry.getAttribute('position').count)[0]!;

  const indexCache = new Map<string, number[]>();
  const pos = (id: string) => {
    const bone = binding.bones.get(id);
    if (!bone) throw new Error(`No joint ${id}`);
    bone.updateWorldMatrix(true, false);
    return new Vector3().setFromMatrixPosition(bone.matrixWorld);
  };

  // Palm skin depth below the hand bone axis, measured at rest on this body.
  applyPose(binding, {});
  root.updateMatrixWorld(true);
  const palmDepth = { L: 0, R: 0 };
  for (const side of ['L', 'R'] as const) {
    const wrist = pos(`hand.${side}`);
    const n = rawPalm(side).normal;
    for (const v of vertsOf(`hand.${side}`, 0.6)) palmDepth[side] = Math.max(palmDepth[side], v.clone().sub(wrist).dot(n));
  }

  function rawPalm(side: 'L' | 'R') {
    const wrist = pos(`hand.${side}`);
    const middle = pos(`middle1.${side}`);
    const fingers = middle.clone().sub(wrist).normalize();
    const across = pos(`index1.${side}`).sub(pos(`pinky1.${side}`)).normalize();
    // L: fingers × across faces the palm; R is the mirror image.
    const normal = side === 'L' ? fingers.clone().cross(across) : across.clone().cross(fingers);
    normal.sub(fingers.clone().multiplyScalar(normal.dot(fingers))).normalize();
    return { wrist, middle, fingers, normal };
  }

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

  function vertsOf(jointId: string, minWeight = 0.5): Vector3[] {
    root.updateMatrixWorld(true);
    return vertexIndices(jointId, minWeight).map((v) => body.getVertexPosition(v, new Vector3()).applyMatrix4(body.matrixWorld));
  }

  function restSurfaceOf(jointId: string, minWeight = 0.5) {
    root.updateMatrixWorld(true);
    const normals = body.geometry.getAttribute('normal');
    const nm = new Matrix3().getNormalMatrix(body.matrixWorld);
    return vertexIndices(jointId, minWeight).map((v) => ({
      p: body.getVertexPosition(v, new Vector3()).applyMatrix4(body.matrixWorld),
      n: new Vector3().fromBufferAttribute(normals, v).applyMatrix3(nm).normalize(),
    }));
  }

  const lab: Lab = {
    bodyId,
    binding,
    meshes,
    set(joints, hips = 'ground') {
      if (hips === 'ground') {
        applyPose(binding, joints, [0, 0, 0]);
        const low = lowestSkinnedPoint(root, meshes);
        applyPose(binding, joints, [0, -low, 0]);
      } else {
        applyPose(binding, joints, hips);
      }
      root.updateMatrixWorld(true);
    },
    pos,
    palm(side) {
      const { wrist, middle, fingers, normal } = rawPalm(side);
      // Centre of the palm: 55% of the way to the finger roots, on the skin.
      const surface = wrist.lerp(middle, 0.55).add(normal.clone().multiplyScalar(palmDepth[side]));
      return { surface, normal, fingers };
    },
    lowest: () => lowestSkinnedPoint(root, meshes),
    vertsOf,
    restSurfaceOf,
  };
  return lab;
}

/** Minimises `f` over `x` within bounds (Nelder–Mead with clamping). Deterministic. */
export function minimise(f: (x: number[]) => number, x0: number[], bounds: [number, number][], iterations = 400): number[] {
  const clamp = (x: number[]) => x.map((v, i) => Math.min(bounds[i]![1], Math.max(bounds[i]![0], v)));
  const n = x0.length;
  let simplex = [clamp(x0)];
  for (let i = 0; i < n; i++) {
    const x = [...x0];
    x[i] = x[i]! + Math.max(5, (bounds[i]![1] - bounds[i]![0]) * 0.1);
    simplex.push(clamp(x));
  }
  let values = simplex.map(f);
  for (let it = 0; it < iterations; it++) {
    const order = values.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
    simplex = order.map(([, i]) => simplex[i]!);
    values = order.map(([v]) => v);
    const centroid = Array.from({ length: n }, (_, d) => simplex.slice(0, n).reduce((s, p) => s + p[d]!, 0) / n);
    const worst = simplex[n]!;
    const along = (t: number) => clamp(centroid.map((c, d) => c + t * (c - worst[d]!)));
    const xr = along(1);
    const fr = f(xr);
    if (fr < values[0]!) {
      const xe = along(2);
      const fe = f(xe);
      [simplex[n], values[n]] = fe < fr ? [xe, fe] : [xr, fr];
    } else if (fr < values[n - 1]!) {
      [simplex[n], values[n]] = [xr, fr];
    } else {
      const xc = along(-0.5);
      const fc = f(xc);
      if (fc < values[n]!) {
        [simplex[n], values[n]] = [xc, fc];
      } else {
        for (let i = 1; i <= n; i++) {
          simplex[i] = clamp(simplex[i]!.map((v, d) => simplex[0]![d]! + 0.5 * (v - simplex[0]![d]!)));
          values[i] = f(simplex[i]!);
        }
      }
    }
  }
  const best = values.indexOf(Math.min(...values));
  return simplex[best]!;
}

/** Heights above the floor of a foot's heel, toes, inner and outer edges (lowest skin points). */
export function soleHeights(lab: Lab, side: 'L' | 'R') {
  const foot = lab.vertsOf(`foot.${side}`, 0.5);
  const toes = lab.vertsOf(`toes.${side}`, 0.5);
  const ankle = lab.pos(`foot.${side}`);
  const fwd = lab.pos(`toes.${side}`).sub(ankle);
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
export function kneeHeight(lab: Lab, side: 'L' | 'R'): number {
  const k = lab.pos(`shin.${side}`);
  return Math.min(...lab.vertsOf(`shin.${side}`, 0.3).filter((q) => q.distanceTo(k) < 0.09).map((q) => q.y));
}

/** Distance from a point to the nearest skin vertex weighted to any of the joints. */
export function skinDistance(lab: Lab, point: Vector3, joints: string[]): number {
  let best = Infinity;
  for (const j of joints) for (const v of lab.vertsOf(j, 0.3)) best = Math.min(best, v.distanceTo(point));
  return best;
}

/** Lowest skin point among vertices weighted to the joints. */
export function lowestOf(lab: Lab, joints: string[]): number {
  return Math.min(...joints.flatMap((j) => lab.vertsOf(j, 0.3).map((q) => q.y)));
}
