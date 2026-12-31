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
const xyz = (x: number, y: number, z = 0): JointRotation => ({ x, y, z });
const of = (species: string) => (joints: Record<string, JointRotation>): Pose => Object.fromEntries(Object.entries(joints).map(([k, v]) => [`${species}.${k}`, v]));
const horse = of('horse');
const lion = of('lion');
const bull = of('bull');
const elephant = of('elephant');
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
        tail1: xyz(-10, -10),
        tail2: xyz(0, -12),
        tail3: xyz(5, 10),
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
        tail1: xyz(0, 12),
        tail2: xyz(0, 14),
        tail3: xyz(0, -8),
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
    description: 'Square on all four paws, the head turned a little, the tail hanging in a loose curve to one side.',
    pose: grounded(lion({ head: xyz(0, 8), tail1: xyz(10, 12), tail2: xyz(-5, -10), tail3: xyz(15, -20), tail4: xyz(35, -15) })),
  },
  {
    id: 'lion-walk',
    body: 'lion',
    name: 'Walking',
    description: 'The near fore lifted and swinging through, the paw curled under; the off hind reaching under; the head low, the tail swinging out to one side.',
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
        head: xyz(-4, -6),
        tail1: xyz(25, 12),
        tail2: xyz(-10, 18),
        tail3: xyz(20, 15),
        tail4: xyz(30, -10),
      }),
    ),
  },
  {
    id: 'lion-roar',
    body: 'lion',
    name: 'Roaring',
    description: 'Planted on its forelegs, the head up and thrust out, the jaw wide and the ears back, the tail lashing.',
    pose: grounded(
      lion({
        spine3: x(-6),
        neck1: x(-12),
        neck2: x(-6),
        head: xyz(-22, 6),
        jaw: x(38),
        'ear.L': x(-35),
        'ear.R': x(-35),
        'upperArm.L': x(12),
        'forearm.L': x(-5),
        'upperArm.R': x(-6),
        tail1: xyz(20, -25),
        tail2: xyz(15, -20),
        tail3: xyz(30, 30),
        tail4: xyz(35, 20),
      }),
    ),
  },
  {
    id: 'lion-sit',
    body: 'lion',
    name: 'Seated',
    // From photographs of seated lions: the weight on one haunch, the other hind leg sprawled out, the tail curled round on the ground.
    description: 'Sitting on its right haunch, the left hind leg sprawled out to the side, the forelegs upright with the left a little ahead, the head turned, the tail curled round on the ground.',
    pose: grounded(
      lion({
        pelvis: xyz(35, 0, -14),
        spine1: xyz(13, 0, 7),
        spine2: xyz(-8, 0, 5),
        spine3: x(2),
        neck1: xyz(-10, 8),
        head: xyz(15, 12, -6),
        'thigh.R': x(29),
        'shin.R': x(66),
        'hindFoot.R': x(69),
        'hindToes.R': x(58),
        'thigh.L': xyz(15, 0, 35),
        'shin.L': x(50),
        'hindFoot.L': x(45),
        'hindToes.L': x(40),
        'upperArm.L': x(-60),
        'forearm.L': x(18),
        'paw.L': x(-34),
        'toes.L': x(23),
        'upperArm.R': x(-51),
        'forearm.R': x(26),
        'paw.R': x(-30),
        'toes.R': x(20),
        tail1: xyz(45, -60),
        tail2: xyz(83, -60),
        tail3: xyz(90, -32),
        tail4: xyz(41, -4),
      }),
    ),
  },
  {
    id: 'lion-lie',
    body: 'lion',
    name: 'Lying',
    // Solved on its skin, from photographs of lions lying: the chest upright on the breastbone and the hips rolled right over onto
    // one side, the forearms and hind feet flat on the ground, the tail along the ground.
    description: 'Lying with the chest down and the hips rolled onto the right, both hind legs folded out to the left, the forelegs out in front (the left further), the head up and turned, the tail along the ground behind.',
    pose: grounded(
      lion({
        pelvis: xyz(0, 1, -58),
        spine1: xyz(-12, 0, 18),
        spine2: xyz(12, 12, 25),
        spine3: xyz(0, -25, 9),
        neck1: x(-12),
        neck2: x(-12),
        head: xyz(0, 14),
        'upperArm.L': xyz(49, 0, 24),
        'forearm.L': xyz(18, -20),
        'paw.L': xyz(7, -12),
        'toes.L': x(54),
        'upperArm.R': xyz(49, 0, -18),
        'forearm.R': xyz(36, -14),
        'paw.R': xyz(71, -20),
        'toes.R': x(21),
        'thigh.L': xyz(-5, -13, -19),
        'shin.L': xyz(-27, 15),
        'hindFoot.L': xyz(49, -15),
        'hindToes.L': x(56),
        'thigh.R': xyz(-9, -3, 38),
        'shin.R': xyz(27, -14),
        'hindFoot.R': xyz(94, -1),
        'hindToes.R': x(45),
        tail1: xyz(0, -60),
        tail2: xyz(53, -4),
        tail3: xyz(62, 11),
        tail4: xyz(48, -23),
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
    description: 'The near fore lifted and swinging through, its knee bent; the off hind reaching under; the head a little low, the tail swinging.',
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
        tail1: xyz(-5, -12),
        tail2: xyz(0, -15),
        tail3: xyz(8, 12),
      }),
    ),
  },
  {
    id: 'bull-graze',
    body: 'bull',
    name: 'Grazing',
    // From photographs of grazing cattle: the neck dropping from the withers in one long curve, the muzzle in the grass well
    // ahead of the forefeet, the near fore a stride ahead of the off fore.
    description: 'The neck lowered in one long curve from the withers, the muzzle in the grass ahead of the forefeet, the near fore a stride forward, the tail swinging.',
    pose: grounded(
      bull({
        spine3: x(20),
        neck1: xyz(48, 3),
        neck2: xyz(21, -3),
        head: xyz(-52, 6),
        'scapula.L': x(25),
        'scapula.R': x(12),
        'upperArm.L': xyz(1, 0, 1),
        'upperArm.R': xyz(-6, 0, 1),
        'forearm.L': x(-1),
        'cannon.L': x(-3),
        'pastern.L': x(-8),
        'hoof.L': x(18),
        'forearm.R': x(4),
        'cannon.R': x(-5),
        'pastern.R': x(-28),
        'hoof.R': x(20),
        'thigh.R': x(8),
        'thigh.L': x(-6),
        'shin.L': x(2),
        tail1: xyz(-5, 15),
        tail2: xyz(0, 15),
        tail3: xyz(10, -10),
      }),
    ),
  },
  {
    id: 'bull-couchant',
    body: 'bull',
    name: 'Couchant (Nandi)',
    // Solved on its skin, from photographs of cattle lying: the chest upright, the hips rolled onto one side with both hind legs
    // folded out the other, one foreleg folded under and the other stretched out ahead, the tail along the ground.
    description: 'Lying as Nandi lies before the shrine, the head held high and looking ahead: the right foreleg folded under, the left stretched out in front, the hips rolled onto the right with both hind legs folded out to the left, the tail along the ground.',
    pose: grounded(
      bull({
        pelvis: xyz(6, 6, -30),
        spine1: xyz(6, -15, 17),
        spine2: xyz(-7, 11, 18),
        spine3: xyz(-2, -5, -5),
        neck1: x(-35),
        neck2: x(-5),
        head: x(40),
        'scapula.R': x(-17),
        'upperArm.R': xyz(-5, 0, -15),
        'forearm.R': x(76),
        'cannon.R': x(145),
        'pastern.R': x(45),
        'hoof.R': x(-25),
        'scapula.L': x(-20),
        'upperArm.L': xyz(13, 0, 10),
        'forearm.L': x(83),
        'cannon.L': x(-1),
        'pastern.L': x(5),
        'hoof.L': x(61),
        'thigh.L': xyz(28, -18, -6),
        'shin.L': x(7),
        'hindCannon.L': x(70),
        'hindPastern.L': x(78),
        'hindHoof.L': x(31),
        'thigh.R': xyz(9, -20, 9),
        'shin.R': x(33),
        'hindCannon.R': x(104),
        'hindPastern.R': x(53),
        'hindHoof.R': x(32),
        tail1: xyz(-9, -60),
        tail2: xyz(53, -34),
        tail3: xyz(31, 2),
        tail4: xyz(58, -13),
      }),
    ),
  },
  {
    id: 'elephant-stand',
    body: 'elephant',
    name: 'Standing',
    description: 'Square on its four columns, the trunk hanging to the ground with its end curled a little to one side, one ear a little out, the tail swinging.',
    pose: grounded(elephant({ trunk3: xyz(4, 0, 6), trunk4: xyz(6, 0, 8), trunk5: xyz(14, 0, -6), trunk6: x(12), 'ear.L': xyz(0, 10), tail1: xyz(4, 10), tail2: xyz(0, 8) })),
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
        tail1: xyz(10, -14),
        tail2: xyz(0, -10),
        'ear.L': { x: 0, y: 15, z: 0 },
        'ear.R': { x: 0, y: 10, z: 0 },
      }),
    ),
  },
  {
    id: 'elephant-trumpet',
    body: 'elephant',
    name: 'Trumpeting',
    description: 'The head up, the trunk raised high and curled back a little to one side, the ears spread wide, the tail lifted and swinging.',
    pose: grounded(
      elephant({
        neck: x(-20),
        head: x(-25),
        trunk1: x(-40),
        trunk2: xyz(-60, 0, 6),
        trunk3: xyz(-60, 0, 8),
        trunk4: xyz(-50, 0, -6),
        trunk5: x(-30),
        trunk6: x(-30),
        'ear.L': xyz(0, 60),
        'ear.R': xyz(0, 48),
        tail1: xyz(30, 18),
        tail2: xyz(10, 12),
      }),
    ),
  },
];

/** The poses for a body (none for a human body: those have their own presets). */
export function creaturePosesFor(body: string): readonly CreaturePosePreset[] {
  return CREATURE_POSES.filter((p) => p.body === body);
}
