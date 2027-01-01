import type { EulerOrder } from 'three';
import type { AxisDef, JointFrameDef } from '../rigging/jointFrames';
import type { CreatureBoneDef } from './creatureRig';
import { HORSE_BONES } from './horseRig';
import { LION_BONES } from './lionRig';
import { BULL_BONES } from './bullRig';
import { ELEPHANT_BONES } from './elephantRig';
import { SERPENTS, serpentBones, serpentFrames, serpentRegions } from './serpentRig';

/**
 * Creature bodies and their joints (Roadmap 2, Phase 14, tasks 2 and 3).
 *
 * A creature is a figure whose body is an animal's: it is chosen in the Body
 * section like the human bodies, and posed, moved, saved and undone the same
 * way. Its joints are named `<species>.<bone>` (`horse.neck1`,
 * `horse.cannon.L`), so they never meet a human joint's name in a pose, and
 * each has a frame like the figures' (jointFrames.ts): stored values are
 * anatomical and side-symmetric, positive is the first word of each label.
 *
 * A creature's bones rest unrotated in its own space (+X its left, +Y up,
 * +Z its front), so its frames' axes are the creature's axes.
 */

export interface CreatureBody {
  /** The figure's body id. */
  id: string;
  name: string;
  /** Standing height to the top of the head, in metres (for framing). */
  heightM: number;
  /** Half its width across, ears and tusks included (m): how far from it another figure may stand. */
  halfWidthM: number;
  bones: readonly CreatureBoneDef[];
  /** The joint list's groups, in order: joint ids of this body. */
  regions: ReadonlyArray<{ label: string; joints: string[] }>;
}

export interface CreatureJointDef {
  id: string;
  /** The bone of the species' skeleton it turns. */
  boneId: string;
  species: string;
  label: string;
  /** Parent joint id; null for the body's first joint. */
  parent: string | null;
  side: 'L' | 'R' | 'C';
}

const ax = (label: string, min: number, max: number, sign: 1 | -1 = 1): AxisDef => ({ label, min, max, sign });
const frame = (order: EulerOrder, x: AxisDef, y: AxisDef, z: AxisDef, display: JointFrameDef['display'] = ['x', 'y', 'z']): JointFrameDef => ({ order, x, y, z, selectable: true, display });

/**
 * The horse's joints. Raw rotations about +X turn a limb hanging down
 * backwards, a neck or head forwards and down, and the tail up; each axis's
 * sign turns that into the label's first word.
 */
const HORSE_FRAMES: Record<string, JointFrameDef> = {
  // The hindquarters carry the whole body: rearing lifts the front.
  pelvis: frame('YXZ', ax('Rear up / dip', -25, 80, -1), ax('Turn left / right', -45, 45), ax('Lean left / right', -20, 20, -1)),
  spine1: frame('YXZ', ax('Round / hollow', -12, 18), ax('Bend left / right', -15, 15), ax('Twist left / right', -10, 10, -1)),
  spine2: frame('YXZ', ax('Round / hollow', -12, 18), ax('Bend left / right', -15, 15), ax('Twist left / right', -10, 10, -1)),
  spine3: frame('YXZ', ax('Round / hollow', -15, 20), ax('Bend left / right', -15, 15), ax('Twist left / right', -10, 10, -1)),
  neck1: frame('YXZ', ax('Lower / raise', -40, 70), ax('Turn left / right', -45, 45), ax('Tilt left / right', -25, 25, -1)),
  neck2: frame('YXZ', ax('Lower / raise', -40, 65), ax('Turn left / right', -45, 45), ax('Tilt left / right', -25, 25, -1)),
  neck3: frame('YXZ', ax('Lower / raise', -40, 55), ax('Turn left / right', -40, 40), ax('Tilt left / right', -25, 25, -1)),
  head: frame('YXZ', ax('Tuck in / stretch out', -80, 70), ax('Turn left / right', -45, 45), ax('Tilt left / right', -35, 35, -1)),
  // An ear stands up: about +X its tip goes forwards.
  ear: frame('XZY', ax('Prick forward / pin back', -80, 35), ax('Turn out / in', -30, 90), ax('Droop out / up', -15, 60, -1)),
  // The tail runs back and down: about +X it lifts; about +Y its tip goes to the right.
  tail1: frame('XYZ', ax('Raise / lower', -30, 100), ax('Swish left / right', -60, 60, -1), ax('Twist', -20, 20)),
  tail2: frame('XYZ', ax('Raise / lower', -40, 70), ax('Swish left / right', -50, 50, -1), ax('Twist', -20, 20)),
  tail3: frame('XYZ', ax('Raise / lower', -40, 60), ax('Swish left / right', -45, 45, -1), ax('Twist', -20, 20)),
  // The forelegs. A limb hangs down: twist first, then out/in, then the swing.
  scapula: frame('XZY', ax('Swing forward / back', -20, 25, -1), ax('Turn in / out', -8, 8), ax('Out / in', -8, 12)),
  upperArm: frame('XZY', ax('Reach forward / back', -40, 100, -1), ax('Turn in / out', -20, 20), ax('Out / in', -15, 35)),
  forearm: frame('XZY', ax('Bend / straighten', -30, 120, -1), ax('Turn in / out', -10, 10), ax('Out / in', -10, 15)),
  cannon: frame('XZY', ax('Bend / straighten', -5, 145), ax('Turn in / out', -10, 10), ax('Out / in', -8, 10)),
  pastern: frame('XZY', ax('Bend / straighten', -45, 125), ax('Turn in / out', -8, 8), ax('Out / in', -8, 8)),
  hoof: frame('XZY', ax('Bend / straighten', -25, 70), ax('Turn in / out', -5, 5), ax('Out / in', -5, 5)),
  // The hind legs: the hip and the hock fold forwards, the stifle and the fetlock back.
  thigh: frame('XZY', ax('Reach forward / back', -80, 75, -1), ax('Turn in / out', -20, 20), ax('Out / in', -15, 35)),
  shin: frame('XZY', ax('Bend / straighten', -35, 100), ax('Turn in / out', -10, 10), ax('Out / in', -10, 15)),
  hindCannon: frame('XZY', ax('Bend / straighten', -25, 115, -1), ax('Turn in / out', -10, 10), ax('Out / in', -8, 10)),
  hindPastern: frame('XZY', ax('Bend / straighten', -45, 125), ax('Turn in / out', -8, 8), ax('Out / in', -8, 8)),
  hindHoof: frame('XZY', ax('Bend / straighten', -25, 70), ax('Turn in / out', -5, 5), ax('Out / in', -5, 5)),
};

/**
 * The lion's joints: a cat's back bends and rounds far more than a horse's;
 * it stands on its toes, so the wrist and the hock are its lowest joints,
 * and its jaw opens wide (the roar).
 */
const LION_FRAMES: Record<string, JointFrameDef> = {
  // A cat lies with its chest upright and its hips rolled right over onto one side: the pelvis leans far, the back twists.
  pelvis: frame('YXZ', ax('Rear up / dip', -25, 70, -1), ax('Turn left / right', -45, 45), ax('Lean left / right', -60, 60, -1)),
  spine1: frame('YXZ', ax('Round / hollow', -25, 30), ax('Bend left / right', -25, 25), ax('Twist left / right', -25, 25, -1)),
  spine2: frame('YXZ', ax('Round / hollow', -25, 30), ax('Bend left / right', -25, 25), ax('Twist left / right', -25, 25, -1)),
  spine3: frame('YXZ', ax('Round / hollow', -25, 30), ax('Bend left / right', -25, 25), ax('Twist left / right', -25, 25, -1)),
  neck1: frame('YXZ', ax('Lower / raise', -45, 60), ax('Turn left / right', -50, 50), ax('Tilt left / right', -30, 30, -1)),
  neck2: frame('YXZ', ax('Lower / raise', -45, 60), ax('Turn left / right', -50, 50), ax('Tilt left / right', -30, 30, -1)),
  head: frame('YXZ', ax('Tuck in / stretch out', -60, 70), ax('Turn left / right', -45, 45), ax('Tilt left / right', -35, 35, -1)),
  // About +X the chin goes down: the mouth opens.
  jaw: frame('XYZ', ax('Open / close', -2, 45), ax('Side to side', -8, 8), ax('Twist', -5, 5)),
  ear: frame('XZY', ax('Prick forward / pin back', -70, 30), ax('Turn out / in', -30, 70), ax('Droop out / up', -15, 50, -1)),
  // The tail hangs back and down: about +X it lifts.
  tail1: frame('XYZ', ax('Raise / lower', -30, 120), ax('Swish left / right', -70, 70, -1), ax('Twist', -20, 20)),
  tail2: frame('XYZ', ax('Raise / lower', -50, 90), ax('Swish left / right', -60, 60, -1), ax('Twist', -20, 20)),
  tail3: frame('XYZ', ax('Raise / lower', -60, 90), ax('Swish left / right', -60, 60, -1), ax('Twist', -20, 20)),
  tail4: frame('XYZ', ax('Raise / lower', -60, 90), ax('Swish left / right', -60, 60, -1), ax('Twist', -20, 20)),
  scapula: frame('XZY', ax('Swing forward / back', -25, 30, -1), ax('Turn in / out', -10, 10), ax('Out / in', -10, 15)),
  upperArm: frame('XZY', ax('Reach forward / back', -60, 110, -1), ax('Turn in / out', -25, 25), ax('Out / in', -20, 45)),
  forearm: frame('XZY', ax('Bend / straighten', -20, 140, -1), ax('Turn in / out', -20, 20), ax('Out / in', -15, 20)),
  paw: frame('XZY', ax('Bend / straighten', -40, 120), ax('Turn in / out', -20, 20), ax('Out / in', -15, 15)),
  toes: frame('XZY', ax('Bend / straighten', -60, 80), ax('Turn in / out', -10, 10), ax('Out / in', -10, 10)),
  thigh: frame('XZY', ax('Reach forward / back', -90, 70, -1), ax('Turn in / out', -25, 25), ax('Out / in', -20, 45)),
  shin: frame('XZY', ax('Bend / straighten', -30, 120), ax('Turn in / out', -15, 15), ax('Out / in', -10, 15)),
  hindFoot: frame('XZY', ax('Bend / straighten', -30, 120, -1), ax('Turn in / out', -15, 15), ax('Out / in', -10, 15)),
  hindToes: frame('XZY', ax('Bend / straighten', -60, 80), ax('Turn in / out', -10, 10), ax('Out / in', -10, 10)),
};

/**
 * The bull's joints: its legs are the horse's (the same names, a little
 * less reach), its neck shorter, its ears hang out to the sides (about +Z
 * they lift), and its long tail has four joints.
 */
const BULL_FRAMES: Record<string, JointFrameDef> = {
  ...HORSE_FRAMES,
  // Lying, a bull's hips roll onto one side while its chest stays upright.
  pelvis: frame('YXZ', ax('Rear up / dip', -25, 45, -1), ax('Turn left / right', -45, 45), ax('Lean left / right', -40, 40, -1)),
  spine1: frame('YXZ', ax('Round / hollow', -12, 18), ax('Bend left / right', -15, 15), ax('Twist left / right', -18, 18, -1)),
  spine2: frame('YXZ', ax('Round / hollow', -12, 18), ax('Bend left / right', -15, 15), ax('Twist left / right', -18, 18, -1)),
  neck1: frame('YXZ', ax('Lower / raise', -35, 75), ax('Turn left / right', -40, 40), ax('Tilt left / right', -25, 25, -1)),
  neck2: frame('YXZ', ax('Lower / raise', -35, 65), ax('Turn left / right', -40, 40), ax('Tilt left / right', -25, 25, -1)),
  ear: frame('ZYX', ax('Twist', -20, 20), ax('Forward / back', -40, 40, -1), ax('Raise / droop', -25, 45), ['z', 'y', 'x']),
  tail4: frame('XYZ', ax('Raise / lower', -40, 60), ax('Swish left / right', -45, 45, -1), ax('Twist', -20, 20)),
  upperArm: frame('XZY', ax('Reach forward / back', -40, 90, -1), ax('Turn in / out', -20, 20), ax('Out / in', -15, 30)),
  thigh: frame('XZY', ax('Reach forward / back', -70, 65, -1), ax('Turn in / out', -20, 20), ax('Out / in', -15, 30)),
};

/**
 * The elephant's joints: its legs are columns, bending little; its back
 * barely bends; its trunk curls and lifts at six joints (about +X its end
 * turns back under the chin, so lifting it is negative); its ears spread out
 * from the head.
 */
const ELEPHANT_FRAMES: Record<string, JointFrameDef> = {
  pelvis: frame('YXZ', ax('Rear up / dip', -15, 45, -1), ax('Turn left / right', -40, 40), ax('Lean left / right', -15, 15, -1)),
  spine1: frame('YXZ', ax('Round / hollow', -8, 12), ax('Bend left / right', -10, 10), ax('Twist left / right', -8, 8, -1)),
  spine2: frame('YXZ', ax('Round / hollow', -8, 12), ax('Bend left / right', -10, 10), ax('Twist left / right', -8, 8, -1)),
  spine3: frame('YXZ', ax('Round / hollow', -10, 15), ax('Bend left / right', -10, 10), ax('Twist left / right', -8, 8, -1)),
  neck: frame('YXZ', ax('Lower / raise', -30, 35), ax('Turn left / right', -35, 35), ax('Tilt left / right', -20, 20, -1)),
  head: frame('YXZ', ax('Tuck in / stretch out', -40, 40), ax('Turn left / right', -30, 30), ax('Tilt left / right', -20, 20, -1)),
  trunk1: frame('XZY', ax('Curl under / lift', -60, 50), ax('Twist', -20, 20), ax('Swing left / right', -35, 35)),
  trunk2: frame('XZY', ax('Curl under / lift', -80, 70), ax('Twist', -20, 20), ax('Swing left / right', -40, 40)),
  trunk3: frame('XZY', ax('Curl under / lift', -90, 90), ax('Twist', -20, 20), ax('Swing left / right', -45, 45)),
  trunk4: frame('XZY', ax('Curl under / lift', -90, 100), ax('Twist', -20, 20), ax('Swing left / right', -50, 50)),
  trunk5: frame('XZY', ax('Curl under / lift', -90, 110), ax('Twist', -20, 20), ax('Swing left / right', -50, 50)),
  trunk6: frame('XZY', ax('Curl under / lift', -90, 120), ax('Twist', -20, 20), ax('Swing left / right', -50, 50)),
  // An ear hangs against the head: about -Y its back edge swings out.
  ear: frame('YXZ', ax('Lift / drop', -15, 15), ax('Spread out / fold back', -10, 75, -1), ax('Tilt', -15, 15)),
  tail1: frame('XYZ', ax('Raise / lower', -20, 80), ax('Swish left / right', -50, 50, -1), ax('Twist', -15, 15)),
  tail2: frame('XYZ', ax('Raise / lower', -30, 60), ax('Swish left / right', -45, 45, -1), ax('Twist', -15, 15)),
  tail3: frame('XYZ', ax('Raise / lower', -30, 60), ax('Swish left / right', -45, 45, -1), ax('Twist', -15, 15)),
  tail4: frame('XYZ', ax('Raise / lower', -30, 60), ax('Swish left / right', -45, 45, -1), ax('Twist', -15, 15)),
  scapula: frame('XZY', ax('Swing forward / back', -15, 20, -1), ax('Turn in / out', -8, 8), ax('Out / in', -8, 10)),
  upperArm: frame('XZY', ax('Reach forward / back', -35, 80, -1), ax('Turn in / out', -15, 15), ax('Out / in', -10, 25)),
  forearm: frame('XZY', ax('Bend / straighten', -10, 100, -1), ax('Turn in / out', -10, 10), ax('Out / in', -10, 15)),
  foot: frame('XZY', ax('Bend / straighten', -20, 90), ax('Turn in / out', -10, 10), ax('Out / in', -10, 10)),
  toes: frame('XZY', ax('Bend / straighten', -30, 40), ax('Turn in / out', -5, 5), ax('Out / in', -5, 5)),
  thigh: frame('XZY', ax('Reach forward / back', -50, 80, -1), ax('Turn in / out', -15, 15), ax('Out / in', -10, 25)),
  shin: frame('XZY', ax('Bend / straighten', -10, 110), ax('Turn in / out', -10, 10), ax('Out / in', -10, 15)),
  hindFoot: frame('XZY', ax('Bend / straighten', -20, 90, -1), ax('Turn in / out', -10, 10), ax('Out / in', -10, 10)),
  hindToes: frame('XZY', ax('Bend / straighten', -30, 40), ax('Turn in / out', -5, 5), ax('Out / in', -5, 5)),
};

const leg = (species: string, word: string, side: 'L' | 'R', bones: string[]) => ({ label: `${side === 'L' ? 'Left' : 'Right'} ${word}`, joints: bones.map((b) => `${species}.${b}.${side}`) });
const legs = (species: string, fore: string[], hind: string[]) => [leg(species, 'foreleg', 'L', fore), leg(species, 'foreleg', 'R', fore), leg(species, 'hind leg', 'L', hind), leg(species, 'hind leg', 'R', hind)];
const FORE = ['scapula', 'upperArm', 'forearm', 'cannon', 'pastern', 'hoof'];
const HIND = ['thigh', 'shin', 'hindCannon', 'hindPastern', 'hindHoof'];
const PAW_FORE = ['scapula', 'upperArm', 'forearm', 'paw', 'toes'];
const PAW_HIND = ['thigh', 'shin', 'hindFoot', 'hindToes'];
const COLUMN_FORE = ['scapula', 'upperArm', 'forearm', 'foot', 'toes'];
const ids = (species: string, bones: string[]) => bones.map((b) => `${species}.${b}`);

export const CREATURE_BODIES: readonly CreatureBody[] = [
  {
    id: 'horse',
    name: 'Horse',
    heightM: 2.03,
    halfWidthM: 0.4,
    bones: HORSE_BONES,
    regions: [
      { label: 'Head & neck', joints: ids('horse', ['head', 'neck3', 'neck2', 'neck1', 'ear.L', 'ear.R']) },
      { label: 'Back & tail', joints: ids('horse', ['spine3', 'spine2', 'spine1', 'pelvis', 'tail1', 'tail2', 'tail3']) },
      ...legs('horse', FORE, HIND),
    ],
  },
  {
    id: 'lion',
    name: 'Lion',
    heightM: 1.45,
    halfWidthM: 0.38,
    bones: LION_BONES,
    regions: [
      { label: 'Head & neck', joints: ids('lion', ['head', 'jaw', 'neck2', 'neck1', 'ear.L', 'ear.R']) },
      { label: 'Back & tail', joints: ids('lion', ['spine3', 'spine2', 'spine1', 'pelvis', 'tail1', 'tail2', 'tail3', 'tail4']) },
      ...legs('lion', PAW_FORE, PAW_HIND),
    ],
  },
  {
    id: 'bull',
    name: 'Bull',
    heightM: 1.75,
    halfWidthM: 0.5,
    bones: BULL_BONES,
    regions: [
      { label: 'Head & neck', joints: ids('bull', ['head', 'neck2', 'neck1', 'ear.L', 'ear.R']) },
      { label: 'Back & tail', joints: ids('bull', ['spine3', 'spine2', 'spine1', 'pelvis', 'tail1', 'tail2', 'tail3', 'tail4']) },
      ...legs('bull', FORE, HIND),
    ],
  },
  {
    id: 'elephant',
    name: 'Elephant',
    heightM: 3.0,
    halfWidthM: 0.95,
    bones: ELEPHANT_BONES,
    regions: [
      { label: 'Head & neck', joints: ids('elephant', ['head', 'neck', 'ear.L', 'ear.R']) },
      { label: 'Trunk', joints: ids('elephant', ['trunk1', 'trunk2', 'trunk3', 'trunk4', 'trunk5', 'trunk6']) },
      { label: 'Back & tail', joints: ids('elephant', ['spine3', 'spine2', 'spine1', 'pelvis', 'tail1', 'tail2', 'tail3', 'tail4']) },
      ...legs('elephant', COLUMN_FORE, PAW_HIND),
    ],
  },
  {
    // The water buffalo (Phase 14.5) stands on the bull's skeleton and moves as it does.
    id: 'buffalo',
    name: 'Buffalo',
    heightM: 1.95,
    halfWidthM: 0.55,
    bones: BULL_BONES.map((b) => (b.id === 'root' ? { ...b, label: 'Whole buffalo' } : b.id === 'spine3' ? { ...b, label: 'Withers' } : b)),
    regions: [
      { label: 'Head & neck', joints: ids('buffalo', ['head', 'neck2', 'neck1', 'ear.L', 'ear.R']) },
      { label: 'Back & tail', joints: ids('buffalo', ['spine3', 'spine2', 'spine1', 'pelvis', 'tail1', 'tail2', 'tail3', 'tail4']) },
      ...legs('buffalo', FORE, HIND),
    ],
  },
  // The serpents (Phase 16): framed raised, as a cobra rears; spaced by a fraction of their length.
  ...SERPENTS.map(
    (def): CreatureBody => ({
      id: def.id,
      name: def.name,
      heightM: Math.max(0.3, def.length * def.rise),
      halfWidthM: Math.max(0.2, def.length * 0.22),
      bones: serpentBones(def),
      regions: serpentRegions(def),
    }),
  ),
];

const FRAMES_BY_SPECIES: Record<string, Record<string, JointFrameDef>> = {
  horse: HORSE_FRAMES,
  lion: LION_FRAMES,
  bull: BULL_FRAMES,
  elephant: ELEPHANT_FRAMES,
  buffalo: BULL_FRAMES,
  ...Object.fromEntries(SERPENTS.map((def) => [def.id, serpentFrames(def)])),
};

export function getCreatureBody(id: string): CreatureBody | undefined {
  return CREATURE_BODIES.find((b) => b.id === id);
}

export const isCreatureBody = (id: string) => CREATURE_BODIES.some((b) => b.id === id);

/** Every creature joint: each bone but the root, under its species' name. */
export const CREATURE_JOINT_MAP: ReadonlyMap<string, CreatureJointDef> = new Map(
  CREATURE_BODIES.flatMap((body) =>
    body.bones
      .filter((b) => b.parent !== null)
      .map((b): [string, CreatureJointDef] => {
        const id = `${body.id}.${b.id}`;
        const side = b.id.endsWith('.L') ? 'L' : b.id.endsWith('.R') ? 'R' : 'C';
        const parent = b.parent && b.parent !== 'root' ? `${body.id}.${b.parent}` : null;
        return [id, { id, boneId: b.id, species: body.id, label: b.label, parent, side }];
      }),
  ),
);

export function isCreatureJointId(id: string): boolean {
  return CREATURE_JOINT_MAP.has(id);
}

/** The frame of a creature joint by its base name (`horse.cannon`), if there is one. */
export function creatureFrame(base: string): JointFrameDef | undefined {
  const dot = base.indexOf('.');
  if (dot < 0) return undefined;
  return FRAMES_BY_SPECIES[base.slice(0, dot)]?.[base.slice(dot + 1)];
}

/** The body a joint belongs to: a creature's id, or null for the human rig's. */
export function jointSpecies(id: string): string | null {
  return CREATURE_JOINT_MAP.get(id)?.species ?? null;
}

/** A creature's rig in pose files (`akriti.horse.v1`): a pose is for one species. */
export const creatureRigId = (species: string) => `akriti.${species}.v1`;
export const CREATURE_RIG_IDS: readonly string[] = CREATURE_BODIES.map((b) => creatureRigId(b.id));
/** The species a pose file's rig names, if it is a creature's. */
export const speciesOfRig = (rig: string): string | null => CREATURE_BODIES.find((b) => creatureRigId(b.id) === rig)?.id ?? null;

/** The creature joint and every joint below it, parents first. */
export function creatureJointAndDescendants(id: string): string[] {
  const out = [id];
  for (let i = 0; i < out.length; i++) for (const j of CREATURE_JOINT_MAP.values()) if (j.parent === out[i]) out.push(j.id);
  return out;
}
