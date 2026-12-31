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
const of = (species: string) => (joints: Record<string, JointRotation>): Pose => Object.fromEntries(Object.entries(joints).map(([k, v]) => [`${species}.${k}`, v]));
const horse = of('horse');
const lion = of('lion');
const bull = of('bull');
const elephant = of('elephant');
/** Both sides alike: `{ 'thigh': x(20) }` → `thigh.L` and `thigh.R`. */
const pair = (joints: Record<string, JointRotation>): Record<string, JointRotation> => Object.fromEntries(Object.entries(joints).flatMap(([k, v]) => [[`${k}.L`, v], [`${k}.R`, v]]));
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
  {
    id: 'lion-stand',
    body: 'lion',
    name: 'Standing',
    description: 'Square on all four paws, the head carried level.',
    pose: grounded({}),
  },
  {
    id: 'lion-walk',
    body: 'lion',
    name: 'Walking',
    description: 'The near fore lifted and swinging through, the paw curled under; the off hind reaching under; the head low, the tail swinging.',
    pose: grounded(
      lion({
        'upperArm.L': x(22),
        'forearm.L': x(55),
        'paw.L': x(75),
        'toes.L': x(10),
        'upperArm.R': x(-14),
        'paw.R': x(-10),
        'thigh.R': x(18),
        'shin.R': x(22),
        'hindFoot.R': x(28),
        'hindToes.R': x(15),
        'thigh.L': x(-16),
        'hindFoot.L': x(-8),
        neck1: x(12),
        head: x(-4),
        tail1: x(25),
        tail2: x(-10),
        tail3: x(20),
      }),
    ),
  },
  {
    id: 'lion-roar',
    body: 'lion',
    name: 'Roaring',
    description: 'Planted on its forelegs, the head up and thrust out, the jaw wide and the ears back.',
    pose: grounded(
      lion({
        spine3: x(-6),
        neck1: x(-12),
        neck2: x(-6),
        head: x(-6),
        jaw: x(38),
        'ear.L': x(-35),
        'ear.R': x(-35),
        'upperArm.L': x(12),
        'forearm.L': x(-5),
        'upperArm.R': x(-6),
        tail1: x(20),
        tail2: x(15),
        tail3: x(30),
      }),
    ),
  },
  {
    id: 'lion-sit',
    body: 'lion',
    name: 'Seated',
    // Solved on its bones: the rump, the hind paws and the fore paws on the ground, the forearms upright.
    description: 'Sitting up on its haunches, the forelegs straight and upright, the head carried high, as the lions of the Sarnath capital sit.',
    pose: grounded(
      lion({
        pelvis: x(35),
        spine1: x(13),
        spine2: x(-8),
        spine3: x(2),
        neck1: x(-10),
        head: x(35),
        ...pair({ thigh: x(29), shin: x(66), hindFoot: x(69), hindToes: x(58), upperArm: x(-60), forearm: x(20), paw: x(-34), toes: x(23) }),
        tail1: x(67),
        tail2: x(23),
        tail3: x(29),
        tail4: x(27),
      }),
    ),
  },
  {
    id: 'lion-lie',
    body: 'lion',
    name: 'Lying',
    // Solved on its bones: the chest, belly, forearms and hind feet on the ground.
    description: 'Lying like a sphinx: the chest on the ground, the forelegs out in front, the hind legs folded beside the belly, the head up.',
    pose: grounded(
      lion({
        pelvis: x(3),
        spine1: x(-13),
        spine2: x(10),
        spine3: x(-7),
        neck1: x(-18),
        neck2: x(24),
        ...pair({ scapula: x(3), upperArm: x(45), forearm: x(21), paw: x(25), toes: x(50), shin: x(62), hindFoot: x(42), hindToes: x(7) }),
        'thigh.L': { x: 70, y: 0, z: 20 },
        'thigh.R': { x: 70, y: 0, z: 20 },
        tail1: x(21),
        tail2: x(11),
      }),
    ),
  },
  {
    id: 'bull-stand',
    body: 'bull',
    name: 'Standing',
    description: 'Square on all four hooves, the head carried as it is, a little below the hump.',
    pose: grounded({}),
  },
  {
    id: 'bull-walk',
    body: 'bull',
    name: 'Walking',
    description: 'The near fore lifted and swinging through, its knee bent; the off hind reaching under; the head a little low.',
    pose: grounded(
      bull({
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
        tail1: x(-5),
      }),
    ),
  },
  {
    id: 'bull-graze',
    body: 'bull',
    name: 'Grazing',
    // Solved on its bones: the muzzle at the grass a little ahead of the forefeet, the face upright.
    description: 'The neck lowered from the withers, the face upright, the muzzle in the grass a little ahead of the forefeet.',
    pose: grounded(
      bull({
        spine3: x(20),
        neck1: x(75),
        neck2: x(26),
        head: x(-72),
        'scapula.L': x(12),
        'scapula.R': x(12),
        'upperArm.L': x(-12),
      }),
    ),
  },
  {
    id: 'bull-couchant',
    body: 'bull',
    name: 'Couchant (Nandi)',
    // Solved on its bones, after the granite Nandi in the British Museum: the brisket and belly on the ground, each foreleg
    // folded under with its knee forward, the hind legs tucked under the belly beside the thighs, the head high.
    description: 'Lying as Nandi lies before the shrine: the forelegs folded under, the knees forward, the hind legs tucked beside the belly, the head held high and looking ahead.',
    pose: grounded(
      bull({
        pelvis: x(6),
        spine1: x(6),
        spine2: x(-7),
        spine3: x(-4),
        neck1: x(-9),
        neck2: x(13),
        head: x(1),
        ...pair({
          scapula: x(-17),
          upperArm: x(-16),
          forearm: x(84),
          cannon: x(145),
          pastern: x(54),
          hoof: x(-15),
          thigh: { x: 28, y: 20, z: 12 },
          shin: x(52),
          hindCannon: x(95),
          hindPastern: x(15),
          hindHoof: x(44),
        }),
        tail1: x(-19),
        tail2: x(27),
        tail3: x(60),
        tail4: x(60),
      }),
    ),
  },
  {
    id: 'elephant-stand',
    body: 'elephant',
    name: 'Standing',
    description: 'Square on its four columns, the trunk hanging to the ground, the ears against the head.',
    pose: grounded({}),
  },
  {
    id: 'elephant-walk',
    body: 'elephant',
    name: 'Walking',
    description: 'The near fore lifted, the wrist curled under as an elephant steps; the off hind reaching under; the trunk swinging, the ears a little out.',
    pose: grounded(
      elephant({
        'upperArm.L': x(18),
        'forearm.L': x(35),
        'foot.L': x(45),
        'upperArm.R': x(-8),
        'thigh.R': x(14),
        'shin.R': x(12),
        'thigh.L': x(-10),
        trunk2: { x: -10, y: 0, z: 8 },
        trunk3: { x: 12, y: 0, z: -6 },
        trunk5: x(-25),
        tail1: x(10),
        'ear.L': { x: 0, y: 15, z: 0 },
        'ear.R': { x: 0, y: 10, z: 0 },
      }),
    ),
  },
  {
    id: 'elephant-trumpet',
    body: 'elephant',
    name: 'Trumpeting',
    description: 'The head up, the trunk raised high and curled back, the ears spread wide, the tail lifted.',
    pose: grounded(
      elephant({
        neck: x(-20),
        head: x(-25),
        trunk1: x(-40),
        trunk2: x(-60),
        trunk3: x(-60),
        trunk4: x(-50),
        trunk5: x(-30),
        trunk6: x(-30),
        'ear.L': { x: 0, y: 55, z: 0 },
        'ear.R': { x: 0, y: 55, z: 0 },
        tail1: x(30),
      }),
    ),
  },
];

/** The poses for a body (none for a human body: those have their own presets). */
export function creaturePosesFor(body: string): readonly CreaturePosePreset[] {
  return CREATURE_POSES.filter((p) => p.body === body);
}
