import { Matrix4, Quaternion, Vector3 } from 'three';
import { quaternionToJointRotation } from '../rigging/jointFrames';
import type { Pose } from '../../types/pose';
import type { P3 } from './creatureRig';
import { fanHeads, headIds, serpentBones, type SerpentDef } from './serpentRig';

/**
 * A serpent's poses made from curves (Roadmap 2, Phase 16).
 *
 * Thirty joints are slow to pose one by one, so a serpent's poses are drawn as
 * curves: where its body lies from the neck's base back to the tail, and
 * where its neck runs forward to the head. Each bone is turned to lie along
 * its stretch of the curve, its back kept facing the way the curve carries it
 * (up along the ground; backwards when the neck rises). The result is ordinary
 * pose data (anatomical joint values), so a pose made this way is edited,
 * saved, mirrored and undone like any other.
 */

/** A centreline from the root, by arc length (m): the serpent's own space, the root where it rests. */
export type Centreline = (s: number) => P3;

/** A curve given by a parameter, resampled so that its parameter is arc length from its start. */
export function byArc(curve: (u: number) => P3, u0: number, u1: number, samples = 600): Centreline {
  const pts: P3[] = [];
  const arcs: number[] = [0];
  for (let i = 0; i <= samples; i++) pts.push(curve(u0 + ((u1 - u0) * i) / samples));
  for (let i = 1; i < pts.length; i++) arcs.push(arcs[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1], pts[i]![2] - pts[i - 1]![2]));
  const total = arcs[arcs.length - 1]!;
  return (s) => {
    if (s <= 0) return pts[0]!;
    if (s >= total) {
      // Beyond its end the curve runs straight on.
      const a = pts[pts.length - 2]!;
      const b = pts[pts.length - 1]!;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
      const k = (s - total) / l;
      return [b[0] + (b[0] - a[0]) * k, b[1] + (b[1] - a[1]) * k, b[2] + (b[2] - a[2]) * k];
    }
    let lo = 0;
    let hi = arcs.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (arcs[mid]! <= s) lo = mid;
      else hi = mid;
    }
    const t = (s - arcs[lo]!) / (arcs[hi]! - arcs[lo]! || 1);
    const a = pts[lo]!;
    const b = pts[hi]!;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
}

/** Joins curves end to end: each piece's length (m) and its own centreline from its start; later pieces start where the one before ends. */
export function joined(pieces: ReadonlyArray<{ length: number; at: Centreline }>): Centreline {
  return (s) => {
    let offset: P3 = [0, 0, 0];
    let rest = s;
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i]!;
      const last = i === pieces.length - 1;
      if (rest <= p.length || last) {
        const q = p.at(rest);
        return [q[0] + offset[0], q[1] + offset[1], q[2] + offset[2]];
      }
      const end = p.at(p.length);
      const start = p.at(0);
      offset = [offset[0] + end[0] - start[0], offset[1] + end[1] - start[1], offset[2] + end[2] - start[2]];
      rest -= p.length;
    }
    return offset;
  };
}

const frameOf = (d: Vector3, up: Vector3) => {
  const z = d.clone().normalize();
  const y = up.clone().addScaledVector(z, -up.dot(z)).normalize();
  const x = new Vector3().crossVectors(y, z);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
};

/**
 * Lays a chain of bones along a centreline: the joint values that put each
 * bone's head at its place on the curve (at its rest distance along the chain)
 * pointing to the next. `parent` is the world turn of the chain's parent
 * (the root's: none); returns the last bone's world turn.
 */
export function layChain(species: string, chain: readonly string[], line: Centreline, out: Pose, parent = new Quaternion(), start: P3 | null = null): Quaternion {
  const bones = new Map(serpentBonesCache(species).map((b) => [b.id, b]));
  const heads = chain.map((id) => new Vector3(...bones.get(id)!.head));
  const last = bones.get(chain[chain.length - 1]!)!;
  // The last bone ends at its tail, or where its children start (a shared neck at the split of its fan).
  const child = [...bones.values()].find((b) => b.parent === last.id);
  const ends = [...heads.slice(1), new Vector3(...(last.tail ?? child?.head ?? last.head))];
  const origin = start ? new Vector3(...start) : heads[0]!.clone();
  let arc = 0;
  let up = new Vector3(0, 1, 0).applyQuaternion(parent);
  let prevDir: Vector3 | null = null;
  let turn = parent.clone();
  for (let i = 0; i < chain.length; i++) {
    const rest = ends[i]!.clone().sub(heads[i]!);
    const len = rest.length();
    const a = new Vector3(...line(arc)).add(origin);
    const b = new Vector3(...line(arc + len)).add(origin);
    const dir = b.sub(a).normalize();
    // The back carried along the curve (its up turned as the curve turns).
    if (prevDir) up.applyQuaternion(new Quaternion().setFromUnitVectors(prevDir, dir));
    else up.applyQuaternion(new Quaternion().setFromUnitVectors(rest.clone().normalize().applyQuaternion(parent), dir));
    const world = frameOf(dir, up).multiply(frameOf(rest.clone().normalize(), new Vector3(0, 1, 0)).invert());
    const local = turn.clone().invert().multiply(world);
    out[`${species}.${chain[i]}`] = quaternionToJointRotation(`${species}.${chain[i]}`, local);
    turn = world;
    up = new Vector3(0, 1, 0).applyQuaternion(world);
    prevDir = dir;
    arc += len;
  }
  return turn;
}

const boneCache = new Map<string, ReturnType<typeof serpentBones>>();
/** Registers a serpent for `layChain` (its bones built once). */
export function registerSerpent(def: SerpentDef): void {
  if (!boneCache.has(def.id)) boneCache.set(def.id, serpentBones(def));
}
function serpentBonesCache(species: string) {
  const b = boneCache.get(species);
  if (!b) throw new Error(`Unknown serpent ${species}`);
  return b;
}

/** The chains of a serpent: its body (root to tail), its neck (root to the split or the head), and each head's own neck and head. */
export function serpentChains(def: SerpentDef): { body: string[]; neck: string[]; heads: Array<{ neck: string[]; head: string; jaw: string }> } {
  registerSerpent(def);
  return {
    body: Array.from({ length: def.body }, (_, i) => `body${i + 1}`),
    neck: Array.from({ length: def.neck }, (_, i) => `neck${i + 1}`),
    heads: fanHeads(def).map((h) => {
      const ids = headIds(def, h);
      return { neck: ids.neck, head: ids.head, jaw: ids.jaw };
    }),
  };
}

/** The usual pieces of a centreline, each from its start (m, in the serpent's space). */
export const line = {
  /** Straight on, along a direction. */
  straight:
    (dir: P3): Centreline =>
    (s) => [dir[0] * s, dir[1] * s, dir[2] * s],
  /**
   * An arc of a circle of radius `r`, setting off along `from` and turning towards `to` (both unit, at right
   * angles); it turns through (its length / r) radians, so its piece's length says how far.
   */
  arc:
    (from: P3, to: P3, r: number): Centreline =>
    (s) => {
      const a = s / r;
      return [r * (from[0] * Math.sin(a) + to[0] * (1 - Math.cos(a))), r * (from[1] * Math.sin(a) + to[1] * (1 - Math.cos(a))), r * (from[2] * Math.sin(a) + to[2] * (1 - Math.cos(a)))];
    },
};
