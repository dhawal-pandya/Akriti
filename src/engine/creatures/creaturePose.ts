import { Vector3 } from 'three';
import { jointRotationToQuaternion } from '../rigging/jointFrames';
import type { Pose, Vec3 } from '../../types/pose';
import { getCreatureBody } from './creatureJoints';
import { buildBones } from './creatureRig';

/**
 * The hips' offset that stands a posed creature on the floor: its lowest foot
 * (toe or heel) at y = 0. Worked out from its bones alone, without its skin or
 * a scene, so a starter scene's creatures stand on the floor as built (on its
 * skin, once shown, the figure is grounded again exactly).
 */
export function creatureGroundedHips(species: string, pose: Pose): Vec3 {
  const body = getCreatureBody(species);
  if (!body) return [0, 0, 0];
  const { bones, byId } = buildBones(body.bones);
  for (const d of body.bones) {
    if (!d.parent) continue;
    const joint = `${species}.${d.id}`;
    const r = pose[joint];
    if (r) jointRotationToQuaternion(joint, r, byId.get(d.id)!.quaternion);
  }
  bones[0]!.updateMatrixWorld(true);
  let low = Infinity;
  const p = new Vector3();
  for (const d of body.bones) {
    // The root is only the creature's origin, not a part of its body.
    if (!d.parent) continue;
    const bone = byId.get(d.id)!;
    low = Math.min(low, bone.getWorldPosition(p).y - (d.radius ?? 0));
    if (!d.tail) continue;
    const t: Vec3 = [d.tail[0] - d.head[0], d.tail[1] - d.head[1], d.tail[2] - d.head[2]];
    low = Math.min(low, bone.localToWorld(p.set(...t)).y - (d.radius ?? 0) * 0.2);
    // A foot (its tip on the floor at rest) stands on its sole: its heel too, behind the toe.
    if (d.tail[1] < 0.02) low = Math.min(low, bone.localToWorld(p.set(0, t[1], -0.5 * t[2])).y);
  }
  return [0, Math.round(-low * 1e4) / 1e4, 0];
}
