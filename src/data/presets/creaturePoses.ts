import type { JointRotation, Pose, PoseData } from '../../types/pose';

/**
 * Poses for creature bodies (Roadmap 2, Phase 14), as plain data like the
 * figures' presets: joint ids of the species (`horse.cannon.L`) with
 * anatomical values (creatureJoints.ts), applied as one undo step and fully
 * editable afterwards. Every pose is grounded on the creature's body when
 * applied (its lowest hoof on the floor).
 *
 * Read from the horse's gaits and stances, not invented: at the walk one
 * hoof swings through while three bear weight; at the gallop the leading
 * fore reaches while the other folds; a rearing horse sits on its hocks.
 */
export interface CreaturePosePreset {
  id: string;
  /** The body it is for: a creature body's id. */
  body: string;
  name: string;
  description: string;
  pose: PoseData;
}

const x = (v: number): JointRotation => ({ x: v, y: 0, z: 0 });
const horse = (joints: Record<string, JointRotation>): Pose => Object.fromEntries(Object.entries(joints).map(([k, v]) => [`horse.${k}`, v]));
const grounded = (joints: Pose): PoseData => ({ joints, hips: [0, 0, 0] });

export const CREATURE_POSES: readonly CreaturePosePreset[] = [
  {
    id: 'horse-stand',
    body: 'horse',
    name: 'Standing square',
    description: 'At rest on all four legs, the weight even, the head carried level.',
    pose: grounded({}),
  },
  {
    id: 'horse-walk',
    body: 'horse',
    name: 'Walking',
    description: 'The near fore lifted and swinging through, its knee bent; the off hind reaching under. Three hooves bear the weight.',
    pose: grounded(
      horse({
        'upperArm.L': x(24),
        'forearm.L': x(14),
        'cannon.L': x(62),
        'pastern.L': x(28),
        'upperArm.R': x(-8),
        'thigh.R': x(14),
        'shin.R': x(10),
        'thigh.L': x(-10),
        'hindCannon.L': x(-6),
        'hindPastern.L': x(-18),
        neck1: x(8),
        head: x(6),
        tail1: x(-10),
      }),
    ),
  },
  {
    id: 'horse-graze',
    body: 'horse',
    name: 'Grazing',
    // From photographs of grazing horses: the crest one long arc from the withers to the poll, the poll about half the withers' height,
    // the face just past upright, the muzzle on the grass a little ahead of the forefeet.
    description: 'The neck lowered to the grass in one long curve from the withers, the face just past upright, one fore forward and one back.',
    pose: grounded(
      horse({
        // The withers drop a little, the shoulder blades taking it back so the forelegs stay where they stand.
        spine3: x(10),
        'scapula.L': x(10),
        'scapula.R': x(10),
        // The bend shared between the base of the neck and the lower neck, as the neck bends low.
        neck1: x(45),
        neck2: x(45),
        head: x(-60),
        'upperArm.L': x(10),
        'upperArm.R': x(-5),
      }),
    ),
  },
  {
    id: 'horse-rear',
    body: 'horse',
    name: 'Rearing',
    // From photographs of rearing horses: the body about 50° up, sitting on the hocks with the hind cannons near upright and the hocks
    // a hand and a half off the ground, the forelegs folded tight at the knee, the neck up and arched, the face near upright.
    description: 'Up on the hind legs and sitting on the hocks, the forelegs folded tight at the knee, the neck arched and the tail hanging to the ground.',
    pose: grounded(
      horse({
        pelvis: x(52),
        'thigh.L': x(-40),
        'thigh.R': x(-38),
        'shin.L': x(20),
        'shin.R': x(18),
        'hindCannon.L': x(10),
        'hindCannon.R': x(10),
        'hindPastern.L': x(-40),
        'hindPastern.R': x(-38),
        'scapula.L': x(20),
        'scapula.R': x(18),
        'upperArm.L': x(44),
        'upperArm.R': x(36),
        'forearm.L': x(-10),
        'forearm.R': x(0),
        'cannon.L': x(125),
        'cannon.R': x(130),
        'pastern.L': x(45),
        'pastern.R': x(50),
        neck1: x(-8),
        neck2: x(4),
        neck3: x(14),
        head: x(40),
        tail1: x(40),
      }),
    ),
  },
];

/** The poses for a body (none for a human body: those have their own presets). */
export function creaturePosesFor(body: string): readonly CreaturePosePreset[] {
  return CREATURE_POSES.filter((p) => p.body === body);
}
