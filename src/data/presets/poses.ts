import type { JointRotation, Pose, PoseData } from '../../types/pose';

/**
 * Bundled pose presets — plain, deterministic data in canonical joint IDs
 * with anatomical values (ADR 0005). Applying a preset copies its data into
 * the figure, so the result is fully editable and the preset is never mutated.
 *
 * `ground`: re-measure the hips height on the current body so the lowest
 * point rests on the floor (leg lengths differ between bodies). `pose.hips`
 * is the fallback (measured on the default body) when the renderer is
 * unavailable. Traditional-form presets are approximations for reference
 * and say so in their notes; they are not canonical depictions.
 */

export type PosePresetCategory = 'basic' | 'everyday' | 'athletic' | 'yoga' | 'dance' | 'martial';

export interface PosePreset {
  id: string;
  name: string;
  category: PosePresetCategory;
  description: string;
  /** Provenance / caveats for traditional forms. */
  note?: string;
  pose: PoseData;
  ground: boolean;
}

export const POSE_CATEGORIES: { id: PosePresetCategory; label: string }[] = [
  { id: 'basic', label: 'Basic' },
  { id: 'everyday', label: 'Everyday' },
  { id: 'athletic', label: 'Athletic' },
  { id: 'yoga', label: 'Yoga' },
  { id: 'dance', label: 'Dance' },
  { id: 'martial', label: 'Martial arts' },
];

// ---- authoring helpers (pure; output is plain data) ------------------------

type R = Partial<JointRotation>;
const r = ({ x = 0, y = 0, z = 0 }: R): JointRotation => ({ x, y, z });

/** Same anatomical rotation on both sides (values are side-symmetric). */
function both(base: string, rot: R): Pose {
  return { [`${base}.L`]: r(rot), [`${base}.R`]: r(rot) };
}
function side(base: string, s: 'L' | 'R', rot: R): Pose {
  return { [`${base}.${s}`]: r(rot) };
}

const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;

/** Softly curled, natural resting hand. */
function relaxedHand(s: 'L' | 'R'): Pose {
  const out: Pose = {};
  FINGERS.forEach((f, i) => {
    out[`${f}1.${s}`] = r({ z: 12 + i * 4 });
    out[`${f}2.${s}`] = r({ z: 18 + i * 4 });
    out[`${f}3.${s}`] = r({ z: 10 });
  });
  out[`thumb1.${s}`] = r({ z: 8 });
  out[`thumb2.${s}`] = r({ z: 10 });
  return out;
}

function fist(s: 'L' | 'R'): Pose {
  const out: Pose = {};
  for (const f of FINGERS) {
    out[`${f}1.${s}`] = r({ z: 85 });
    out[`${f}2.${s}`] = r({ z: 100 });
    out[`${f}3.${s}`] = r({ z: 65 });
  }
  out[`thumb1.${s}`] = r({ x: 30, y: 30, z: 40 });
  out[`thumb2.${s}`] = r({ z: 50 });
  out[`thumb3.${s}`] = r({ z: 40 });
  return out;
}

/** Flat hand, fingers together (pataka-like flat palm). */
function flatHand(s: 'L' | 'R'): Pose {
  const out: Pose = {};
  for (const f of FINGERS) out[`${f}1.${s}`] = r({ z: 2 });
  out[`thumb1.${s}`] = r({ y: 15 });
  return out;
}

const hands = (left: (s: 'L' | 'R') => Pose, right: (s: 'L' | 'R') => Pose = left): Pose => ({ ...left('L'), ...right('R') });

const pose = (joints: Pose, hips: [number, number, number] = [0, 0, 0]): PoseData => ({ joints, hips });

// ---- presets ---------------------------------------------------------------

const AUTHORED_PRESETS: PosePreset[] = [
  // Basic
  {
    id: 'basic.t-pose',
    name: 'T-pose',
    category: 'basic',
    description: 'Arms straight out to the sides — the rig’s rest pose.',
    pose: pose({}),
    ground: true,
  },
  {
    id: 'basic.a-pose',
    name: 'A-pose',
    category: 'basic',
    description: 'Arms angled down about 45°, a common modelling reference pose.',
    pose: pose({ ...both('upperArm', { z: -45 }) }),
    ground: true,
  },
  {
    id: 'basic.neutral-standing',
    name: 'Neutral standing',
    category: 'basic',
    description: 'Upright, weight even, arms resting at the sides.',
    pose: pose({
      ...both('upperArm', { z: -80, y: 6 }),
      ...both('forearm', { y: 8 }),
      ...both('hand', { z: 6 }),
      ...hands(relaxedHand),
    }),
    ground: true,
  },
  {
    id: 'basic.relaxed-standing',
    name: 'Relaxed standing',
    category: 'basic',
    description: 'Weight on the right leg, left knee soft, shoulders and head balancing the hips.',
    pose: pose({
      pelvis: r({ z: 6, y: -4 }),
      spine1: r({ z: -3 }),
      spine2: r({ z: -3 }),
      spine3: r({ z: -2 }),
      head: r({ z: 4, y: 6 }),
      ...side('thigh', 'R', { z: 4 }),
      ...side('thigh', 'L', { x: 8, z: -2 }),
      ...side('shin', 'L', { x: 14 }),
      ...side('foot', 'L', { x: 6, y: 8 }),
      ...side('foot', 'R', { y: 6 }),
      ...both('upperArm', { z: -78, y: 4 }),
      ...side('forearm', 'L', { y: 14 }),
      ...side('forearm', 'R', { y: 6 }),
      ...hands(relaxedHand),
    }),
    ground: true,
  },

  // Everyday
  {
    id: 'everyday.walking',
    name: 'Walking',
    category: 'everyday',
    description: 'Mid-stride: left leg forward, right foot pushing off, arms swinging opposite.',
    pose: pose({
      spine1: r({ y: -4 }),
      spine3: r({ y: -4, x: 3 }),
      ...side('thigh', 'L', { x: 24 }),
      ...side('shin', 'L', { x: 8 }),
      ...side('foot', 'L', { x: -8 }),
      ...side('thigh', 'R', { x: -16 }),
      ...side('shin', 'R', { x: 22 }),
      ...side('foot', 'R', { x: 18 }),
      ...side('upperArm', 'R', { z: -68, y: 75, x: -50 }),
      ...side('forearm', 'R', { y: 25 }),
      ...side('upperArm', 'L', { z: -72, y: -45, x: 35 }),
      ...side('forearm', 'L', { y: 10 }),
      ...hands(relaxedHand),
    }),
    ground: true,
  },
  {
    id: 'everyday.sitting',
    name: 'Sitting',
    category: 'everyday',
    description: 'Seated on a chair-height surface, hands resting on the thighs.',
    pose: pose({
      spine1: r({ x: 4 }),
      head: r({ x: 4 }),
      ...both('thigh', { x: 90, z: 6 }),
      ...both('shin', { x: 88 }),
      ...both('foot', { x: -2 }),
      ...both('upperArm', { z: -70, y: 34 }),
      ...both('forearm', { y: 58 }),
      ...both('hand', { z: 8 }),
      ...hands(relaxedHand),
    }),
    ground: true,
  },
  {
    id: 'everyday.crouching',
    name: 'Crouching',
    category: 'everyday',
    description: 'Deep crouch on the balls of the feet, arms forward for balance.',
    pose: pose({
      spine1: r({ x: 22 }),
      spine2: r({ x: 14 }),
      spine3: r({ x: 8 }),
      neck: r({ x: -14 }),
      head: r({ x: -10 }),
      ...both('thigh', { x: 118, z: 12 }),
      ...both('shin', { x: 140 }),
      ...both('foot', { x: 20 }),
      ...both('toes', { x: -30 }),
      ...both('upperArm', { z: -30, y: 70 }),
      ...both('forearm', { y: 40 }),
      ...hands(relaxedHand),
    }),
    ground: true,
  },
  {
    id: 'everyday.kneeling',
    name: 'Kneeling',
    category: 'everyday',
    description: 'Upright on both knees, shins on the floor, arms at the sides.',
    pose: pose({
      ...both('shin', { x: 90 }),
      ...both('foot', { x: 50 }),
      ...both('upperArm', { z: -80, y: 8 }),
      ...both('forearm', { y: 10 }),
      ...hands(relaxedHand),
    }),
    ground: true,
  },
  {
    id: 'everyday.kneeling-one-knee',
    name: 'Kneeling on one knee',
    category: 'everyday',
    description: 'Left foot planted, right knee on the floor, forearm resting on the left knee.',
    pose: pose({
      spine1: r({ x: 8 }),
      ...side('thigh', 'L', { x: 88, z: 4 }),
      ...side('shin', 'L', { x: 92 }),
      ...side('thigh', 'R', { x: -8 }),
      ...side('shin', 'R', { x: 96 }),
      ...side('foot', 'R', { x: -10 }),
      ...side('toes', 'R', { x: -35 }),
      ...side('upperArm', 'L', { z: -58, y: 58 }),
      ...side('forearm', 'L', { y: 48 }),
      ...side('upperArm', 'R', { z: -80, y: 8 }),
      ...side('forearm', 'R', { y: 10 }),
      ...hands(relaxedHand),
    }),
    ground: true,
  },
  {
    id: 'everyday.bending',
    name: 'Bending forward',
    category: 'everyday',
    description: 'Hinging at the hips to reach towards the floor, knees soft.',
    pose: pose({
      pelvis: r({ x: 50 }),
      spine1: r({ x: 10 }),
      spine2: r({ x: 10 }),
      spine3: r({ x: 5 }),
      neck: r({ x: -10 }),
      ...both('thigh', { x: 52 }),
      ...both('shin', { x: 6 }),
      ...both('upperArm', { z: -18, y: 88 }),
      ...both('forearm', { y: 8 }),
      ...hands(relaxedHand),
    }),
    ground: true,
  },

  // Athletic
  {
    id: 'athletic.running',
    name: 'Running',
    category: 'athletic',
    description: 'Driving stride: high front knee, rear heel kicking up, elbows at 90°.',
    pose: pose({
      spine1: r({ x: 8, y: -6 }),
      spine3: r({ x: 4, y: -6 }),
      ...side('thigh', 'L', { x: 62 }),
      ...side('shin', 'L', { x: 72 }),
      ...side('foot', 'L', { x: 10 }),
      ...side('thigh', 'R', { x: -24 }),
      ...side('shin', 'R', { x: 84 }),
      ...side('foot', 'R', { x: 30 }),
      ...side('upperArm', 'R', { z: -68, y: 48 }),
      ...side('forearm', 'R', { y: 92 }),
      ...side('upperArm', 'L', { z: -66, y: -38 }),
      ...side('forearm', 'L', { y: 86 }),
      ...hands(fist),
    }),
    ground: true,
  },
  {
    id: 'athletic.star-jump',
    name: 'Star jump',
    category: 'athletic',
    description: 'In the air with arms and legs spread wide.',
    pose: pose(
      {
        ...both('upperArm', { z: 58 }),
        ...both('forearm', { y: 6 }),
        ...both('thigh', { z: 28 }),
        ...both('foot', { x: 30 }),
        ...hands(flatHand),
      },
      [0, 0.3, 0],
    ),
    ground: false,
  },
  {
    id: 'athletic.squat',
    name: 'Squat',
    category: 'athletic',
    description: 'Thighs parallel to the floor, knees tracking out, arms extended forward.',
    pose: pose({
      spine1: r({ x: 18 }),
      spine2: r({ x: 12 }),
      neck: r({ x: -16 }),
      ...both('thigh', { x: 96, z: 16 }),
      ...both('shin', { x: 104 }),
      ...both('foot', { x: -18 }),
      ...both('upperArm', { z: -8, y: 84 }),
      ...hands(flatHand),
    }),
    ground: true,
  },
  {
    id: 'athletic.lunge',
    name: 'Lunge',
    category: 'athletic',
    description: 'Long forward lunge, back knee low, hands on hips.',
    pose: pose({
      ...side('thigh', 'L', { x: 78 }),
      ...side('shin', 'L', { x: 82 }),
      ...side('foot', 'L', { x: -6 }),
      ...side('thigh', 'R', { x: -28 }),
      ...side('shin', 'R', { x: 62 }),
      ...side('foot', 'R', { x: -14 }),
      ...side('toes', 'R', { x: -35 }),
      ...both('upperArm', { z: -40, y: -20, x: 90 }),
      ...both('forearm', { y: 95 }),
      ...both('hand', { z: -20 }),
      ...hands(flatHand),
    }),
    ground: true,
  },
  {
    id: 'athletic.side-stretch',
    name: 'Side stretch',
    category: 'athletic',
    description: 'Standing side bend to the left, right arm reaching over the head.',
    pose: pose({
      spine1: r({ z: 12 }),
      spine2: r({ z: 14 }),
      spine3: r({ z: 12 }),
      neck: r({ z: 6 }),
      ...side('upperArm', 'R', { z: 100, y: 10 }),
      ...side('forearm', 'R', { y: 18 }),
      ...side('upperArm', 'L', { z: -52 }),
      ...side('forearm', 'L', { y: 10 }),
      ...both('thigh', { z: 6 }),
      ...hands(flatHand),
    }),
    ground: true,
  },

  // Yoga
  {
    id: 'yoga.tree',
    name: 'Tree pose',
    category: 'yoga',
    description: 'Vrikshasana: balancing on the right leg, left sole against the inner right thigh, palms together overhead.',
    pose: pose({
      ...side('thigh', 'L', { x: 48, z: 58, y: 40 }),
      ...side('shin', 'L', { x: 140 }),
      ...side('foot', 'L', { x: 30 }),
      ...both('upperArm', { z: 96, y: 10 }),
      ...both('forearm', { y: 6 }),
      ...hands(flatHand),
    }),
    ground: true,
  },
  {
    id: 'yoga.warrior-2',
    name: 'Warrior II',
    category: 'yoga',
    description: 'Virabhadrasana II: front knee bent over the ankle, back leg straight, arms level with the shoulders, gaze over the front hand.',
    pose: pose({
      pelvis: r({ y: 62 }),
      spine1: r({ y: -20 }),
      spine2: r({ y: -21 }),
      spine3: r({ y: -21 }),
      neck: r({ y: 40 }),
      head: r({ y: 35 }),
      ...side('thigh', 'L', { x: 72, z: 8 }),
      ...side('shin', 'L', { x: 84 }),
      ...side('foot', 'L', { x: -8 }),
      ...side('thigh', 'R', { x: -28, z: 14 }),
      ...side('foot', 'R', { y: -24, x: 12 }),
      ...hands(flatHand),
    }),
    ground: true,
  },
  {
    id: 'yoga.easy-seat',
    name: 'Easy seated pose',
    category: 'yoga',
    description: 'Sukhasana: sitting cross-legged on the floor, spine tall, hands resting on the knees.',
    pose: pose({
      ...both('thigh', { x: 78, z: 44, y: 40 }),
      ...both('shin', { x: 140 }),
      ...both('foot', { x: 20 }),
      ...both('upperArm', { z: -62, y: 40 }),
      ...both('forearm', { y: 26 }),
      ...both('hand', { z: -10 }),
      ...hands(relaxedHand),
    }),
    ground: true,
  },
  {
    id: 'yoga.prayer',
    name: 'Prayer pose',
    category: 'yoga',
    description: 'Pranamasana: standing tall, palms pressed together in front of the chest.',
    pose: pose({
      ...both('upperArm', { z: -64, y: 68 }),
      ...both('forearm', { y: 112, x: -20 }),
      ...both('hand', { z: -62 }),
      ...hands(flatHand),
    }),
    ground: true,
  },

  // Dance
  {
    id: 'dance.aramandi',
    name: 'Aramandi',
    category: 'dance',
    description: 'Bharatanatyam half-sitting stance: heels together, knees bent and turned out, arms extended at shoulder height.',
    note: 'Approximation for reference; hand positions (hastas) are not modelled until the mudra phase.',
    pose: pose({
      ...both('thigh', { x: 40, z: 40, y: 40 }),
      ...both('shin', { x: 80 }),
      ...both('foot', { y: 20, x: -10 }),
      ...both('upperArm', { z: 0, y: 4 }),
      ...both('forearm', { y: 8 }),
      ...both('hand', { z: -50 }),
      ...hands(flatHand),
    }),
    ground: true,
  },
  {
    id: 'dance.chowk',
    name: 'Chowk',
    category: 'dance',
    description: 'Odissi square stance: feet apart and turned out, deep knee bend, upper arms level with forearms raised.',
    note: 'Approximation for reference; not a canonical depiction.',
    pose: pose({
      ...both('thigh', { x: 40, z: 54, y: 44 }),
      ...both('shin', { x: 92 }),
      ...both('foot', { y: 20, x: -14 }),
      ...both('upperArm', { z: 0, x: -90 }),
      ...both('forearm', { y: 88 }),
      ...both('hand', { z: -30 }),
      ...hands(flatHand),
    }),
    ground: true,
  },
  {
    id: 'dance.tribhanga',
    name: 'Tribhanga',
    category: 'dance',
    description: 'The “three bends”: hips, torso and head inclined in alternating directions, weight on the left leg, right leg crossed in front.',
    note: 'Approximation for reference; not a canonical depiction.',
    pose: pose({
      // Weight on the left leg with that hip raised; the right leg crosses in
      // front, resting on its toes; torso and head bend in alternating directions.
      pelvis: r({ z: -12 }),
      spine2: r({ z: -4 }),
      spine3: r({ z: -4 }),
      neck: r({ z: 12 }),
      head: r({ z: 10 }),
      ...side('thigh', 'L', { z: -12 }),
      ...side('thigh', 'R', { x: 22, z: -22 }),
      ...side('shin', 'R', { x: 30 }),
      ...side('foot', 'R', { x: 40 }),
      ...side('upperArm', 'L', { z: -40, y: 20 }),
      ...side('forearm', 'L', { y: 60 }),
      ...side('upperArm', 'R', { z: -76, y: 10 }),
      ...side('forearm', 'R', { y: 20 }),
      ...hands(flatHand),
    }),
    ground: true,
  },
  {
    id: 'dance.contemporary-reach',
    name: 'Contemporary reach',
    category: 'dance',
    description: 'Balancing on the left leg, right leg extended behind, arms reaching forward and back in a long line.',
    pose: pose({
      spine1: r({ x: 16 }),
      spine2: r({ x: 12 }),
      spine3: r({ x: 8 }),
      neck: r({ x: -18 }),
      ...side('thigh', 'L', { x: 12 }),
      ...side('shin', 'L', { x: 10 }),
      ...side('thigh', 'R', { x: -30, z: 4 }),
      ...side('foot', 'R', { x: 45 }),
      ...side('upperArm', 'L', { z: 30, y: 80 }),
      ...side('upperArm', 'R', { z: 10, y: -40 }),
      ...hands(flatHand),
    }),
    ground: true,
  },

  // Martial arts
  {
    id: 'martial.horse-stance',
    name: 'Horse stance',
    category: 'martial',
    description: 'Wide, low stance with thighs near parallel and fists chambered at the hips.',
    pose: pose({
      ...both('thigh', { x: 62, z: 36, y: 12 }),
      ...both('shin', { x: 72 }),
      ...both('foot', { y: 10, x: -10 }),
      ...both('upperArm', { z: -74, y: -32 }),
      ...both('forearm', { y: 104 }),
      ...hands(fist),
    }),
    ground: true,
  },
  {
    id: 'martial.guard',
    name: 'Fighting guard',
    category: 'martial',
    description: 'Orthodox guard: left foot forward, knees soft, fists up protecting the face.',
    pose: pose({
      pelvis: r({ y: -28 }),
      spine2: r({ y: 8, x: 6 }),
      spine3: r({ y: 8 }),
      neck: r({ y: 6, x: 6 }),
      head: r({ y: 6 }),
      ...side('thigh', 'L', { x: 22, z: 6 }),
      ...side('shin', 'L', { x: 20 }),
      ...side('thigh', 'R', { x: -14, z: 8 }),
      ...side('shin', 'R', { x: 18 }),
      ...side('foot', 'R', { y: -20 }),
      ...both('upperArm', { z: -50, y: 40, x: -45 }),
      ...both('forearm', { y: 135 }),
      ...hands(fist),
    }),
    ground: true,
  },
  {
    id: 'martial.front-kick',
    name: 'Front kick',
    category: 'martial',
    description: 'Standing on the left leg, right leg extended forward at hip height, guard up.',
    pose: pose({
      spine1: r({ x: -8 }),
      spine2: r({ x: -4 }),
      ...side('thigh', 'R', { x: 92 }),
      ...side('shin', 'R', { x: 8 }),
      ...side('foot', 'R', { x: -20 }),
      ...side('toes', 'R', { x: -30 }),
      ...side('thigh', 'L', { x: 4 }),
      ...side('shin', 'L', { x: 10 }),
      ...both('upperArm', { z: -50, y: 40, x: -45 }),
      ...both('forearm', { y: 135 }),
      ...hands(fist),
    }),
    ground: true,
  },
  {
    id: 'martial.straight-punch',
    name: 'Straight punch',
    category: 'martial',
    description: 'Right arm fully extended at shoulder height, torso turned into the punch, left fist guarding.',
    pose: pose({
      pelvis: r({ y: 14 }),
      spine2: r({ y: 10 }),
      spine3: r({ y: 10 }),
      head: r({ y: -24 }),
      ...side('thigh', 'L', { x: 22, z: 6 }),
      ...side('shin', 'L', { x: 22 }),
      ...side('thigh', 'R', { x: -16, z: 6 }),
      ...side('shin', 'R', { x: 8 }),
      ...side('foot', 'R', { y: -16 }),
      ...side('upperArm', 'R', { z: -4, y: 86 }),
      ...side('forearm', 'R', { y: 2 }),
      ...side('upperArm', 'L', { z: -50, y: 40, x: -45 }),
      ...side('forearm', 'L', { y: 135 }),
      ...hands(fist),
    }),
    ground: true,
  },
];

/**
 * Grounded hips heights measured on the default body (Masculine) — used only
 * when the renderer can't measure the current body (e.g. no WebGL).
 * Regenerate after changing a grounded preset (see docs/TESTING.md).
 */
const FALLBACK_HIPS_Y: Record<string, number> = {
  'basic.t-pose': 0.0095,
  'basic.a-pose': 0.0095,
  'basic.neutral-standing': 0.0095,
  'basic.relaxed-standing': 0.0414,
  'everyday.walking': -0.0106,
  'everyday.sitting': -0.4194,
  'everyday.crouching': -0.5848,
  'everyday.kneeling': -0.4843,
  'everyday.kneeling-one-knee': -0.3976,
  'everyday.bending': 0.0291,
  'athletic.running': -0.1747,
  'athletic.squat': -0.4766,
  'athletic.lunge': -0.3378,
  'athletic.side-stretch': 0.0057,
  'yoga.tree': 0.0095,
  'yoga.warrior-2': -0.0315,
  'yoga.easy-seat': -0.5534,
  'yoga.prayer': 0.0095,
  'dance.aramandi': -0.1896,
  'dance.chowk': -0.2662,
  'dance.tribhanga': -0.0138,
  'dance.contemporary-reach': -0.0005,
  'martial.horse-stance': -0.2665,
  'martial.guard': -0.0167,
  'martial.front-kick': 0.0184,
  'martial.straight-punch': -0.0006,
};

export const POSE_PRESETS: readonly PosePreset[] = AUTHORED_PRESETS.map((p) => {
  const y = p.ground ? FALLBACK_HIPS_Y[p.id] : undefined;
  return y === undefined ? p : { ...p, pose: { ...p.pose, hips: [p.pose.hips[0], y, p.pose.hips[2]] } };
});

export const POSE_PRESET_MAP: ReadonlyMap<string, PosePreset> = new Map(POSE_PRESETS.map((p) => [p.id, p]));
