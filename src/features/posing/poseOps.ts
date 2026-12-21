import { CANONICAL_JOINTS, mirrorJointId, type CanonicalJointId } from '../../engine/rigging/canonicalRig';
import type { JointRotation, Pose, PoseData } from '../../types/pose';

/**
 * Pure pose operations on plain data (no stores, no three.js).
 *
 * Mirroring relies on ADR 0005: side joints store side-symmetric anatomical
 * values, so their rotations simply swap sides; centre joints are reflected
 * across the mid-plane (X kept, Y and Z negated); the hips' X offset flips.
 */

const isCentre = (id: CanonicalJointId) => mirrorJointId(id) === id;

/** Reflection of a centre-joint rotation across the figure's mid-plane. */
function reflect(r: JointRotation): JointRotation {
  return { x: r.x, y: r.y === 0 ? 0 : -r.y, z: r.z === 0 ? 0 : -r.z };
}

export function mirrorPose(pose: Pose): Pose {
  const out: Pose = {};
  for (const [id, r] of Object.entries(pose)) {
    if (!r) continue;
    out[mirrorJointId(id)] = isCentre(id) ? reflect(r) : { ...r };
  }
  return out;
}

export function mirrorPoseData(data: PoseData): PoseData {
  const [x, y, z] = data.hips;
  return { joints: mirrorPose(data.joints), hips: [x === 0 ? 0 : -x, y, z] };
}

/** The joint and every canonical descendant (e.g. shoulder → elbow, wrist, fingers). */
export function limbJointIds(id: CanonicalJointId): CanonicalJointId[] {
  const out = [id];
  for (let i = 0; i < out.length; i++) {
    for (const j of CANONICAL_JOINTS) if (j.parent === out[i]) out.push(j.id);
  }
  return out;
}

/**
 * Copies one side's limb (the joint and its descendants) onto the other side,
 * mirrored, leaving everything else untouched. Centre joints have no other
 * side: the pose is returned unchanged.
 */
export function copyLimbToOtherSide(pose: Pose, id: CanonicalJointId): Pose {
  if (isCentre(id)) return pose;
  const out: Pose = { ...pose };
  for (const src of limbJointIds(id)) {
    const dst = mirrorJointId(src);
    const r = pose[src];
    if (r) out[dst] = { ...r };
    else delete out[dst];
  }
  return out;
}

/** Deep equality of two poses (sparse maps; missing ≡ zero). */
export function posesEqual(a: Pose, b: Pose): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const ra = a[k] ?? { x: 0, y: 0, z: 0 };
    const rb = b[k] ?? { x: 0, y: 0, z: 0 };
    if (ra.x !== rb.x || ra.y !== rb.y || ra.z !== rb.z) return false;
  }
  return true;
}

/** A dense copy with no undefined entries (document form of a pose). */
export function plainPose(pose: Pose): Record<string, JointRotation> {
  const out: Record<string, JointRotation> = {};
  for (const [id, r] of Object.entries(pose)) if (r) out[id] = { x: r.x, y: r.y, z: r.z };
  return out;
}
