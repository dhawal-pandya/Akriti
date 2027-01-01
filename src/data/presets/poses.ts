import type { Contact } from '../../types/contact';
import type { JointRotation, Pose, PoseData, Vec3 } from '../../types/pose';
import { DEFAULT_BODY_MODEL_ID } from '../models/bodyModels';
import { fist, flatHand, relaxedHand } from './handShapes';
import { ACTION_SPECS } from './actionPoses';
import { ACTION_POSE_DATA } from './actionPoses.data';

/**
 * Bundled pose presets — plain, deterministic data in canonical joint IDs
 * with anatomical values (ADR 0005). Applying a preset copies its data into
 * the figure, so the result is fully editable and the preset is never mutated.
 *
 * Every preset is authored against a written description and SOLVED on each
 * bundled body's real mesh (Phase 3.5): contacts such as palms pressed
 * together, hands on thighs, knees and feet on the floor are measured on the
 * skin, not guessed. Bodies differ in proportions, so presets with contacts
 * carry per-body values in `bodies`; use `presetPoseData()` to apply one.
 * `poses.contacts.test.ts` checks the contacts on every body.
 *
 * `ground`: re-measure the hips height on the current body so the lowest
 * point rests on the floor. `FALLBACK_HIPS_Y` holds the heights measured per
 * body, used when the renderer is unavailable. Traditional-form presets are
 * approximations for reference and say so in their notes; they are not
 * canonical depictions.
 */

export type PosePresetCategory = 'basic' | 'everyday' | 'athletic' | 'yoga' | 'dance' | 'martial' | 'action' | 'together' | 'deity' | 'riding';

export interface PosePreset {
  id: string;
  name: string;
  category: PosePresetCategory;
  description: string;
  /** Provenance / caveats for traditional forms. */
  note?: string;
  /** Authored for the default body (Masculine). */
  pose: PoseData;
  /**
   * Joint overrides per body model, merged over `pose.joints`. Bodies differ in
   * proportions (shoulder width, arm length, chest depth), so poses with
   * contacts — palms together, hands on thighs — need their own values.
   */
  bodies?: Partial<Record<string, Pose>>;
  /**
   * What must touch for the pose to read right. When the pose is applied, these
   * are re-established on the figure's actual body (Phase 5.3), so the pose
   * keeps its meaning on any body shape.
   */
  contacts?: Contact[];
  ground: boolean;
  /** Hips per body, when measured for each (action poses); else `pose.hips`. */
  hipsByBody?: Partial<Record<string, Vec3>>;
  /** Airborne: once grounded, the figure is lifted this far (m) off the floor. */
  airborne?: number;
  /** Items the pose holds; added to empty hands when it is applied (Phase 6.5). */
  holds?: { side: 'L' | 'R'; assetId: string }[];
}

export const POSE_CATEGORIES: { id: PosePresetCategory; label: string }[] = [
  { id: 'basic', label: 'Basic' },
  { id: 'everyday', label: 'Everyday' },
  { id: 'athletic', label: 'Athletic' },
  { id: 'yoga', label: 'Yoga' },
  { id: 'dance', label: 'Dance' },
  { id: 'martial', label: 'Martial arts' },
  { id: 'action', label: 'Action' },
  { id: 'together', label: 'Together' },
  { id: 'deity', label: 'Iconography' },
  { id: 'riding', label: 'Riding' },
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

const hands = (left: (s: 'L' | 'R') => Pose, right: (s: 'L' | 'R') => Pose = left): Pose => ({ ...left('L'), ...right('R') });

const pose = (joints: Pose, hips: [number, number, number] = [0, 0, 0]): PoseData => ({ joints, hips });

const flat = (...sides: ('L' | 'R')[]): Contact[] => sides.map((side) => ({ kind: 'foot-flat', side }));
const palmsOn = (on: (s: 'L' | 'R') => string[]): Contact[] => (['L', 'R'] as const).map((side) => ({ kind: 'palm-on', side, on: on(side) }));

// ---- presets ---------------------------------------------------------------

const AUTHORED_PRESETS: PosePreset[] = [
  // Basic
  {
    id: 'basic.t-pose',
    name: 'T-pose',
    category: 'basic',
    description: 'Arms straight out to the sides — the rig’s rest pose.',
    pose: pose({}),
    contacts: flat('L', 'R'),
    ground: true,
  },
  {
    id: 'basic.a-pose',
    name: 'A-pose',
    category: 'basic',
    description: 'Arms angled down about 45°, a common modelling reference pose.',
    pose: pose({ ...both('upperArm', { z: -45 }) }),
    contacts: flat('L', 'R'),
    ground: true,
  },
  {
    id: 'basic.neutral-standing',
    name: 'Neutral standing',
    category: 'basic',
    description: 'Upright, weight even, arms hanging relaxed at the sides with palms towards the thighs.',
    pose: pose({
      ...both('upperArm', { x: -1, y: 1, z: -87 }),
      ...both('forearm', { x: -4, y: 11 }),
      ...both('hand', { x: -5, y: -6, z: -1 }),
      ...hands(relaxedHand),
    }),
    bodies: {
      'ubc-female': {
        ...both('upperArm', { x: -1, y: 7, z: -78 }),
        ...both('forearm', { x: -8, y: 11 }),
        ...both('hand', { x: -9, y: -4, z: 3 }),
      },
    },
    contacts: flat('L', 'R'),
    ground: true,
  },
  {
    id: 'basic.relaxed-standing',
    name: 'Relaxed standing',
    category: 'basic',
    description: 'Contrapposto: weight on the right leg, left hip dropped and knee relaxed forward, shoulders tilted against the hips.',
    pose: pose({
      pelvis: r({ y: -7, z: 10 }),
      spine1: r({ y: 2, z: -7 }),
      spine2: r({ y: 2, z: -6 }),
      spine3: r({ y: 2, z: -5 }),
      neck: r({ z: 4 }),
      head: r({ y: 6, z: 5 }),
      ...side('upperArm', 'L', { x: 1, y: -2, z: -94 }),
      ...side('upperArm', 'R', { x: -2, y: 5, z: -78 }),
      ...side('forearm', 'L', { x: -4, y: 12 }),
      ...side('forearm', 'R', { x: -5, y: 11 }),
      ...side('hand', 'L', { x: -4, y: -6, z: -1 }),
      ...side('hand', 'R', { x: -6, y: -6, z: -1 }),
      ...side('thigh', 'L', { x: 17, y: 6, z: 17 }),
      ...side('thigh', 'R', { z: -11 }),
      ...side('shin', 'L', { x: 27 }),
      ...side('foot', 'L', { x: -12, y: -2, z: -1 }),
      ...side('foot', 'R', { z: -1 }),
      ...hands(relaxedHand),
    }),
    bodies: {
      'ubc-female': {
        ...side('upperArm', 'L', { x: -1, y: 7, z: -85 }),
        ...side('upperArm', 'R', { y: 6, z: -69 }),
        ...side('forearm', 'L', { x: -10, y: 20 }),
        ...side('forearm', 'R', { x: -7, y: 11 }),
        ...side('hand', 'L', { x: -8, y: -2, z: 2 }),
        ...side('hand', 'R', { x: -8, y: -4, z: 3 }),
        ...side('thigh', 'L', { x: 15, y: 2, z: 16 }),
        ...side('shin', 'L', { x: 23 }),
        ...side('foot', 'L', { x: -11, z: 10 }),
        ...side('foot', 'R', { z: 6 }),
      },
    },
    contacts: flat('L', 'R'),
    ground: true,
  },

  // Everyday
  {
    id: 'everyday.walking',
    name: 'Walking',
    category: 'everyday',
    description: 'Mid-stride: left heel striking, right foot pushing off its toes, arms swinging front-to-back opposite the legs.',
    pose: pose({
      pelvis: r({ y: -5 }),
      spine1: r({ y: 2 }),
      spine2: r({ x: 2, y: 3 }),
      spine3: r({ y: 3 }),
      ...side('upperArm', 'L', { x: 9, y: -33, z: -79 }),
      ...side('upperArm', 'R', { x: -25, y: 59, z: -64 }),
      ...side('forearm', 'L', { x: 11, y: -3 }),
      ...side('forearm', 'R', { x: -16, y: 15 }),
      ...side('hand', 'L', { x: 10, y: -5, z: 2 }),
      ...side('hand', 'R', { x: -15, y: -4, z: 1 }),
      ...side('thigh', 'L', { x: 22, y: 2, z: 1 }),
      ...side('thigh', 'R', { x: -15, y: -2, z: 2 }),
      ...side('shin', 'L', { x: -2 }),
      ...side('shin', 'R', { x: 17 }),
      ...side('foot', 'L', { x: 6, y: 1, z: 5 }),
      ...side('foot', 'R', { x: -3, y: -3, z: 2 }),
      ...side('toes', 'R', { x: -26 }),
      ...hands(relaxedHand),
    }),
    bodies: {
      'ubc-female': {
        ...side('thigh', 'L', { x: 19, y: 3, z: 1 }),
        ...side('thigh', 'R', { x: -18, y: -2, z: 2 }),
        ...side('shin', 'L', { x: -5 }),
        ...side('shin', 'R', { x: 15 }),
        ...side('foot', 'L', { x: 10, y: 3, z: -2 }),
        ...side('foot', 'R', { y: -1, z: -5 }),
        ...side('toes', 'R', { x: -28 }),
      },
    },
    ground: true,
  },
  {
    id: 'everyday.sitting',
    name: 'Sitting',
    category: 'everyday',
    description: 'Seated on a chair-height surface, hands resting on the thighs.',
    pose: pose({
      spine1: r({ x: 2 }),
      spine2: r({ x: 2 }),
      head: r({ x: 3 }),
      ...both('upperArm', { x: 15, y: 33, z: -72 }),
      ...both('forearm', { x: 29, y: 65 }),
      ...both('hand', { x: 22, y: -19, z: -47 }),
      ...both('thigh', { x: 87, y: -2, z: 5 }),
      ...both('shin', { x: 78 }),
      ...both('foot', { x: 9, y: -5, z: -2 }),
      ...hands(relaxedHand),
    }),
    bodies: {
      'ubc-female': {
        ...both('upperArm', { x: 40, y: 12, z: -58 }),
        ...both('forearm', { x: 24, y: 76 }),
        ...both('hand', { x: 17, y: -19, z: -48 }),
        ...both('thigh', { x: 85, y: -1, z: 5 }),
        ...both('shin', { x: 76 }),
        ...both('foot', { x: 7, y: -7, z: 2 }),
      },
    },
    contacts: [...palmsOn((s) => [`thigh.${s}`]), ...flat('L', 'R')],
    ground: true,
  },
  {
    id: 'everyday.crouching',
    name: 'Crouching',
    category: 'everyday',
    description: 'Deep crouch on the balls of the feet, heels raised, forearms resting across the knees.',
    pose: pose({
      pelvis: r({ x: -17 }),
      spine1: r({ x: 15 }),
      spine2: r({ x: 8 }),
      spine3: r({ x: 4 }),
      neck: r({ x: -18 }),
      head: r({ x: -12 }),
      ...both('upperArm', { x: -9, y: 87, z: -14 }),
      ...both('forearm', { x: -8, y: 23 }),
      ...both('hand', { x: -23, y: -30, z: 54 }),
      ...both('thigh', { x: 119, y: -17, z: 11 }),
      ...both('shin', { x: 138 }),
      ...both('foot', { x: 6, y: -12, z: -6 }),
      ...both('toes', { x: 5 }),
      ...hands(relaxedHand),
    }),
    bodies: {
      'ubc-female': {
        spine1: r({ x: 13 }),
        ...both('upperArm', { x: -8, y: 72, z: -19 }),
        ...both('forearm', { x: -7, y: 38 }),
        ...both('thigh', { x: 117, y: -15, z: 12 }),
        ...both('shin', { x: 136 }),
        ...both('foot', { x: 8, y: -9, z: -10 }),
      },
    },
    ground: true,
  },
  {
    id: 'everyday.kneeling',
    name: 'Kneeling',
    category: 'everyday',
    description: 'Upright on both knees, shins and the tops of the feet on the floor, arms at the sides.',
    pose: pose({
      ...both('upperArm', { x: -1, y: 1, z: -87 }),
      ...both('forearm', { x: -4, y: 11 }),
      ...both('hand', { x: -5, y: -6, z: -1 }),
      ...both('shin', { x: 84 }),
      ...both('foot', { x: 55 }),
      ...both('toes', { x: 34 }),
      ...hands(relaxedHand),
    }),
    bodies: {
      'ubc-female': {
        ...both('upperArm', { x: -1, y: 7, z: -78 }),
        ...both('forearm', { x: -8, y: 11 }),
        ...both('hand', { x: -9, y: -4, z: 3 }),
        ...both('shin', { x: 87 }),
        ...both('toes', { x: 40 }),
      },
    },
    contacts: [{ kind: 'knee-down', side: 'L' }, { kind: 'knee-down', side: 'R' }],
    ground: true,
  },
  {
    id: 'everyday.kneeling-one-knee',
    name: 'Kneeling on one knee',
    category: 'everyday',
    description: 'Left foot planted, right knee on the floor with the toes tucked under, left forearm resting across the left knee.',
    pose: pose({
      spine1: r({ x: 26 }),
      spine2: r({ x: 19 }),
      neck: r({ x: -16 }),
      head: r({ x: -12 }),
      ...side('upperArm', 'L', { x: -55, y: 99, z: -18 }),
      ...side('upperArm', 'R', { x: -32, y: 60, z: -66 }),
      ...side('forearm', 'L', { x: 5, y: 36 }),
      ...side('forearm', 'R', { x: -25, y: 30 }),
      ...side('hand', 'L', { x: 4, y: -30, z: 3 }),
      ...side('hand', 'R', { x: -13, y: -7, z: -2 }),
      ...side('thigh', 'L', { x: 100, y: -4, z: 3 }),
      ...side('thigh', 'R', { x: -7, z: 1 }),
      ...side('shin', 'L', { x: 96 }),
      ...side('shin', 'R', { x: 94 }),
      ...side('foot', 'L', { x: 2, y: -6, z: 2 }),
      ...side('foot', 'R', { x: 1, y: 1, z: -3 }),
      ...side('toes', 'R', { x: 1 }),
      ...hands(relaxedHand),
    }),
    bodies: {
      'ubc-female': {
        spine1: r({ x: 20 }),
        ...side('upperArm', 'L', { x: -48, y: 86, z: -25 }),
        ...side('upperArm', 'R', { x: -25, y: 49, z: -62 }),
        ...side('forearm', 'L', { x: 8, y: 44 }),
        ...side('forearm', 'R', { x: -20, y: 27 }),
        ...side('hand', 'L', { x: -2, y: -30, z: 15 }),
        ...side('hand', 'R', { x: -18, y: -5, z: 2 }),
        ...side('thigh', 'R', { x: -9, z: 1 }),
        ...side('shin', 'L', { x: 100 }),
        ...side('foot', 'L', { x: -2, y: -6, z: 5 }),
        ...side('foot', 'R', { x: 1, y: -2 }),
        ...side('toes', 'R', { x: 4 }),
      },
    },
    contacts: [...flat('L'), { kind: 'knee-down', side: 'R' }],
    ground: true,
  },
  {
    id: 'everyday.bending',
    name: 'Bending forward',
    category: 'everyday',
    description: 'Hinging at the hips with a long back, knees soft, arms hanging towards the floor.',
    pose: pose({
      pelvis: r({ x: 72 }),
      spine1: r({ x: 6 }),
      spine2: r({ x: 6 }),
      spine3: r({ x: 3 }),
      neck: r({ x: -18 }),
      head: r({ x: -12 }),
      ...both('upperArm', { x: -23, y: 86, z: -6 }),
      ...both('forearm', { x: -23, y: 1 }),
      ...both('hand', { x: -23, y: -4, z: 1 }),
      ...both('thigh', { x: 79 }),
      ...both('shin', { x: 8 }),
      ...both('foot', { x: -3 }),
      ...hands(relaxedHand),
    }),
    bodies: {
      'ubc-female': {
        ...both('thigh', { x: 76 }),
        ...both('shin', { x: 6 }),
      },
    },
    contacts: flat('L', 'R'),
    ground: true,
  },

  // Athletic
  {
    id: 'athletic.running',
    name: 'Running',
    category: 'athletic',
    description: 'Toe-off in a fast run: body leaning forward, left knee driving high, right leg pushing off the toes, elbows bent 90° and swinging opposite the legs.',
    // Solved from figure-space limb directions: trunk 12° forward, drive thigh
    // ~70° up with the shin folded back, rear leg extended behind on its toes,
    // arms swinging front-to-back (not across the body), palms facing in.
    pose: pose({
      pelvis: r({ x: 12, y: -8 }),
      spine1: r({ x: 3, y: 4 }),
      spine2: r({ x: 2, y: 5 }),
      spine3: r({ y: 5 }),
      neck: r({ x: -8, y: -3 }),
      head: r({ x: -8 }),
      ...side('thigh', 'L', { x: 77, y: 3, z: 5 }),
      ...side('shin', 'L', { x: 85 }),
      ...side('foot', 'L', { x: -18, y: -1 }),
      ...side('thigh', 'R', { x: -6, y: -1, z: 5 }),
      ...side('shin', 'R', { x: 17 }),
      ...side('foot', 'R', { x: 6, y: -4, z: -2 }),
      ...side('toes', 'R', { x: -35 }),
      ...side('upperArm', 'R', { x: -63, y: 67, z: -31 }),
      ...side('forearm', 'R', { x: -6, y: 89 }),
      ...side('hand', 'R', { x: -4, y: -3, z: -8 }),
      ...side('upperArm', 'L', { x: 55, y: -44, z: -61 }),
      ...side('forearm', 'L', { x: -8, y: 86 }),
      ...side('hand', 'L', { x: -10, y: -5, z: 5 }),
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
    description: 'Thighs parallel to the floor, heels down, knees tracking over the toes, arms extended forward at shoulder height.',
    pose: pose({
      pelvis: r({ x: 22 }),
      spine1: r({ x: 8 }),
      spine2: r({ x: 4 }),
      neck: r({ x: -14 }),
      head: r({ x: -12 }),
      ...both('upperArm', { x: -1, y: 87, z: 34 }),
      ...both('forearm', { x: -1, y: 1 }),
      ...both('hand', { x: -1, y: -5, z: -2 }),
      ...both('thigh', { x: 104, y: -12, z: 19 }),
      ...both('shin', { x: 98 }),
      ...both('foot', { x: -21, y: -5, z: -2 }),
      ...hands(flatHand),
    }),
    bodies: {
      'ubc-female': {
        ...both('thigh', { x: 101, y: -11, z: 20 }),
        ...both('shin', { x: 96 }),
        ...both('foot', { x: -22, y: -5, z: 2 }),
      },
    },
    contacts: flat('L', 'R'),
    ground: true,
  },
  {
    id: 'athletic.lunge',
    name: 'Lunge',
    category: 'athletic',
    description: 'Long forward lunge: front knee over the ankle, back knee just off the floor on tucked toes, hands on the hips with elbows out.',
    pose: pose({
      spine1: r({ x: -2 }),
      neck: r({ x: 2 }),
      ...side('upperArm', 'L', { x: 90, y: -27, z: -51 }),
      ...side('upperArm', 'R', { x: 90, y: -28, z: -51 }),
      ...side('forearm', 'L', { x: -21, y: 88 }),
      ...side('forearm', 'R', { x: -20, y: 88 }),
      ...side('hand', 'L', { x: -17, y: 5, z: -49 }),
      ...side('hand', 'R', { x: -17, y: 5, z: -48 }),
      ...side('thigh', 'L', { x: 93, z: 2 }),
      ...side('thigh', 'R', { x: -15, y: 45, z: -11 }),
      ...side('shin', 'L', { x: 84 }),
      ...side('shin', 'R', { x: 73 }),
      ...side('foot', 'L', { x: 8, y: -1, z: 7 }),
      ...side('foot', 'R', { x: -30, y: -25, z: -30 }),
      ...side('toes', 'R', { x: 40 }),
      ...hands(flatHand),
    }),
    bodies: {
      'ubc-female': {
        ...side('upperArm', 'L', { x: 80, y: -57, z: -40 }),
        ...side('upperArm', 'R', { x: 84, y: -57, z: -41 }),
        ...side('forearm', 'L', { x: -9, y: 91 }),
        ...side('forearm', 'R', { x: -9, y: 92 }),
        ...side('hand', 'L', { x: -11, y: 11, z: -15 }),
        ...side('hand', 'R', { x: -11, y: 10, z: -20 }),
        ...side('thigh', 'L', { x: 94, y: 5, z: 3 }),
        ...side('thigh', 'R', { x: -19, y: -44, z: 15 }),
        ...side('shin', 'L', { x: 82 }),
        ...side('shin', 'R', { x: 70 }),
        ...side('foot', 'L', { x: 10, y: -2, z: 20 }),
        ...side('foot', 'R', { x: -30, y: 30, z: -29 }),
        ...side('toes', 'R', { x: -44 }),
      },
    },
    contacts: [...palmsOn(() => ['pelvis', 'spine1']), ...flat('L')],
    ground: true,
  },
  {
    id: 'athletic.side-stretch',
    name: 'Side stretch',
    category: 'athletic',
    description: 'Standing side bend to the left, right arm reaching over the head, left hand sliding down the outer thigh.',
    pose: pose({
      spine1: r({ z: 10 }),
      spine2: r({ z: 12 }),
      spine3: r({ z: 10 }),
      neck: r({ z: 4 }),
      ...side('clavicle', 'R', { z: 9 }),
      ...side('upperArm', 'L', { x: 12, y: -28, z: -69 }),
      ...side('upperArm', 'R', { x: -18, y: 92, z: 86 }),
      ...side('forearm', 'L', { x: 7, y: 28 }),
      ...side('forearm', 'R', { x: -32, y: 16 }),
      ...side('hand', 'L', { x: 7, y: -24, z: -11 }),
      ...side('hand', 'R', { x: -32, y: -3, z: 10 }),
      ...both('thigh', { z: 4 }),
      ...hands(flatHand),
    }),
    bodies: {
      'ubc-female': {
        ...side('upperArm', 'L', { x: -2, y: 5, z: -61 }),
        ...side('forearm', 'L', { x: -1, y: -3 }),
        ...side('hand', 'L', { x: -2, y: -6, z: -8 }),
      },
    },
    contacts: flat('L', 'R'),
    ground: true,
  },

  // Yoga
  {
    id: 'yoga.tree',
    name: 'Tree pose',
    category: 'yoga',
    description: 'Vrikshasana: balancing on the right leg, left sole pressed to the inner right thigh, knee out, arms straight overhead with palms together.',
    // Solved on each body's mesh: sole on the inner thigh, palms meeting above the head.
    pose: pose({
      ...side('thigh', 'L', { x: 54, y: 45, z: 63 }),
      ...side('shin', 'L', { x: 150 }),
      ...side('foot', 'L', { x: -5, y: 7, z: -6 }),
      ...both('clavicle', { z: -1 }),
      ...both('upperArm', { x: 53, y: -28, z: 110 }),
      ...both('forearm', { x: 53, y: -9 }),
      ...both('hand', { x: 45, y: 18, z: -20 }),
      ...hands(flatHand),
    }),
    bodies: {
      'ubc-female': {
        ...side('thigh', 'L', { x: 66, y: 45, z: 63 }),
        ...side('foot', 'L', { y: 21, z: -11 }),
        ...both('clavicle', { z: -3 }),
        ...both('upperArm', { x: 49, y: -31, z: 107 }),
        ...both('forearm', { x: 53, y: -6 }),
        ...both('hand', { x: 45, y: 13, z: -14 }),
      },
    },
    contacts: [{ kind: 'palms' }, { kind: 'sole-on', side: 'L', on: ['thigh.R'] }, ...flat('R')],
    ground: true,
  },
  {
    id: 'yoga.warrior-2',
    name: 'Warrior II',
    category: 'yoga',
    description: 'Virabhadrasana II: front knee bent over the ankle, back leg straight with the foot flat and turned in, arms level with the shoulders, gaze over the front hand.',
    pose: pose({
      pelvis: r({ y: 40 }),
      spine1: r({ y: -13 }),
      spine2: r({ y: -14 }),
      spine3: r({ y: -13 }),
      neck: r({ y: 40 }),
      head: r({ y: 34 }),
      ...both('upperArm', { y: 2 }),
      ...both('forearm', { y: -3 }),
      ...both('hand', { y: -6, z: -2 }),
      ...side('thigh', 'L', { x: 77, y: 9, z: 45 }),
      ...side('thigh', 'R', { x: -12, y: 10, z: 50 }),
      ...side('shin', 'L', { x: 74 }),
      ...side('shin', 'R', { x: -5 }),
      ...side('foot', 'L', { x: 6, y: 7, z: -5 }),
      ...side('foot', 'R', { x: -7, y: 1, z: 3 }),
      ...hands(flatHand),
    }),
    bodies: {
      'ubc-female': {
        ...both('hand', { y: -4, z: -1 }),
        ...side('thigh', 'L', { x: 67, y: 16, z: 45 }),
        ...side('thigh', 'R', { x: -3, y: 1, z: 48 }),
        ...side('shin', 'L', { x: 66 }),
        ...side('foot', 'L', { x: 6, y: 1, z: 5 }),
        ...side('foot', 'R', { y: 6, z: 20 }),
      },
    },
    contacts: flat('L', 'R'),
    ground: true,
  },
  {
    id: 'yoga.easy-seat',
    name: 'Easy seated pose',
    category: 'yoga',
    description: 'Sukhasana: sitting cross-legged on the floor, spine tall, hands resting on the knees.',
    pose: pose({
      ...side('upperArm', 'L', { x: 1, y: 24, z: -46 }),
      ...side('upperArm', 'R', { x: 3, y: 24, z: -44 }),
      ...side('forearm', 'L', { x: -1, y: 87 }),
      ...side('forearm', 'R', { x: 3, y: 81 }),
      ...side('hand', 'L', { x: 34, y: -30, z: -31 }),
      ...side('hand', 'R', { x: 27, y: -30, z: -31 }),
      ...side('thigh', 'L', { x: 125, y: 60, z: 24 }),
      ...side('thigh', 'R', { x: 122, y: 60, z: 27 }),
      ...side('shin', 'L', { x: 132 }),
      ...side('shin', 'R', { x: 122 }),
      ...side('foot', 'L', { x: -30, y: -2, z: -30 }),
      ...side('foot', 'R', { x: -22, z: -12 }),
      ...hands(relaxedHand),
    }),
    bodies: {
      'ubc-female': {
        ...side('upperArm', 'L', { x: 15, y: 3, z: -35 }),
        ...side('upperArm', 'R', { x: 14, y: 5, z: -35 }),
        ...side('forearm', 'L', { x: 9, y: 89 }),
        ...side('forearm', 'R', { x: 9, y: 87 }),
        ...side('hand', 'L', { x: 15, y: -30, z: -23 }),
        ...side('hand', 'R', { x: 14, y: -30, z: -23 }),
        ...side('thigh', 'L', { x: 125, y: 60, z: 27 }),
        ...side('thigh', 'R', { x: 124, y: 60, z: 27 }),
        ...side('foot', 'L', { x: -8, y: 14, z: -30 }),
        ...side('foot', 'R', { x: 52, y: -30, z: 30 }),
      },
    },
    contacts: palmsOn((s) => [`shin.${s}`, `thigh.${s}`]),
    ground: true,
  },
  {
    id: 'yoga.prayer',
    name: 'Prayer pose',
    category: 'yoga',
    description: 'Pranamasana: standing tall, palms pressed together in front of the sternum, fingers up, elbows out.',
    // Solved on each body's mesh: palms flat against each other at the sternum.
    pose: pose({
      ...both('upperArm', { x: -16, y: 79, z: -41 }),
      ...both('forearm', { x: 16, y: 102 }),
      ...both('hand', { x: -9, y: -5, z: -69 }),
      ...hands(flatHand),
    }),
    bodies: {
      'ubc-female': {
        ...both('upperArm', { x: -14, y: 62, z: -47 }),
        ...both('forearm', { x: 14, y: 116 }),
        ...both('hand', { x: -3, y: 3, z: -58 }),
      },
    },
    contacts: [{ kind: 'palms' }, ...flat('L', 'R')],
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
      ...both('upperArm', { x: -29, y: 5 }),
      ...both('forearm', { x: -29, y: -2 }),
      ...both('hand', { x: -29, z: -4 }),
      ...both('thigh', { x: 40, y: 60, z: 34 }),
      ...both('shin', { x: 78 }),
      ...both('foot', { x: -30, y: -7, z: 21 }),
      ...hands(flatHand),
    }),
    bodies: {
      'ubc-female': {
        ...both('hand', { x: -29, y: 2, z: -4 }),
        ...both('thigh', { x: 38, y: 60, z: 33 }),
      },
    },
    contacts: flat('L', 'R'),
    ground: true,
  },
  {
    id: 'dance.chowk',
    name: 'Chowk',
    category: 'dance',
    description: 'Odissi square stance: feet apart and turned out, deep knee bend, upper arms level with forearms raised.',
    note: 'Approximation for reference; not a canonical depiction.',
    pose: pose({
      ...both('upperArm', { x: -81, y: 3, z: 3 }),
      ...both('forearm', { x: -1, y: 81 }),
      ...both('hand', { x: 2, y: -1, z: -8 }),
      ...both('thigh', { x: 51, y: 31, z: 42 }),
      ...both('shin', { x: 70 }),
      ...both('foot', { x: -9, y: 1 }),
      ...hands(flatHand),
    }),
    bodies: {
      'ubc-female': {
        ...both('thigh', { x: 48, y: 31, z: 40 }),
        ...both('shin', { x: 67 }),
        ...both('foot', { x: -10, y: -2, z: 9 }),
      },
    },
    contacts: flat('L', 'R'),
    ground: true,
  },
  {
    id: 'dance.tribhanga',
    name: 'Tribhanga',
    category: 'dance',
    description: 'The “three bends”: hips, torso and head inclined in alternating directions, weight on the left leg, right leg crossed in front on its toes, arms raised to the right as if holding a flute (Venugopala).',
    note: 'Approximation for reference; not a canonical depiction.',
    pose: pose({
      pelvis: r({ z: -7 }),
      spine1: r({ z: -3 }),
      spine2: r({ z: -3 }),
      spine3: r({ z: -2 }),
      neck: r({ y: -6, z: 12 }),
      head: r({ z: 9 }),
      ...side('upperArm', 'L', { x: -27, y: 110, z: -2 }),
      ...side('upperArm', 'R', { x: -20, y: -6, z: 22 }),
      ...side('forearm', 'L', { x: -20, y: 81 }),
      ...side('forearm', 'R', { x: -20, y: 124 }),
      ...side('hand', 'L', { x: -19, y: -6 }),
      ...side('hand', 'R', { x: -19, y: -3, z: 14 }),
      ...side('thigh', 'L', { x: 1, y: 8, z: -9 }),
      ...side('thigh', 'R', { x: 23, y: 9, z: -11 }),
      ...side('shin', 'L', { x: -5 }),
      ...side('shin', 'R', { x: 27 }),
      ...side('foot', 'L', { x: 5, y: 7, z: 1 }),
      ...side('foot', 'R', { x: 11, y: 12, z: -21 }),
      ...hands(relaxedHand),
    }),
    bodies: {
      'ubc-female': {
        ...side('upperArm', 'L', { x: -26, y: 96, z: -7 }),
        ...side('upperArm', 'R', { x: -16, y: -18, z: 17 }),
        ...side('forearm', 'L', { x: -20, y: 97 }),
        ...side('forearm', 'R', { x: -8, y: 117 }),
        ...side('hand', 'R', { x: -7, y: -3, z: 16 }),
        ...side('thigh', 'L', { x: -1, y: 6, z: -9 }),
        ...side('thigh', 'R', { x: 26, y: 5, z: -13 }),
        ...side('shin', 'R', { x: 35 }),
        ...side('foot', 'L', { x: 1, y: 5, z: 9 }),
        ...side('foot', 'R', { x: 22, y: 12, z: 8 }),
      },
    },
    contacts: flat('L'),
    ground: true,
  },
  {
    id: 'dance.contemporary-reach',
    name: 'Contemporary reach',
    category: 'dance',
    description: 'Balancing on the left leg, right leg extended behind, arms reaching forward and back in a long line.',
    pose: pose({
      pelvis: r({ x: 18 }),
      spine1: r({ x: 6 }),
      spine2: r({ x: 4 }),
      spine3: r({ x: 2 }),
      neck: r({ x: -12 }),
      head: r({ x: -6 }),
      ...side('upperArm', 'L', { x: -11, y: 65, z: 74 }),
      ...side('upperArm', 'R', { x: -1, y: -66, z: -46 }),
      ...side('forearm', 'L', { x: -11 }),
      ...side('forearm', 'R', { x: -2, y: -8 }),
      ...side('hand', 'L', { x: -10, y: -2, z: 16 }),
      ...side('hand', 'R', { x: -1, y: -5, z: 11 }),
      ...side('thigh', 'L', { x: 16, y: 4 }),
      ...side('thigh', 'R', { x: -30, y: 1, z: 4 }),
      ...side('shin', 'L', { x: 3 }),
      ...side('shin', 'R', { x: 10 }),
      ...side('foot', 'L', { x: -7, y: 4, z: 2 }),
      ...side('foot', 'R', { x: 55, y: 1 }),
      ...hands(flatHand),
    }),
    bodies: {
      'ubc-female': {
        ...side('hand', 'L', { x: -11, z: 17 }),
        ...side('thigh', 'L', { x: 13, y: 3 }),
        ...side('shin', 'L', { x: 1 }),
        ...side('shin', 'R', { x: 13 }),
        ...side('foot', 'L', { x: -8, y: 4, z: 6 }),
      },
    },
    contacts: flat('L'),
    ground: true,
  },

  // Martial arts
  {
    id: 'martial.horse-stance',
    name: 'Horse stance',
    category: 'martial',
    description: 'Wide, low stance, feet parallel, knees over the feet, fists chambered at the lower ribs with palms up and elbows back.',
    pose: pose({
      ...both('upperArm', { x: 90, y: -76, z: -68 }),
      ...both('forearm', { x: -42, y: 95 }),
      ...both('hand', { x: -45, y: 12, z: 7 }),
      ...both('thigh', { x: 67, y: 12, z: 38 }),
      ...both('shin', { x: 68 }),
      ...both('foot', { y: -22, z: -15 }),
      ...hands(fist),
    }),
    bodies: {
      'ubc-female': {
        ...both('upperArm', { x: 88, y: -81, z: -59 }),
        ...both('forearm', { x: -43, y: 104 }),
        ...both('hand', { x: -44, y: 9, z: 12 }),
        ...both('thigh', { x: 63, y: 15, z: 40 }),
        ...both('foot', { x: -2, y: -30, z: 3 }),
      },
    },
    contacts: flat('L', 'R'),
    ground: true,
  },
  {
    id: 'martial.guard',
    name: 'Fighting guard',
    category: 'martial',
    description: 'Orthodox guard: left foot forward, rear foot turned out, knees soft, lead fist in front of the chin, rear fist by the cheek, elbows down.',
    pose: pose({
      pelvis: r({ y: -28 }),
      spine1: r({ x: 4, y: 6 }),
      spine2: r({ x: 4, y: 6 }),
      spine3: r({ y: 4 }),
      neck: r({ x: 4, y: 6 }),
      head: r({ x: 6, y: 6 }),
      ...side('upperArm', 'L', { x: -33, y: 87, z: -3 }),
      ...side('upperArm', 'R', { x: -67, y: 98, z: -37 }),
      ...side('forearm', 'L', { x: -18, y: 65 }),
      ...side('forearm', 'R', { x: -8, y: 121 }),
      ...side('hand', 'L', { x: -11, y: 12, z: -52 }),
      ...side('hand', 'R', { x: -6, y: -8, z: -15 }),
      ...side('thigh', 'L', { x: 21, y: 12, z: 11 }),
      ...side('thigh', 'R', { x: 5, y: -9, z: 7 }),
      ...side('shin', 'L', { x: 9 }),
      ...side('shin', 'R', { x: 15 }),
      ...side('foot', 'L', { x: 17, y: 4, z: -7 }),
      ...side('foot', 'R', { x: -8, y: 9, z: 30 }),
      ...hands(fist),
    }),
    bodies: {
      'ubc-female': {
        ...side('upperArm', 'L', { x: -34, y: 74, z: -9 }),
        ...side('upperArm', 'R', { x: -80, y: 94, z: -49 }),
        ...side('forearm', 'L', { x: -18, y: 75 }),
        ...side('forearm', 'R', { x: -11, y: 128 }),
        ...side('hand', 'L', { x: -12, y: 14, z: -48 }),
        ...side('hand', 'R', { x: -8, y: -5 }),
        ...side('thigh', 'L', { x: 19, y: 19, z: 11 }),
        ...side('thigh', 'R', { x: 5, y: 3, z: 9 }),
        ...side('shin', 'L', { x: 7 }),
        ...side('foot', 'L', { x: 20, y: 1, z: -14 }),
        ...side('foot', 'R', { x: -7, y: 11, z: -10 }),
      },
    },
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
      neck: r({ x: 4 }),
      head: r({ x: 4 }),
      ...side('upperArm', 'L', { x: -36, y: 85, z: -26 }),
      ...side('upperArm', 'R', { x: -52, y: 89, z: -48 }),
      ...side('forearm', 'L', { x: -19, y: 80 }),
      ...side('forearm', 'R', { x: -7, y: 130 }),
      ...side('hand', 'L', { x: -13, y: 4, z: -45 }),
      ...side('hand', 'R', { x: -4, y: -22, z: -35 }),
      ...side('thigh', 'L', { x: -2, y: 7, z: 1 }),
      ...side('thigh', 'R', { x: 87 }),
      ...side('shin', 'L', { x: 3 }),
      ...side('shin', 'R', { x: -5 }),
      ...side('foot', 'L', { x: -7, y: 9, z: 4 }),
      ...side('foot', 'R', { x: 44 }),
      ...hands(fist),
    }),
    bodies: {
      'ubc-female': {
        ...side('upperArm', 'L', { x: -53, y: 82, z: -42 }),
        ...side('upperArm', 'R', { x: -66, y: 82, z: -66 }),
        ...side('forearm', 'L', { x: -12, y: 89 }),
        ...side('forearm', 'R', { x: -8, y: 139 }),
        ...side('hand', 'L', { x: -10, y: 6, z: -25 }),
        ...side('hand', 'R', { x: -5, y: -15, z: -14 }),
        ...side('thigh', 'L', { x: -5, y: 7, z: 1 }),
        ...side('thigh', 'R', { x: 85 }),
        ...side('shin', 'L', { x: 1 }),
        ...side('foot', 'L', { x: -9, y: 8, z: 7 }),
        ...side('foot', 'R', { x: 47 }),
      },
    },
    contacts: flat('L'),
    ground: true,
  },
  {
    id: 'martial.straight-punch',
    name: 'Straight punch',
    category: 'martial',
    description: 'Right arm fully extended at shoulder height to the centreline, wrist straight, torso turned into the punch, rear heel up, left fist guarding the chin.',
    pose: pose({
      pelvis: r({ y: 12 }),
      spine1: r({ x: 2, y: 8 }),
      spine2: r({ x: 2, y: 8 }),
      spine3: r({ y: 6 }),
      neck: r({ y: -16 }),
      head: r({ y: -16 }),
      ...side('clavicle', 'R', { y: 25 }),
      ...side('upperArm', 'L', { x: -89, y: 115, z: -22 }),
      ...side('upperArm', 'R', { y: 44, z: 5 }),
      ...side('forearm', 'L', { x: -13, y: 69 }),
      ...side('forearm', 'R', { y: -3 }),
      ...side('hand', 'L', { x: -11, y: 12, z: 12 }),
      ...side('hand', 'R', { y: -6, z: -2 }),
      ...side('thigh', 'L', { x: 25, y: 7, z: -2 }),
      ...side('thigh', 'R', { x: -2, y: 9, z: 3 }),
      ...side('shin', 'L', { x: 4 }),
      ...side('shin', 'R', { x: 20 }),
      ...side('foot', 'L', { x: 31, y: -18, z: -16 }),
      ...side('foot', 'R', { x: -1, y: 30, z: 30 }),
      ...hands(fist),
    }),
    bodies: {
      'ubc-female': {
        ...side('upperArm', 'L', { x: -90, y: 108, z: -30 }),
        ...side('upperArm', 'R', { y: 40, z: 5 }),
        ...side('forearm', 'L', { x: -18, y: 79 }),
        ...side('hand', 'L', { x: -11, y: 10, z: 18 }),
        ...side('hand', 'R', { y: -4, z: -1 }),
        ...side('thigh', 'L', { x: 23, y: 8, z: -3 }),
        ...side('thigh', 'R', { x: -5, y: 23, z: 6 }),
        ...side('shin', 'L', { x: 1 }),
        ...side('shin', 'R', { x: 17 }),
        ...side('foot', 'L', { x: 46, y: -19, z: -26 }),
        ...side('foot', 'R', { x: 2, y: 21, z: 2 }),
      },
    },
    ground: true,
  },

  // ---- riding (Phase 14, task 9): on a creature's seat (Body → the rider's "Rides") ----------
  {
    id: 'riding.astride',
    name: 'Astride',
    category: 'riding',
    description: 'Sitting tall astride a horse, a bull or a lion: thighs round its barrel, heels down, hands low in front holding the reins.',
    pose: pose({
      spine1: r({ x: 3 }),
      spine2: r({ x: 2 }),
      head: r({ x: 4 }),
      ...both('upperArm', { x: 25, y: 22, z: -70 }),
      ...both('forearm', { x: 20, y: 80 }),
      ...both('hand', { x: 10, y: -10, z: -30 }),
      ...both('thigh', { x: 38, y: 8, z: 34 }),
      ...both('shin', { x: 68 }),
      ...both('foot', { x: -12 }),
      ...hands(fist),
    }),
    ground: true,
  },
  {
    id: 'riding.neck',
    name: 'On an elephant’s neck',
    category: 'riding',
    description: 'Astride an elephant’s neck as a mahout sits: knees wide, feet tucked behind its ears, hands resting on its head.',
    pose: pose({
      spine1: r({ x: 6 }),
      spine2: r({ x: 4 }),
      head: r({ x: 6 }),
      ...both('upperArm', { x: 30, y: 25, z: -62 }),
      ...both('forearm', { x: 15, y: 60 }),
      ...both('hand', { x: 15, y: -10, z: -20 }),
      ...both('thigh', { x: 30, y: 5, z: 68 }),
      ...both('shin', { x: 70 }),
      ...both('foot', { x: 15 }),
      ...hands(relaxedHand),
    }),
    ground: true,
  },
  {
    id: 'riding.side',
    name: 'Side-saddle',
    category: 'riding',
    description: 'Sitting sideways on a creature’s back, both legs down its left side, hands resting in the lap.',
    pose: pose({
      spine1: r({ x: 2 }),
      spine2: r({ x: 2 }),
      head: r({ x: 3 }),
      ...both('upperArm', { x: 15, y: 33, z: -72 }),
      ...both('forearm', { x: 29, y: 65 }),
      ...both('hand', { x: 22, y: -19, z: -47 }),
      ...both('thigh', { x: 62, y: 0, z: 4 }),
      ...both('shin', { x: 70 }),
      ...both('foot', { x: 10 }),
      ...hands(relaxedHand),
    }),
    ground: true,
  },
];

/**
 * Grounded hips heights per body (lowest skin point on the floor), measured on
 * the real meshes by `poses.contacts.test.ts` — used only when the renderer
 * can't measure the current body (e.g. no WebGL). That test fails with the
 * new values if a preset changes; paste them here.
 */
const FALLBACK_HIPS_Y: Record<string, Record<string, number>> = {
  'basic.t-pose': { 'ubc-male': 0.01, 'ubc-female': 0.008 },
  'basic.a-pose': { 'ubc-male': 0.01, 'ubc-female': 0.008 },
  'basic.neutral-standing': { 'ubc-male': 0.01, 'ubc-female': 0.008 },
  'basic.relaxed-standing': { 'ubc-male': -0.011, 'ubc-female': -0.012 },
  'everyday.walking': { 'ubc-male': -0.04, 'ubc-female': -0.039 },
  'everyday.sitting': { 'ubc-male': -0.394, 'ubc-female': -0.388 },
  'everyday.crouching': { 'ubc-male': -0.693, 'ubc-female': -0.66 },
  'everyday.kneeling': { 'ubc-male': -0.479, 'ubc-female': -0.495 },
  'everyday.kneeling-one-knee': { 'ubc-male': -0.485, 'ubc-female': -0.496 },
  'everyday.bending': { 'ubc-male': 0.025, 'ubc-female': 0.005 },
  'riding.astride': { 'ubc-male': -0.19, 'ubc-female': -0.194 },
  'riding.neck': { 'ubc-male': -0.416, 'ubc-female': -0.407 },
  'riding.side': { 'ubc-male': -0.176, 'ubc-female': -0.186 },
  'athletic.running': { 'ubc-male': -0.045, 'ubc-female': -0.039 },
  'athletic.squat': { 'ubc-male': -0.411, 'ubc-female': -0.403 },
  'athletic.lunge': { 'ubc-male': -0.439, 'ubc-female': -0.457 },
  'athletic.side-stretch': { 'ubc-male': 0.008, 'ubc-female': 0.006 },
  'yoga.tree': { 'ubc-male': 0.01, 'ubc-female': 0.008 },
  'yoga.warrior-2': { 'ubc-male': -0.346, 'ubc-female': -0.306 },
  'yoga.easy-seat': { 'ubc-male': -0.903, 'ubc-female': -0.865 },
  'yoga.prayer': { 'ubc-male': 0.01, 'ubc-female': 0.008 },
  'dance.aramandi': { 'ubc-male': -0.263, 'ubc-female': -0.257 },
  'dance.chowk': { 'ubc-male': -0.234, 'ubc-female': -0.224 },
  'dance.tribhanga': { 'ubc-male': -0.003, 'ubc-female': -0.007 },
  'dance.contemporary-reach': { 'ubc-male': 0.003, 'ubc-female': -0.005 },
  'martial.horse-stance': { 'ubc-male': -0.286, 'ubc-female': -0.281 },
  'martial.guard': { 'ubc-male': -0.02, 'ubc-female': -0.016 },
  'martial.front-kick': { 'ubc-male': -0.001, 'ubc-female': -0.006 },
  'martial.straight-punch': { 'ubc-male': -0.005, 'ubc-female': 0.012 },
};

/**
 * Action poses (Phase 6.5): solved from their targets per body
 * (`actionPoses.ts`, `actionPoses.generate.test.ts`).
 */
const ACTION_PRESETS: PosePreset[] = ACTION_SPECS.flatMap((spec) => {
  const data = ACTION_POSE_DATA[spec.id];
  const main = data?.[DEFAULT_BODY_MODEL_ID];
  if (!data || !main) return [];
  return [
    {
      id: spec.id,
      name: spec.name,
      category: spec.category ?? 'action',
      description: spec.description,
      ...(spec.note ? { note: spec.note } : {}),
      pose: { joints: main.joints, hips: main.hips },
      bodies: Object.fromEntries(Object.entries(data).filter(([b]) => b !== DEFAULT_BODY_MODEL_ID).map(([b, d]) => [b, d.joints])),
      hipsByBody: Object.fromEntries(Object.entries(data).map(([b, d]) => [b, d.hips])),
      ...(spec.contacts ? { contacts: spec.contacts } : {}),
      ground: true,
      ...(spec.airborne ? { airborne: spec.airborne } : {}),
      holds: spec.holds,
    },
  ];
});

export const POSE_PRESETS: readonly PosePreset[] = [...AUTHORED_PRESETS, ...ACTION_PRESETS];

/**
 * The pose a preset applies to a given body: its overrides merged in, and the
 * hips height measured on that body as the fallback for grounded presets.
 */
export function presetPoseData(preset: PosePreset, bodyModelId: string): PoseData {
  const joints = { ...preset.pose.joints, ...(preset.bodies?.[bodyModelId] ?? {}) };
  if (preset.hipsByBody) {
    const h = preset.hipsByBody[bodyModelId] ?? preset.hipsByBody[DEFAULT_BODY_MODEL_ID] ?? preset.pose.hips;
    return { joints, hips: [h[0], h[1], h[2]] };
  }
  const measured = preset.ground ? (FALLBACK_HIPS_Y[preset.id]?.[bodyModelId] ?? FALLBACK_HIPS_Y[preset.id]?.[DEFAULT_BODY_MODEL_ID]) : undefined;
  const [x, y, z] = preset.pose.hips;
  return { joints, hips: [x, measured ?? y, z] };
}

export const POSE_PRESET_MAP: ReadonlyMap<string, PosePreset> = new Map(POSE_PRESETS.map((p) => [p.id, p]));
