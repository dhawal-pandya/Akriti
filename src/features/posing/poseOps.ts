import { jointAndDescendants, mirrorJointId, type CanonicalJointId } from '../../engine/rigging/canonicalRig';
import { creatureJointAndDescendants, isCreatureJointId } from '../../engine/creatures/creatureJoints';
import type { Attachment, LimbInstance } from '../../types/figure';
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

/** The joint and every descendant (e.g. shoulder → elbow, wrist, fingers; a horse's knee → fetlock, hoof). */
export const limbJointIds = (id: CanonicalJointId): CanonicalJointId[] => (isCreatureJointId(id) ? creatureJointAndDescendants(id) : jointAndDescendants(id));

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

// ---- whole-figure mirroring (ADR 0004, 0008) -------------------------------------

/** A limb's attach values are side-symmetric, so mirroring flips its side and re-keys its pose. */
export function mirrorLimb(limb: LimbInstance): LimbInstance {
  return { ...limb, side: limb.side === 'L' ? 'R' : 'L', pose: mirrorPose(limb.pose) };
}

const neg = (n: number) => (n === 0 ? 0 : -n);

/** Reflects an attachment: target joint swaps side, transform is reflected across the mid-plane. */
export function mirrorAttachment(a: Attachment): Attachment {
  const { position: [px, py, pz], rotation: [rx, ry, rz], scale } = a.transform;
  return {
    ...a,
    target: { ...a.target, jointId: mirrorJointId(a.target.jointId) },
    transform: { position: [neg(px), py, pz], rotation: [rx, neg(ry), neg(rz)], scale },
  };
}

export interface FigurePoseState {
  joints: Pose;
  hips: PoseData['hips'];
  limbs: LimbInstance[];
  attachments: Attachment[];
}

/** The mirror image of the whole figure: base pose, hips, additional arms and attachments. */
export function mirrorFigure(state: FigurePoseState): FigurePoseState {
  const { joints, hips } = mirrorPoseData({ joints: state.joints, hips: state.hips });
  return { joints, hips, limbs: state.limbs.map(mirrorLimb), attachments: state.attachments.map(mirrorAttachment) };
}
