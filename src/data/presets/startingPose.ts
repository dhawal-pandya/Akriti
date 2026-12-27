import type { PoseData } from '../../types/pose';
import { POSE_PRESET_MAP, presetPoseData } from './poses';

/** The pose a new figure stands in: relaxed, weight on one leg, never a T-pose. */
export const STARTING_POSE_ID = 'basic.relaxed-standing';

/**
 * A new figure's pose (post-roadmap review #3: a T-posed mannequin was the
 * first thing a new user saw). Measured for its body, so its feet stand on the
 * floor. Reset pose still brings the rest pose (the T-pose) back.
 */
export function startingPose(bodyModelId: string): PoseData {
  const data = presetPoseData(POSE_PRESET_MAP.get(STARTING_POSE_ID)!, bodyModelId);
  return { joints: structuredClone(data.joints), hips: [...data.hips] };
}
