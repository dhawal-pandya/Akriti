import type { EulerOrder } from 'three';
import type { AxisDef, JointFrameDef } from '../rigging/jointFrames';
import type { CreatureBoneDef } from './creatureRig';
import { HORSE_BONES } from './horseRig';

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

const leg = (word: string, side: 'L' | 'R', bones: string[]) => ({ label: `${side === 'L' ? 'Left' : 'Right'} ${word}`, joints: bones.map((b) => `horse.${b}.${side}`) });
const FORE = ['scapula', 'upperArm', 'forearm', 'cannon', 'pastern', 'hoof'];
const HIND = ['thigh', 'shin', 'hindCannon', 'hindPastern', 'hindHoof'];

export const CREATURE_BODIES: readonly CreatureBody[] = [
  {
    id: 'horse',
    name: 'Horse',
    heightM: 2.03,
    bones: HORSE_BONES,
    regions: [
      { label: 'Head & neck', joints: ['horse.head', 'horse.neck3', 'horse.neck2', 'horse.neck1', 'horse.ear.L', 'horse.ear.R'] },
      { label: 'Back & tail', joints: ['horse.spine3', 'horse.spine2', 'horse.spine1', 'horse.pelvis', 'horse.tail1', 'horse.tail2', 'horse.tail3'] },
      leg('foreleg', 'L', FORE),
      leg('foreleg', 'R', FORE),
      leg('hind leg', 'L', HIND),
      leg('hind leg', 'R', HIND),
    ],
  },
];

const FRAMES_BY_SPECIES: Record<string, Record<string, JointFrameDef>> = { horse: HORSE_FRAMES };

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
