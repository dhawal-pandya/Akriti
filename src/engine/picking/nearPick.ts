import { Vector3, type Bone, type Camera } from 'three';

/** A bone to pick: its joint, the extra limb it belongs to (if any), and the bones its segment runs to. */
export interface PickBone {
  jointId: string;
  limbId?: string;
  bone: Bone;
  /** Where its segment ends: its child joints' bones (none: the joint alone, as a point). */
  ends: readonly Bone[];
}

const _a = new Vector3();
const _b = new Vector3();
const _v = new Vector3();

/** Pixels on the canvas of a world point, and whether it is in front of the camera. */
function toScreen(p: Vector3, camera: Camera, width: number, height: number): [number, number, boolean] {
  const v = _v.copy(p).project(camera);
  return [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height, v.z > -1 && v.z < 1];
}

/** Distance from a point to a segment (2D); past the segment's far end it is the next joint's, not this one's. */
function toSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const raw = len > 0 ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
  if (raw > 1) return Infinity;
  const t = Math.max(0, raw);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * The joint whose bone runs nearest a tap that missed the body, if within
 * `maxPx` on screen (post-roadmap review #2: on a phone a T-posed arm is a few
 * pixels thick). A segment from a joint to its child belongs to that joint, as
 * a tap on the skin there would pick it (the upper arm: the shoulder).
 */
export function nearestBone(bones: readonly PickBone[], x: number, y: number, camera: Camera, width: number, height: number, maxPx: number): PickBone | null {
  let best: PickBone | null = null;
  let bestD = maxPx;
  for (const b of bones) {
    b.bone.getWorldPosition(_a);
    const [ax, ay, inA] = toScreen(_a, camera, width, height);
    if (!inA) continue;
    const ends = b.ends.length ? b.ends : [null];
    for (const end of ends) {
      let d = Math.hypot(x - ax, y - ay);
      if (end) {
        end.getWorldPosition(_b);
        const [bx, by, inB] = toScreen(_b, camera, width, height);
        if (inB) d = toSegment(x, y, ax, ay, bx, by);
      }
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
  }
  return best;
}
