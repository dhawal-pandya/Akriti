import type { CanonicalJointId } from '../../engine/rigging/canonicalRig';
import type { AttachmentTransform } from '../../types/figure';
import type { Vec3 } from '../../types/pose';
import { baseBodyId, measuredFits } from './measuredFits';
import { BOULDER, PEAK, SLAB } from './rocks';
import { PADUKA, PINAKA, PROP_SURFACES, type PropSurface } from './props';
import { DEFAULT_BODY_MODEL_ID } from '../models/bodyModels';
import { ARROW_REST, HOLD_POINT_DATA, SURFACE_HOLDS, closesRound, isSurfaceHold, type HandHold, type SurfaceHold } from '../presets/handShapes';

/**
 * The attachable asset catalogue (Claude.md §7.2). Data only: adding an asset
 * means adding an entry here plus its geometry source — the posing engine and
 * attachment system never change for a new asset.
 *
 * Phase 3 assets are procedural (built from three.js primitives at runtime, see
 * engine/attachments/proceduralAssets.ts): original to Akriti, no external
 * files, no licence obligations. Glb-file assets slot in through `source`.
 */

export type AssetCategory = 'hair' | 'facial-hair' | 'markings' | 'headwear' | 'jewellery' | 'ornament' | 'weapon' | 'handheld' | 'scenery' | 'prop' | 'trappings';

/**
 * Where on a body an asset is designed to sit. Each maps to a base joint name
 * (one mount per joint): rings round a limb hang from the bone they close
 * round — the upper arm, the forearm at the wrist, the shin at the ankle.
 */
export type MountPoint = 'head' | 'chest' | 'hand' | 'upperArm' | 'wrist' | 'ankle' | 'waist' | 'neck' | 'hips';

export const MOUNT_JOINT: Record<MountPoint, string> = {
  head: 'head',
  chest: 'spine3',
  hand: 'hand',
  upperArm: 'upperArm',
  wrist: 'forearm',
  ankle: 'shin',
  waist: 'spine1',
  neck: 'neck',
  /** The base of the spine, for a tail. */
  hips: 'pelvis',
};

/**
 * How a hand takes an item attached to it: fingers closed round it (`grip`),
 * closed round a bow with the thumb low, leaving the index finger free for
 * the arrow (`bow`), a relaxed open palm it rests on (`open`), the index finger raised for it to
 * sit on (`point`: a spinning chakra), or fingers left as they are.
 * Applied only when the hand's fingers are not already posed.
 */
export type HoldStyle = HandHold;

export interface AssetDef {
  id: string;
  name: string;
  category: AssetCategory;
  /** Geometry source: `procedural:<builder>` (later also a bundled `models/…glb` path). */
  source: string;
  /** Compatible mount points, first = default. None for scenery, which stands in the scene on its own. */
  mounts: MountPoint[];
  /** Default placement per mount, authored for the LEFT side (right side is mirrored). */
  defaults: Partial<Record<MountPoint, AttachmentTransform>>;
  licence: string;
  description: string;
  /** How a hand holds it (hand mount only). Default `grip`. */
  hold?: HoldStyle;
  /**
   * Which of the body's `HAND_POINTS` the hand default is measured from.
   * Default: `grip` for gripped items, `palm` otherwise.
   */
  handPoint?: HandPoint;
  /** Extra words for search: Sanskrit names, deities, materials. */
  tags?: string[];
  /**
   * Named points in the item's own frame (metres), for contacts between
   * figures (Phase 6.5): a blade's tip, a shield's face. `radius`: how far the
   * surface lies round the point (a mace's head). `normal`: a flat face's outward normal there (a
   * rock's face, where a second hand rests).
   */
  points?: Record<string, { at: Vec3; radius?: number; normal?: Vec3 }>;
  /** Built for the left side and drawn mirrored on the right (a crest on the outside of each arm). */
  sided?: boolean;
  /** One item per head (or limb) in this slot: a new one takes the place of the old (a forehead mark). */
  slot?: string;
  /**
   * A creature's trappings (Phase 14): the species that wear it, and the bone it is chosen at (`head`,
   * `spine2`). Fitted to the creature's skin and carried by its bones, so it has no placement of its own.
   */
  creature?: { species: readonly string[]; bone: string; colours?: readonly string[] };
  /** Worn as a pair: added to the body's left and right together. */
  pair?: boolean;
  /** Its gold can be worn as silver. */
  metal?: boolean;
  /**
   * A prop's top that a figure stands, sits or lies on (Phase 15.7): chosen with a figure in hand,
   * the prop goes under it and lifts it there; *Stand on it* moves a figure onto one already placed.
   */
  surface?: PropSurface;
}

const t = (position: [number, number, number], rotation: [number, number, number] = [0, 0, 0], scale = 1): AttachmentTransform => ({
  position,
  rotation,
  scale,
});

const ORIGINAL = 'Akriti original (procedural geometry), same licence as the app';

/**
 * Reference points of each body's left hand, in the hand's frame (metres;
 * mirrored for the right hand). `grip`: the axis of a 14 mm-radius shaft held
 * in that body's Grip shape (solved together with it). `palm`: the centre of
 * the palm's skin. Hand defaults are offsets from `grip` for gripped items and
 * from `palm` for items resting on an open hand; `tip` is the index fingertip
 * (rest pose), for things balanced on a finger. One catalogue entry then fits
 * every body.
 */
export type HandPoint = 'grip' | 'palm' | 'tip' | SurfaceHold;
export const HAND_POINTS: Record<string, Record<'grip' | 'palm' | 'tip', Vec3>> = {
  'ubc-male': { grip: [0.104, -0.0375, 0.007], palm: [0.0623, -0.0331, 0.0082], tip: [0.2025, -0.0114, 0.0482] },
  'ubc-female': { grip: [0.0709, -0.0289, 0], palm: [0.047, -0.0251, 0.0051], tip: [0.1752, -0.0063, 0.0364] },
};

/**
 * A body's hand points: measured in the browser, else stored for it or its base body. The surface
 * holds' points (Phase 15.3, where a trunk, a stone or a rock's face lies in the hand) are solved
 * with their hand shapes on the bundled bodies; a reshaped body's lie as far from its own palm as
 * on its base body.
 */
export function handPoints(bodyKey: string): Record<HandPoint, Vec3> {
  const base = HAND_POINTS[bodyKey] ? bodyKey : HAND_POINTS[baseBodyId(bodyKey)] ? baseBodyId(bodyKey) : DEFAULT_BODY_MODEL_ID;
  const points = measuredFits(bodyKey)?.hand ?? HAND_POINTS[base]!;
  const basePalm = HAND_POINTS[base]!.palm;
  const out = { ...points } as Record<HandPoint, Vec3>;
  for (const hold of SURFACE_HOLDS) {
    const at = HOLD_POINT_DATA[hold]?.[base] ?? HOLD_POINT_DATA[hold]?.[DEFAULT_BODY_MODEL_ID] ?? basePalm;
    out[hold] = [0, 1, 2].map((i) => points.palm[i]! + at[i]! - basePalm[i]!) as Vec3;
  }
  return out;
}

/** A shaft through the fist (+Y of the item along +Z in the T-pose, thumb side). */
const GRIP = t([0, 0, 0], [90, 0, 0]);
/** As GRIP, turned a quarter about the shaft: the item's +Z points past the knuckles. */
const GRIP_TURNED = t([0, 0, 0], [90, 90, 0]);
/** On the open palm, the item's +Y out of the palm. */
const ON_PALM = t([0.005, -0.004, 0], [180, 0, 0]);

export const ASSETS: AssetDef[] = [
  {
    id: 'hair-short',
    name: 'Short hair',
    category: 'hair',
    source: 'procedural:hair-short',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Close-cropped cap of hair.',
  },
  {
    id: 'hair-long',
    name: 'Long hair',
    category: 'hair',
    source: 'procedural:hair-long',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Hair falling over the back to the shoulder blades.',
  },
  {
    id: 'hair-jata',
    name: 'Jata (matted locks)',
    category: 'hair',
    source: 'procedural:hair-jata',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Matted locks coiled into a high topknot (jatamukuta), with locks falling behind — as associated with Shiva and ascetics.',
    tags: ['jatamukuta', 'shiva', 'ascetic', 'topknot'],
  },
  {
    id: 'crown-mukut',
    metal: true,
    name: 'Mukut (crown)',
    category: 'headwear',
    source: 'procedural:crown-mukut',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Tall tapering crown (kirita-style mukut) with a finial — as worn by Vishnu and many royal figures.',
    tags: ['kirita', 'kiritamukuta', 'crown', 'vishnu', 'king'],
  },
  {
    id: 'headband',
    metal: true,
    name: 'Headband',
    category: 'headwear',
    source: 'procedural:headband',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Simple decorative band around the head.',
  },
  {
    id: 'crescent-moon',
    name: 'Crescent moon',
    category: 'headwear',
    source: 'procedural:crescent-moon',
    mounts: ['head'],
    defaults: { head: t([0.055, 0.2, 0.01], [0, 0, -25]) },
    licence: ORIGINAL,
    description: 'Crescent moon (chandra) worn in the hair — an emblem of Shiva (Chandrashekhara).',
    tags: ['chandra', 'moon', 'shiva', 'chandrashekhara'],
  },
  {
    id: 'trishul',
    name: 'Trishul',
    category: 'weapon',
    source: 'procedural:trishul',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'Trident with three prongs — the weapon of Shiva, also held by Durga.',
    tags: ['trishula', 'trident', 'shiva', 'durga'],
    points: { tip: { at: [0, 1.22, 0] }, head: { at: [0, 1.06, 0], radius: 0.08 }, strike: { at: [0, 1.2, 0] } },
  },
  {
    id: 'damaru',
    name: 'Damaru',
    category: 'handheld',
    source: 'procedural:damaru',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'Small hourglass-shaped drum, held at its waist — associated with Shiva.',
    tags: ['drum', 'shiva', 'nataraja'],
  },
  {
    id: 'lotus',
    name: 'Lotus',
    category: 'handheld',
    source: 'procedural:lotus',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'Lotus flower (padma) on its stem — held by Vishnu, Lakshmi, Brahma and others.',
    tags: ['padma', 'flower', 'vishnu', 'lakshmi', 'brahma'],
  },
  {
    id: 'chakra',
    name: 'Chakra',
    category: 'weapon',
    source: 'procedural:chakra',
    mounts: ['hand'],
    // Spinning on the raised forefinger: the finger is its axle, the
    // fingertip seated in the hub, the wheel square to the finger.
    defaults: { hand: t([0.01, 0, 0], [0, 90, 0]) },
    handPoint: 'tip',
    licence: ORIGINAL,
    description: 'Spoked discus (Sudarshana chakra) — the weapon of Vishnu, shown spinning on a raised index finger.',
    hold: 'point',
    tags: ['sudarshana', 'discus', 'vishnu', 'krishna'],
  },
  {
    id: 'kapala',
    name: 'Kapala (skull bowl)',
    category: 'handheld',
    source: 'procedural:kapala',
    mounts: ['hand'],
    defaults: { hand: ON_PALM },
    licence: ORIGINAL,
    description: 'Bowl made from a skull cap, carried on the palm — associated with Kali, Bhairava and tantric figures.',
    hold: 'open',
    tags: ['skull', 'bowl', 'kali', 'bhairava', 'shiva'],
  },

  // ---- Phase 5 -------------------------------------------------------------
  {
    id: 'hair-bun',
    name: 'Hair in a bun',
    category: 'hair',
    source: 'procedural:hair-bun',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Hair drawn back and tied in a bun at the crown, with a gold band.',
    tags: ['tied', 'knot', 'kondai'],
  },
  {
    id: 'hair-braid',
    name: 'Braided hair',
    category: 'hair',
    source: 'procedural:hair-braid',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'A single long braid down the back, tied with a gold ring.',
    tags: ['plait', 'jada', 'long'],
  },
  {
    id: 'hair-curly',
    name: 'Curly hair',
    category: 'hair',
    source: 'procedural:hair-curly',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Full curly hair to the shoulders.',
    tags: ['curls', 'ringlets', 'afro'],
  },
  {
    id: 'hair-ponytail',
    name: 'Ponytail',
    category: 'hair',
    source: 'procedural:hair-ponytail',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Hair drawn back and tied high, falling down the back.',
    tags: ['tied', 'pony'],
  },
  {
    id: 'hair-braids',
    name: 'Two braids',
    category: 'hair',
    source: 'procedural:hair-braids',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'A braid over each shoulder.',
    tags: ['plaits', 'pigtails', 'jada'],
  },
  {
    id: 'hair-crew',
    name: 'Crew cut',
    category: 'hair',
    source: 'procedural:hair-crew',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Clipped very short all over.',
    tags: ['buzz', 'clipped', 'military', 'men'],
  },
  {
    id: 'hair-side-part',
    name: 'Side parting',
    category: 'hair',
    source: 'procedural:hair-side-part',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Short, neat hair combed from a parting on one side.',
    tags: ['parted', 'classic', 'men'],
  },
  {
    id: 'hair-swept',
    name: 'Swept back',
    category: 'hair',
    source: 'procedural:hair-swept',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Short-to-medium hair combed straight back off the forehead.',
    tags: ['slicked', 'combed', 'men'],
  },
  {
    id: 'hair-tousled',
    name: 'Tousled',
    category: 'hair',
    source: 'procedural:hair-tousled',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Medium, wavy and loosely messy, over the ears.',
    tags: ['messy', 'wavy', 'medium', 'men'],
  },
  {
    id: 'hair-shoulder',
    name: 'Shoulder length',
    category: 'hair',
    source: 'procedural:hair-shoulder',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Loose hair falling to the shoulders.',
    tags: ['medium', 'loose', 'men'],
  },
  {
    id: 'hair-topknot',
    name: 'Topknot',
    category: 'hair',
    source: 'procedural:hair-topknot',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Hair drawn up and tied in a knot at the back of the crown.',
    tags: ['bun', 'man bun', 'tied', 'warrior', 'men'],
  },
  {
    id: 'hair-shikha',
    name: 'Shikha',
    category: 'hair',
    source: 'procedural:hair-shikha',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'A shaven head with a single lock (shikha, choti) kept at the crown, tied in a small knot, as worn by priests and students.',
    tags: ['choti', 'tuft', 'shaved', 'priest', 'brahmin', 'monk', 'men'],
  },
  {
    id: 'hair-dreads',
    name: 'Dreadlocks',
    category: 'hair',
    source: 'procedural:hair-dreads',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Thick rope-like locks hanging loose to below the shoulders.',
    tags: ['locs', 'dreads', 'sadhu', 'men'],
  },
  {
    id: 'hair-wild',
    name: 'Wild loose hair',
    category: 'hair',
    source: 'procedural:hair-wild',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Long, loose, untamed hair, as Kali and Chamunda are shown.',
    tags: ['kali', 'chamunda', 'loose', 'open', 'untamed'],
  },
  {
    id: 'buffalo-horns',
    name: 'Buffalo horns',
    category: 'headwear',
    source: 'procedural:buffalo-horns',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'A water buffalo’s great curved horns — for Mahishasura, the buffalo demon, shown with a buffalo’s head at Mamallapuram.',
    tags: ['mahisha', 'mahishasura', 'buffalo', 'demon', 'asura', 'horns'],
  },
  {
    id: 'karanda-mukuta',
    metal: true,
    name: 'Karanda mukuta',
    category: 'headwear',
    source: 'procedural:karanda-mukuta',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Crown of stacked tiers narrowing upwards, like a pile of small pots — worn by goddesses and consorts.',
    tags: ['crown', 'goddess', 'lakshmi', 'parvati', 'durga'],
  },
  {
    id: 'bengal-mukut',
    metal: true,
    name: 'Bengal mukut',
    category: 'headwear',
    source: 'procedural:bengal-mukut',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'The crown of Bengal’s Durga images: a jewelled band and drum, a great fan of paisley scrolls behind the head and a scroll each side of the face. Gold, as at Ekdalia Evergreen; set to silver, the white crown of College Square.',
    tags: ['crown', 'goddess', 'durga', 'bengal', 'pandal', 'kalka'],
  },
  {
    id: 'peacock-feather',
    name: 'Peacock feather',
    category: 'headwear',
    source: 'procedural:peacock-feather',
    mounts: ['head'],
    defaults: { head: t([0.035, 0.17, -0.03], [0, 0, -12]) },
    licence: ORIGINAL,
    description: 'A peacock feather tucked into the hair — the emblem of Krishna.',
    tags: ['mor pankh', 'krishna', 'feather'],
  },
  {
    id: 'necklace',
    metal: true,
    name: 'Necklace (hara)',
    category: 'ornament',
    source: 'procedural:necklace',
    mounts: ['chest'],
    defaults: { chest: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'A fine gold chain at the upper chest with a jewelled pendant. Fitted to the body it is worn on.',
    tags: ['hara', 'chain', 'gold', 'jewellery'],
  },
  {
    id: 'rudraksha-mala',
    name: 'Rudraksha mala',
    category: 'ornament',
    source: 'procedural:rudraksha',
    mounts: ['chest'],
    defaults: { chest: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'A string of rudraksha beads to the lower chest, with a larger guru bead and tassel — worn by Shiva and his devotees.',
    tags: ['beads', 'rosary', 'shiva', 'akshamala'],
  },
  {
    id: 'flower-garland',
    name: 'Flower garland',
    category: 'ornament',
    source: 'procedural:flowers',
    mounts: ['chest'],
    defaults: { chest: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'A garland of marigolds and red flowers to the belly (pushpa-mala; Vishnu’s vanamala is longer).',
    tags: ['marigold', 'mala', 'vanamala', 'pushpa', 'vishnu'],
  },
  {
    id: 'mund-mala',
    name: 'Mund mala',
    category: 'ornament',
    source: 'procedural:mundmala',
    mounts: ['chest'],
    defaults: { chest: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'A garland of skulls hanging to the thighs — worn by Kali, Chamunda and Bhairava.',
    tags: ['munda', 'skull', 'garland', 'kali', 'chamunda', 'bhairava'],
  },
  {
    id: 'serpent',
    name: 'Serpent (Vasuki)',
    category: 'ornament',
    source: 'procedural:serpent',
    mounts: ['chest'],
    defaults: { chest: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'A cobra coiled round the neck, its hood raised at the right collarbone — Shiva’s ornament.',
    tags: ['snake', 'naga', 'cobra', 'vasuki', 'shiva'],
  },
  {
    id: 'bow',
    name: 'Bow (dhanush)',
    category: 'weapon',
    source: 'procedural:bow',
    mounts: ['hand'],
    // Turned a quarter about the grip so the string faces back along the forearm, towards the archer.
    defaults: { hand: GRIP_TURNED },
    licence: ORIGINAL,
    description: 'A recurved bow held at its middle — Rama’s Kodanda, Arjuna’s Gandiva. Shiva’s Pinaka is its own, larger.',
    tags: ['dhanus', 'kodanda', 'rama', 'arjuna', 'archery'],
    points: { string: { at: [0, 0, -0.084] }, grip: { at: [0, 0, 0] } },
  },
  {
    id: 'pinaka',
    name: 'Pinaka (Shiva’s bow)',
    category: 'weapon',
    source: 'procedural:pinaka',
    mounts: ['hand'],
    defaults: { hand: GRIP_TURNED },
    licence: ORIGINAL,
    description: 'Shiva’s great bow, kept at Mithila, which only Rama could lift and string: 2.3 m long, deep blue-black, banded in gold, gold finials at its tips, held at its middle.',
    tags: ['pinaka', 'shiva', 'bow', 'dhanus', 'rama', 'janaka', 'mithila', 'sita', 'swayamvara', 'archery'],
    points: { string: { at: [0, 0, PINAKA.string] }, grip: { at: [0, 0, 0] }, tip: { at: [0, PINAKA.half, 0] } },
  },
  {
    id: 'bow-drawn',
    name: 'Bow, drawn',
    category: 'weapon',
    source: 'procedural:bowDrawn',
    mounts: ['hand'],
    defaults: { hand: GRIP_TURNED },
    licence: ORIGINAL,
    description: 'The bow at full draw, an arrow nocked and resting on the index finger: for archers. The other hand meets the string at the nock.',
    tags: ['dhanus', 'archery', 'draw', 'arjuna', 'rama', 'kodanda'],
    hold: 'bow',
    points: { nock: { at: [ARROW_REST[0], ARROW_REST[1], -0.62] }, tip: { at: [ARROW_REST[0], ARROW_REST[1], 0.18] } },
  },
  {
    id: 'arrow',
    name: 'Arrow (bana)',
    category: 'weapon',
    source: 'procedural:arrow',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A single fletched arrow, often paired with the bow in another hand.',
    tags: ['bana', 'shara', 'archery', 'rama', 'kama'],
    points: { tip: { at: [0, 0.61, 0] }, nock: { at: [0, -0.25, 0] }, strike: { at: [0, 0.61, 0] } },
  },
  {
    id: 'sword',
    name: 'Sword (khadga)',
    category: 'weapon',
    source: 'procedural:sword',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A straight sword broadening towards the tip, with a disc pommel — held by Durga and Kali.',
    tags: ['khadga', 'khanda', 'blade', 'durga', 'kali'],
    points: { tip: { at: [0, 0.8, 0] }, blade: { at: [0, 0.48, 0], radius: 0.005 }, strike: { at: [0, 0.55, 0], radius: 0.005 } },
  },
  {
    id: 'shield',
    name: 'Shield (khetaka)',
    category: 'weapon',
    source: 'procedural:shield',
    mounts: ['hand'],
    // Turned a quarter about the handle so the boss faces out past the knuckles.
    defaults: { hand: GRIP_TURNED },
    licence: ORIGINAL,
    description: 'A round domed shield with bosses, held by its handle — usually paired with the sword.',
    tags: ['khetaka', 'phalaka', 'dhal', 'durga'],
    points: { face: { at: [0, 0, 0.133] } },
  },
  {
    id: 'gada',
    name: 'Gada (mace)',
    category: 'weapon',
    source: 'procedural:gada',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A mace with a heavy fluted head — Vishnu’s Kaumodaki, Bhima’s and Duryodhana’s weapon.',
    tags: ['mace', 'kaumodaki', 'vishnu', 'bhima', 'duryodhana'],
    points: { head: { at: [0, 0.6, 0], radius: 0.105 }, strike: { at: [0, 0.6, 0], radius: 0.105 } },
  },
  {
    id: 'parashu',
    name: 'Parashu (axe)',
    category: 'weapon',
    source: 'procedural:parashu',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A battle axe with a crescent blade — Parashurama’s weapon, also held by Shiva and Ganesha.',
    tags: ['axe', 'parashurama', 'ganesha', 'shiva'],
    points: { edge: { at: [0.165, 0.48, 0] }, strike: { at: [0.165, 0.48, 0] } },
  },
  {
    id: 'vajra',
    name: 'Vajra',
    category: 'weapon',
    source: 'procedural:vajra',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'The thunderbolt, held at its middle, its prongs closing to points at both ends — Indra’s weapon.',
    tags: ['thunderbolt', 'indra', 'dorje'],
  },
  {
    id: 'ankusha',
    name: 'Ankusha (goad)',
    category: 'weapon',
    source: 'procedural:ankusha',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'An elephant goad: a spike with a hook — held by Ganesha and Durga.',
    tags: ['goad', 'hook', 'ganesha', 'durga'],
  },
  {
    id: 'pasha',
    name: 'Pasha (noose)',
    category: 'weapon',
    source: 'procedural:pasha',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A noose of rope, its loop above the hand — held by Ganesha, Yama and Varuna.',
    tags: ['noose', 'rope', 'lasso', 'ganesha', 'yama', 'varuna'],
  },
  {
    id: 'spear',
    name: 'Spear (shakti)',
    category: 'weapon',
    source: 'procedural:spear',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A spear with a leaf-shaped blade — Kartikeya’s Vel, also carried by Durga.',
    tags: ['vel', 'shakti', 'lance', 'kartikeya', 'murugan', 'skanda'],
    points: { tip: { at: [0, 1.2, 0] }, strike: { at: [0, 1.2, 0] } },
  },
  {
    id: 'laddu',
    name: 'Laddu (sweet)',
    category: 'handheld',
    source: 'procedural:laddu',
    mounts: ['hand'],
    // Held between the thumb and the index fingertip.
    defaults: { hand: t([0.012, -0.016, -0.004]) },
    handPoint: 'tip',
    hold: 'none',
    licence: ORIGINAL,
    description: 'A round sweet held at the fingertips — offered, or fed to someone at a celebration. Ganesha’s favourite (modaka is its cousin).',
    tags: ['sweet', 'mithai', 'modaka', 'ganesha', 'prasad', 'food'],
    points: { centre: { at: [0, 0, 0], radius: 0.02 } },
  },
  {
    id: 'agni',
    name: 'Agni (flame)',
    category: 'handheld',
    source: 'procedural:agni',
    mounts: ['hand'],
    defaults: { hand: ON_PALM },
    hold: 'open',
    licence: ORIGINAL,
    description: 'A flame burning on the open palm — the fire of dissolution Nataraja carries in his upper left hand.',
    tags: ['fire', 'flame', 'nataraja', 'shiva', 'agni'],
  },
  // ---- scenery: stands in the scene on its own, its origin on the ground ----------------
  {
    id: 'bush',
    name: 'Bush',
    category: 'scenery',
    source: 'procedural:bush',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A leafy bush about 1.15 m high and 1.6 m across, enough to hide an archer down on one knee. Stands in the scene on its own.',
    tags: ['shrub', 'thicket', 'forest', 'leaves', 'hide', 'cover', 'kishkindha', 'tree'],
  },
  {
    id: 'bush-low',
    name: 'Bush, low',
    category: 'scenery',
    source: 'procedural:bush-low',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A low, spreading bush, knee to hip high. Stands in the scene on its own.',
    tags: ['shrub', 'thicket', 'forest', 'leaves', 'undergrowth', 'ground cover'],
  },
  {
    id: 'tree-sal',
    name: 'Sal tree',
    category: 'scenery',
    source: 'procedural:tree-sal',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A sal in its prime, about 24 m high: a straight trunk clear of branches for half its height, its bark dark and deeply furrowed, a rounded crown of broad leaves. Rama pierces seven with one arrow (Kishkindha Kanda 12). Stands in the scene on its own.',
    tags: ['tree', 'sal', 'forest', 'kishkindha', 'seven sal trees', 'shorea'],
  },
  {
    id: 'tree-palmyra',
    name: 'Palmyra palm',
    category: 'scenery',
    source: 'procedural:tree-palmyra',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A palmyra (tāla), about 18 m high: a black column ringed with leaf scars, a head of fan leaves on long stalks, the dead ones hanging, fruit in bunches under them. Stands in the scene on its own.',
    tags: ['tree', 'palm', 'palmyra', 'tala', 'forest', 'kishkindha', 'borassus'],
  },
  {
    id: 'tree-kadamba',
    name: 'Kadamba tree',
    category: 'scenery',
    source: 'procedural:tree-kadamba',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A kadamba about 20 m high: a straight trunk to its top, its limbs out level in tiers, in flower with its golden balls, as in the rains at Kishkindha. Stands in the scene on its own.',
    tags: ['tree', 'kadamba', 'forest', 'kishkindha', 'rains', 'flowers', 'krishna'],
  },
  {
    id: 'tree-banyan',
    name: 'Banyan tree',
    category: 'scenery',
    source: 'procedural:tree-banyan',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A great banyan, 15 m high and nearly 30 m across: a massive trunk, limbs out level, roots hanging from them, some grown down into trunks of their own. Stands in the scene on its own.',
    tags: ['tree', 'banyan', 'vata', 'nyagrodha', 'forest', 'yamuna', 'aerial roots', 'ficus'],
  },
  {
    id: 'tree-ashoka',
    name: 'Ashoka tree',
    category: 'scenery',
    source: 'procedural:tree-ashoka',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'An ashoka about 8 m high: a dense, low crown of drooping dark leaves, orange and scarlet flowers among them. Sita is kept in Ravana’s grove of them. Stands in the scene on its own.',
    tags: ['tree', 'ashoka', 'ashoka vatika', 'sita', 'lanka', 'grove', 'flowers', 'saraca'],
  },
  {
    id: 'chalchitra',
    name: 'Chalchitra (pandal arch)',
    category: 'scenery',
    source: 'procedural:chalchitra',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'The great arch behind a Durga Puja image, 3.4 m high and 3 m across: a ray of gold paisley scrolls on lacquer, bossed and corded, crowned with three lobes each holding a small seated figure in blue enamel. Stands in the scene on its own.',
    tags: ['pandal', 'arch', 'aureole', 'durga', 'puja', 'bengal', 'kolkata', 'prabhavali', 'gold'],
  },
  {
    id: 'pandal-stage',
    name: 'Pandal stage',
    category: 'scenery',
    source: 'procedural:pandal-stage',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'The platform a puja image stands on, 30 cm high, 4.6 m by 2.2 m: dark red velvet bound in gold, gold rosettes along the front with marigold swags between them.',
    tags: ['pandal', 'stage', 'platform', 'durga', 'puja', 'bengal', 'kolkata', 'marigold'],
  },
  {
    id: 'prabha',
    name: 'Prabha (ring of fire)',
    category: 'ornament',
    source: 'procedural:prabha',
    mounts: ['chest'],
    // Behind the figure, upright, its centre near the chest.
    defaults: { chest: t([0, 0.05, -0.3]) },
    licence: ORIGINAL,
    description: 'The ring of flames framing the dancing Shiva (prabha mandala). Best placed in the scene on its own, behind the figure.',
    tags: ['aureole', 'halo', 'tiruvasi', 'nataraja', 'fire', 'ring'],
  },
  {
    id: 'talwar',
    name: 'Talwar (sabre)',
    category: 'weapon',
    source: 'procedural:talwar',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A curved sabre with a disc pommel — the sword of Rajput and Maratha warriors, and of many Kali images.',
    tags: ['tulwar', 'sabre', 'saber', 'curved sword', 'kali', 'rajput'],
    points: { tip: { at: [-0.128, 0.83, 0] }, strike: { at: [-0.043, 0.5, 0], radius: 0.005 } },
  },
  {
    id: 'katar',
    name: 'Katar (push dagger)',
    category: 'weapon',
    source: 'procedural:katar',
    mounts: ['hand'],
    // The cross grip lies along the fist; turned so the blade runs out past the knuckles.
    defaults: { hand: GRIP_TURNED },
    licence: ORIGINAL,
    description: 'A push dagger: the fist closes on its cross grip and the blade runs on past the knuckles, as in a punch.',
    tags: ['jamadhar', 'dagger', 'punch dagger', 'knife'],
    points: { tip: { at: [0, 0, 0.32] }, strike: { at: [0, 0, 0.32] } },
  },
  {
    id: 'staff',
    name: 'Staff (danda)',
    category: 'weapon',
    source: 'procedural:staff',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A long bamboo staff bound with metal rings — the lathi of martial arts, and Yama’s danda.',
    tags: ['lathi', 'danda', 'stick', 'pole', 'silambam', 'yama'],
    points: { tip: { at: [0, 0.85, 0] }, end: { at: [0, -0.75, 0] }, strike: { at: [0, 0.85, 0] } },
  },
  {
    id: 'shankha',
    name: 'Shankha (conch)',
    category: 'handheld',
    source: 'procedural:shankha',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A conch shell, its spire up — Vishnu’s Panchajanya.',
    tags: ['conch', 'shell', 'panchajanya', 'vishnu', 'krishna'],
  },
  {
    id: 'pustaka',
    name: 'Pustaka (manuscript)',
    category: 'handheld',
    source: 'procedural:pustaka',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A palm-leaf manuscript between wooden boards, tied with a cord — held by Saraswati and Brahma.',
    tags: ['book', 'veda', 'saraswati', 'brahma'],
  },
  {
    id: 'kalasha',
    name: 'Kalasha (pot)',
    category: 'handheld',
    source: 'procedural:kalasha',
    mounts: ['hand'],
    defaults: { hand: ON_PALM },
    licence: ORIGINAL,
    description: 'A water pot crowned with mango leaves and a coconut, carried on the palm — held by Lakshmi, Brahma and Ganga.',
    hold: 'open',
    tags: ['pot', 'kumbha', 'water', 'lakshmi', 'brahma', 'ganga'],
  },
  {
    id: 'japa-mala',
    name: 'Japa mala',
    category: 'handheld',
    source: 'procedural:japa-mala',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A rosary of rudraksha beads hanging from the fingers, for counting mantras — held by Brahma, Saraswati and ascetics.',
    tags: ['rosary', 'akshamala', 'rudraksha', 'beads', 'brahma', 'saraswati'],
  },
  {
    id: 'held-garland',
    name: 'Garland held in both hands',
    category: 'handheld',
    source: 'procedural:held-garland',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A flower garland held between the two hands and hanging between them, as offered in worship or welcome.',
    tags: ['offering', 'welcome', 'marigold', 'flowers', 'mala', 'varmala'],
  },

  // ---- Phase 15.3: the vanaras' weapons (Valmiki, Yuddha Kanda 52–58) ----------------------
  {
    id: 'stone',
    name: 'Stone (shila)',
    category: 'weapon',
    source: 'procedural:stone',
    mounts: ['hand'],
    // Its centre in the closed hand (the Clasp's ball), its lumpier side out of the palm.
    defaults: { hand: t([0, 0, 0], [180, 0, 0]) },
    hold: 'clasp',
    licence: ORIGINAL,
    description: 'A stone 11 cm across, clasped in the fist to throw: the vanaras’ weapon in every battle before Lanka.',
    tags: ['shila', 'rock', 'vanara', 'throw', 'nila', 'hanuman', 'lanka', 'yuddha'],
    points: { centre: { at: [0, 0, 0], radius: 0.055 } },
  },
  {
    id: 'boulder',
    name: 'Boulder',
    category: 'weapon',
    source: 'procedural:boulder',
    mounts: ['hand'],
    // The palm flat on a face under its lower side; the boulder above the hand.
    defaults: { hand: t([0, 0, 0], [180, 0, 0]) },
    hold: 'brace',
    licence: ORIGINAL,
    description: 'A boulder 60 cm across, lifted overhead in both hands, palms under its sides: Nila takes up a huge rock against Prahasta (Yuddha Kanda 58).',
    tags: ['shila', 'rock', 'stone', 'vanara', 'nila', 'prahasta', 'lanka', 'yuddha', 'both hands'],
    points: { brace: { at: BOULDER.faces.brace!.at, normal: BOULDER.faces.brace!.normal }, centre: { at: BOULDER.centre, radius: 0.3 } },
  },
  {
    id: 'slab',
    name: 'Slab of rock',
    category: 'weapon',
    source: 'procedural:slab',
    mounts: ['hand'],
    defaults: { hand: t([0, 0, 0], [180, 0, 0]) },
    hold: 'brace',
    licence: ORIGINAL,
    description: 'A slab of rock 92 cm long, raised overhead on both palms at its ends, to hurl down.',
    tags: ['shila', 'rock', 'stone', 'slab', 'vanara', 'lanka', 'yuddha', 'both hands'],
    points: { brace: { at: SLAB.faces.brace!.at, normal: SLAB.faces.brace!.normal }, centre: { at: SLAB.centre, radius: 0.2 } },
  },
  {
    id: 'mountain-peak',
    name: 'Mountain peak (shringa)',
    category: 'weapon',
    source: 'procedural:mountain-peak',
    mounts: ['hand'],
    defaults: { hand: t([0, 0, 0], [180, 0, 0]) },
    hold: 'brace',
    licence: ORIGINAL,
    description: 'A mountain’s peak torn off, a crag 1.4 m high with bushes on its ledges, raised overhead on both palms: Hanuman brings one down on Dhumraksha (Yuddha Kanda 52).',
    tags: ['shringa', 'giri', 'shaila', 'mountain', 'peak', 'crag', 'rock', 'hanuman', 'dhumraksha', 'vanara', 'lanka', 'both hands'],
    points: { brace: { at: PEAK.faces.brace!.at, normal: PEAK.faces.brace!.normal }, centre: { at: PEAK.centre, radius: 0.5 } },
  },
  {
    id: 'uprooted-tree',
    name: 'Uprooted tree (vriksha)',
    category: 'weapon',
    source: 'procedural:uprooted-tree',
    mounts: ['hand'],
    // The trunk across the palm (along the hand's width), the palm under it; the crown past the thumb.
    defaults: { hand: t([0, 0, 0], [90, 0, 0]) },
    hold: 'log',
    licence: ORIGINAL,
    description: 'A great sal torn up by its roots, 8 m from the roots to the crown, its trunk 40 cm thick like a pillar, a clod of earth on its roots, the taproot snapped below: raised overhead across both palms and hurled. Hanuman whirls an ashvakarna tree against Akampana, Nila hurls a sala at Prahasta (Yuddha Kanda 56, 58). The other hand goes 55 cm along the trunk from the first.',
    tags: ['vriksha', 'tree', 'sal', 'sala', 'ashvakarna', 'trunk', 'pillar', 'hanuman', 'nila', 'vanara', 'lanka', 'yuddha', 'both hands', 'overhead'],
    points: { second: { at: [0, 0.55, 0], normal: [0, 0, -1] }, crown: { at: [0, 3.6, 0], radius: 2 }, roots: { at: [0, -3.3, 0], radius: 0.85 }, end: { at: [0, -4.6, 0] }, tip: { at: [0, 4.9, 0] } },
  },
  {
    id: 'shataghni',
    name: 'Shataghni (spiked log)',
    category: 'weapon',
    source: 'procedural:shataghni',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'The “hundred-killer”: a heavy log on a haft, bound with black iron and studded with iron spikes, 1.7 m long. Valmiki sets hundreds of them at Lanka’s gates (Yuddha Kanda 3.13) and in Indrajit’s army (73.13). Swung in both hands, the second below the first.',
    tags: ['shataghni', 'sataghni', 'spiked', 'club', 'log', 'iron', 'rakshasa', 'lanka', 'yuddha', 'both hands'],
    points: { head: { at: [0, 0.95, 0], radius: 0.15 }, strike: { at: [0, 1.15, 0], radius: 0.15 }, tip: { at: [0, 1.44, 0] }, end: { at: [0, -0.3, 0] } },
  },
  {
    id: 'field-rocks',
    name: 'Rocks on the field',
    category: 'scenery',
    source: 'procedural:field-rocks',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A boulder half sunk in the ground and four stones round it, 1.2 m across: where a battle’s rocks fell. Stands in the scene on its own.',
    tags: ['rock', 'stone', 'boulder', 'field', 'battle', 'lanka', 'ground'],
  },
  {
    id: 'broken-tree',
    name: 'Broken tree',
    category: 'scenery',
    source: 'procedural:broken-tree',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A tree snapped in the fighting: its stump splintered 85 cm up, the fallen trunk lying beside it with its branches, splinters on the ground. Stands in the scene on its own.',
    tags: ['tree', 'stump', 'broken', 'splinters', 'field', 'battle', 'lanka', 'ground'],
  },
  {
    id: 'broken-wheel',
    name: 'Broken chariot wheel',
    category: 'scenery',
    source: 'procedural:broken-wheel',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A chariot’s wheel lying on the ground, its rim broken open, spokes snapped and scattered. Stands in the scene on its own.',
    tags: ['chariot', 'wheel', 'broken', 'field', 'battle', 'lanka', 'kurukshetra', 'ground'],
  },
  {
    id: 'fallen-shield',
    name: 'Fallen shield',
    category: 'scenery',
    source: 'procedural:fallen-shield',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A warrior’s round shield dropped on the ground, tipped against a stone. Stands in the scene on its own.',
    tags: ['shield', 'fallen', 'field', 'battle', 'lanka', 'ground'],
  },
  {
    id: 'fallen-banner',
    name: 'Fallen banner',
    category: 'scenery',
    source: 'procedural:fallen-banner',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A standard fallen in the fighting: its 3 m bamboo pole on the ground, the banner crumpled across the earth. Stands in the scene on its own.',
    tags: ['banner', 'flag', 'standard', 'dhvaja', 'fallen', 'field', 'battle', 'lanka', 'ground'],
  },
  {
    id: 'thrown-stone',
    name: 'Stone in flight',
    category: 'scenery',
    source: 'procedural:thrown-stone',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A stone hurled through the air at a head’s height, a trail of dust behind it: turn it to face where it flies, scale it up for a boulder. Stands in the scene on its own.',
    tags: ['stone', 'rock', 'thrown', 'hurled', 'flying', 'dust', 'field', 'battle', 'lanka'],
  },
  // Built props (Phase 15.7): sources in docs/references/props.md.
  {
    id: 'plinth',
    name: 'Plinth (pitha)',
    category: 'prop',
    source: 'procedural:plinth',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A temple image’s moulded granite base, 62 cm high, 2.2 m by 1.5 m: a plain base, a band, a rounded torus, a recessed neck set with small pilasters, a top band. Goes under the figure, which stands on it.',
    tags: ['pitha', 'pedestal', 'base', 'adhishthana', 'plinth', 'temple', 'stone', 'granite', 'stand'],
    surface: PROP_SURFACES.plinth,
  },
  {
    id: 'padmapitha',
    name: 'Lotus pedestal (padmapitha)',
    category: 'prop',
    source: 'procedural:padmapitha',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A double lotus on a round gilded base, 50 cm high: pink petals turned down below and up above, a beaded waist, the seed pod on top a metre across. Goes under the figure, which stands or sits on it (Vishnu, Lakshmi, Brahma, the Buddha).',
    tags: ['padma', 'lotus', 'pedestal', 'pitha', 'padmasana', 'vishnu', 'lakshmi', 'brahma', 'stand', 'seat'],
    surface: PROP_SURFACES.padmapitha,
  },
  {
    id: 'simhasana',
    name: 'Throne (simhasana)',
    category: 'prop',
    source: 'procedural:simhasana',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A gold throne wide enough for two, on a two-step marble dais: a red velvet cushion, arms ending in lions’ heads, a high arched back with a sun disc on its crest. Rama and Sita sit on it at the coronation. Goes under the figure, which sits on it.',
    tags: ['simhasana', 'throne', 'seat', 'king', 'rama', 'sita', 'darbar', 'coronation', 'court', 'lion', 'ayodhya', 'dais'],
    surface: PROP_SURFACES.simhasana,
  },
  {
    id: 'ratha',
    name: 'Chariot (ratha)',
    category: 'prop',
    source: 'procedural:ratha',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A war chariot: two great wheels of sixteen spokes under a box of red lacquer and gold, bells on its rails, quivers at its back, the driver’s seat at the front, a canopy, the standard with a saffron pennant, and the pole rising to a yoke for four horses (Body → Horse). Goes under the figure, which stands in the box.',
    tags: ['ratha', 'chariot', 'arjuna', 'krishna', 'gita', 'kurukshetra', 'rama', 'ravana', 'surya', 'war', 'wheel', 'dhvaja', 'standard', 'horses'],
    surface: PROP_SURFACES.ratha,
  },
  {
    id: 'sharashayya',
    name: 'Bed of arrows (sharashayya)',
    category: 'prop',
    source: 'procedural:sharashayya',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'Bhishma’s bed: arrows standing heads-down in the earth, feathers up, so thick that a body lies among them off the ground; three cross at the head for the pillow Arjuna made. Goes under the figure and lays it on its back along the bed, its head on the pillow.',
    tags: ['sharashayya', 'bhishma', 'arrows', 'bed', 'kurukshetra', 'arjuna', 'mahabharata', 'pillow', 'fallen'],
    surface: PROP_SURFACES.sharashayya,
  },
  {
    id: 'spring',
    name: 'Spring from the earth',
    category: 'prop',
    source: 'procedural:spring',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'The water Arjuna drew for Bhishma’s thirst: his arrow standing where it struck the ground, a pool welling up round it and a jet arching up and forward half a metre, to a lying figure’s lips. Set it at his right side, facing him.',
    tags: ['spring', 'water', 'ganga', 'bhishma', 'arjuna', 'arrow', 'kurukshetra', 'jet', 'fountain'],
  },
  {
    id: 'paduka',
    name: 'Padukas (Rama’s sandals)',
    category: 'handheld',
    source: 'procedural:paduka',
    mounts: ['hand', 'head'],
    defaults: { hand: ON_PALM, head: t([0, PADUKA.onHead, 0.005]) },
    licence: ORIGINAL,
    description: 'Rama’s wooden sandals decked with gold, the pair Bharata carried on his head to Nandigrama and set on the throne to rule in his name: a gold plate with rubies and a beaded rim, a gold toe knob. Held on the palms, carried on the head, or set down on their own.',
    hold: 'open',
    tags: ['paduka', 'padukas', 'sandals', 'rama', 'bharata', 'throne', 'nandigrama', 'ayodhya', 'khadau'],
  },
  {
    id: 'nauka',
    name: 'Boat (nauka)',
    category: 'prop',
    source: 'procedural:nauka',
    mounts: [],
    defaults: {},
    surface: PROP_SURFACES.nauka,
    licence: ORIGINAL,
    description: 'A wooden river boat, as Guha’s in which Rama, Sita and Lakshmana crossed the Ganga: planked, tarred below the waterline, painted eyes on its bows, its prow curling up, four thwarts, oars and a steering oar. Rests on the shore; Float it on the water sets it afloat, with whoever stands in it.',
    tags: ['boat', 'nauka', 'guha', 'ganga', 'river', 'crossing', 'rama', 'sita', 'lakshmana', 'oar', 'water'],
  },
  {
    id: 'dipa',
    name: 'Diya (clay lamp)',
    category: 'handheld',
    source: 'procedural:dipa',
    mounts: ['hand'],
    defaults: { hand: ON_PALM },
    licence: ORIGINAL,
    description: 'A small fired-clay lamp pinched to a spout, ghee in it and a cotton wick alight, giving a warm light round it: held on the palm for an aarti, or set down.',
    hold: 'open',
    tags: ['diya', 'deepa', 'dipa', 'lamp', 'aarti', 'flame', 'light', 'clay', 'deepavali', 'diwali', 'oil'],
  },
  {
    id: 'vilakku',
    name: 'Standing lamp (kuthuvilakku)',
    category: 'prop',
    source: 'procedural:vilakku',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'A tall brass standing lamp, as lit before a shrine or at a court: a stepped foot, a stem of knops, a wide oil bowl with five wicks alight round its rim, a swan on its top; it lights what is near it.',
    tags: ['lamp', 'vilakku', 'kuthuvilakku', 'nilavilakku', 'deepa', 'brass', 'flame', 'light', 'shrine', 'temple', 'court', 'stand'],
  },
  {
    id: 'pinaka-broken',
    name: 'Pinaka, broken',
    category: 'prop',
    source: 'procedural:pinaka-broken',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'Shiva’s bow broken in the middle, as it broke when Rama drew it: its two halves lying where they fell, splintered at the break, the string snapped. Stands in the scene on its own.',
    tags: ['pinaka', 'shiva', 'bow', 'broken', 'rama', 'janaka', 'mithila', 'sita', 'swayamvara', 'dhanus'],
  },
  {
    id: 'pinaka-chest',
    name: 'Pinaka’s chest',
    category: 'prop',
    source: 'procedural:pinaka-chest',
    mounts: [],
    defaults: {},
    licence: ORIGINAL,
    description: 'The iron chest Shiva’s bow was kept in, on a cart of eight wheels hauled in before Rama: gold bands and bosses, sandal paste on its front, marigold garlands along its sides, its lid open on the red cloth where the bow lay, the pole and hauling ropes in front.',
    tags: ['pinaka', 'shiva', 'bow', 'chest', 'cart', 'eight wheels', 'janaka', 'mithila', 'manjusha'],
  },
];

const JEWEL = { licence: ORIGINAL, metal: true } as const;
const RING = { ...JEWEL, sided: true, pair: true } as const;

/** Jewellery (Roadmap 2, Phase 11): each piece fitted to the wearer's measured body. */
ASSETS.push(
  {
    ...RING,
    id: 'keyura',
    name: 'Keyura (armlet)',
    category: 'jewellery',
    source: 'procedural:keyura',
    mounts: ['upperArm'],
    defaults: { upperArm: t([0, 0, 0]) },
    description: 'A broad armlet below the shoulder, its leaf-shaped crest set with a ruby on the outside of the arm — worn by gods and kings in every Chola bronze.',
    tags: ['angada', 'armlet', 'bajuband', 'vanki', 'arm band', 'gold'],
  },
  {
    ...RING,
    id: 'kankana',
    name: 'Kankana (bangles)',
    category: 'jewellery',
    source: 'procedural:kankana',
    mounts: ['wrist'],
    defaults: { wrist: t([0, 0, 0]) },
    description: 'Three bangles at the wrist, the middle one set with rubies.',
    tags: ['valaya', 'bangles', 'bracelet', 'kada', 'churi', 'wrist', 'gold'],
  },
  {
    ...RING,
    id: 'nupura',
    name: 'Nupura (anklets)',
    category: 'jewellery',
    source: 'procedural:nupura',
    mounts: ['ankle'],
    defaults: { ankle: t([0, 0, 0]) },
    description: 'Heavy anklets fringed with little bells, as on a dancer — Nataraja wears them on both feet.',
    tags: ['payal', 'ghungroo', 'anklet', 'bells', 'pada saras', 'dance', 'gold'],
  },
  {
    ...RING,
    id: 'sarpa-valaya',
    name: 'Sarpa-valaya (snake bracelet)',
    category: 'jewellery',
    source: 'procedural:sarpa-valaya',
    mounts: ['wrist'],
    defaults: { wrist: t([0, 0, 0]) },
    pair: false,
    metal: false,
    description: 'A snake coiled round the wrist, its hooded head raised — the living bracelet of Shiva, on Nataraja’s raised right forearm.',
    tags: ['snake', 'serpent', 'naga', 'bracelet', 'shiva', 'nataraja'],
  },
  {
    ...JEWEL,
    id: 'udarabandha',
    name: 'Udarabandha (belly band)',
    category: 'jewellery',
    source: 'procedural:udarabandha',
    mounts: ['waist'],
    defaults: { waist: t([0, 0, 0]) },
    description: 'A thin band round the belly above the navel, clasped with a flower of pearls — on gods and goddesses in temple sculpture.',
    tags: ['belly band', 'waist', 'stomach band', 'kati', 'gold'],
  },
  {
    ...JEWEL,
    id: 'kantha',
    name: 'Kantha (choker)',
    category: 'jewellery',
    source: 'procedural:kantha',
    mounts: ['neck'],
    defaults: { neck: t([0, 0, 0]) },
    description: 'A gold choker fringed with drops, an emerald pendant at the throat. Worn on every neck of a many-headed figure.',
    tags: ['kanthi', 'choker', 'necklace', 'collar', 'neck', 'gold'],
  },
  {
    ...JEWEL,
    id: 'makara-kundala',
    name: 'Makara-kundala (earrings)',
    category: 'jewellery',
    source: 'procedural:makara-kundala',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    description: 'A pair of earrings shaped as the makara, the river creature, snout curled and a pearl hanging below — Vishnu’s and Shiva’s earrings.',
    tags: ['earrings', 'kundala', 'makara', 'ears', 'vishnu', 'gold'],
  },
  {
    ...JEWEL,
    id: 'kalka-jhumka',
    name: 'Kalka jhumka (earrings)',
    category: 'jewellery',
    source: 'procedural:kalka-jhumka',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    description: 'A pair of earrings from Bengal’s Durga images: a paisley scroll hanging from the lobe, a gold bell under it fringed with pearls.',
    tags: ['earrings', 'jhumka', 'kalka', 'paisley', 'bengal', 'durga', 'ears', 'gold'],
  },
  {
    ...JEWEL,
    id: 'nath',
    name: 'Nath (nose ring)',
    category: 'jewellery',
    source: 'procedural:nath',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    description: 'The Bengali nose ring: a large thin hoop through the left nostril, strung with pearls and a ruby, a gold chain from it to the hair above the ear.',
    tags: ['nose ring', 'nath', 'nolok', 'bengal', 'durga', 'bride', 'gold'],
  },
  {
    ...JEWEL,
    id: 'haar-layered',
    name: 'Layered haar',
    category: 'jewellery',
    source: 'procedural:haar-layered',
    mounts: ['chest'],
    defaults: { chest: t([0, 0, 0]) },
    description: 'Three strands: pearls at the collarbones, a gold chain with an emerald pendant on the chest, and a long rope of pearls to the belly.',
    tags: ['hara', 'necklace', 'pearls', 'mala', 'chain', 'gold'],
  },
  {
    ...JEWEL,
    id: 'asura-collar',
    name: 'Asura’s collar (Bengal)',
    category: 'jewellery',
    source: 'procedural:asura-collar',
    mounts: ['chest'],
    defaults: { chest: t([0, 0, 0]) },
    description: 'A cape of gold paisley scrolls over the shoulders and the top of the chest, in two rows round a beaded band, with swags of gold chain below: Mahisha’s, as Bengal’s puja images have him.',
    tags: ['collar', 'kalka', 'paisley', 'mahisha', 'asura', 'bengal', 'pandal', 'gold'],
  },
  {
    ...JEWEL,
    id: 'kalka-panel',
    name: 'Gold front panel (Bengal)',
    category: 'jewellery',
    source: 'procedural:kalka-panel',
    mounts: ['waist'],
    defaults: { waist: t([0, 0, 0]) },
    description: 'The long gold panel down the front of Bengal’s Durga: two great scrolls curling out under the bust, a jewelled boss, and a column of scrolls on a tapering plate to the thighs, ending in pearls. Worn over a saree.',
    tags: ['kalka', 'paisley', 'durga', 'bengal', 'pandal', 'gold', 'panel', 'kamarbandh'],
  },
  {
    id: 'yajnopavita',
    name: 'Yajnopavita (sacred thread)',
    category: 'jewellery',
    source: 'procedural:yajnopavita',
    mounts: ['chest'],
    defaults: { chest: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'The sacred thread of three cotton strands, worn over the left shoulder and under the right arm, knotted on the chest — Rama wears it, and so does Ravana, a Brahmin’s son.',
    tags: ['janeu', 'upavita', 'poonal', 'sacred thread', 'brahmin', 'rama', 'ravana'],
  },
  {
    ...JEWEL,
    id: 'kirita-mukuta',
    name: 'Kirita-mukuta (tall crown)',
    category: 'headwear',
    source: 'procedural:kirita-mukuta',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    description: 'The tall cylindrical crown of Vishnu, Rama and of kings — tiers of bands, a jewelled front plate, fans behind the ears, pearl strings and a lotus finial.',
    tags: ['crown', 'kiritam', 'mukut', 'vishnu', 'rama', 'ravana', 'king', 'gold'],
  },
);

/** Ravana's arms and Rama's kit (Roadmap 2, Phase 11). */
ASSETS.push(
  {
    id: 'kodanda',
    name: 'Kodanda (Rama’s bow)',
    category: 'weapon',
    source: 'procedural:kodanda',
    mounts: ['hand'],
    defaults: { hand: GRIP_TURNED },
    licence: ORIGINAL,
    description: 'Rama’s great bow of bamboo bound with gold, about as tall as he is to the shoulder.',
    tags: ['dhanus', 'bow', 'rama', 'kodandarama', 'archery', 'bamboo'],
    points: { string: { at: [0, 0, -0.115] }, grip: { at: [0, 0, 0] } },
  },
  {
    id: 'kodanda-drawn',
    name: 'Kodanda, drawn to the ear',
    category: 'weapon',
    source: 'procedural:kodandaDrawn',
    mounts: ['hand'],
    defaults: { hand: GRIP_TURNED },
    licence: ORIGINAL,
    description: 'The Kodanda at full draw, an arrow on the string drawn back to the ear (akarna) — the other hand meets the string at the nock.',
    tags: ['dhanus', 'bow', 'rama', 'draw', 'akarna', 'archery'],
    hold: 'bow',
    points: { nock: { at: [ARROW_REST[0], ARROW_REST[1], -0.7] }, tip: { at: [ARROW_REST[0], ARROW_REST[1], 0.265] } },
  },
  {
    id: 'tunira',
    name: 'Tunira (quiver)',
    category: 'weapon',
    source: 'procedural:tunira',
    mounts: ['chest'],
    defaults: { chest: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'A quiver of arrows worn on the back, its mouth behind the right shoulder, slung from a strap across the chest — fitted to the wearer.',
    tags: ['quiver', 'tuna', 'nishanga', 'arrows', 'rama', 'arjuna', 'archer'],
  },
  {
    id: 'chandrahas',
    name: 'Chandrahas (Ravana’s sword)',
    category: 'weapon',
    source: 'procedural:chandrahas',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'The sword Shiva gave Ravana — “the moon’s laughter” — its broad blade curved like the crescent moon.',
    tags: ['sword', 'ravana', 'crescent', 'scimitar', 'shiva', 'khadga'],
    points: { tip: { at: [-0.415, 0.646, 0] }, strike: { at: [-0.09, 0.43, 0], radius: 0.01 } },
  },
  {
    id: 'mudgara',
    name: 'Mudgara (club)',
    category: 'weapon',
    source: 'procedural:mudgara',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A heavy club swelling to a bulbous head bound with iron and studded — a rakshasa’s weapon, and the wrestler’s training club.',
    tags: ['club', 'mugdar', 'gada', 'rakshasa', 'ravana', 'iron'],
    points: { head: { at: [0, 0.72, 0], radius: 0.075 }, strike: { at: [0, 0.72, 0], radius: 0.075 } },
  },
  {
    id: 'parigha',
    name: 'Parigha (iron bar)',
    category: 'weapon',
    source: 'procedural:parigha',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'An iron bar banded with gold and set with spikes — wielded by rakshasas in the battle for Lanka.',
    tags: ['iron club', 'bar', 'spiked', 'rakshasa', 'ravana', 'lanka'],
    points: { tip: { at: [0, 0.95, 0] }, strike: { at: [0, 0.8, 0], radius: 0.035 } },
  },
  {
    id: 'tomara',
    name: 'Tomara (lance)',
    category: 'weapon',
    source: 'procedural:tomara',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A light lance with a slender iron head and a red tassel — thrown or thrust.',
    tags: ['lance', 'javelin', 'spear', 'ravana', 'lanka'],
    points: { tip: { at: [0, 1.2, 0] }, strike: { at: [0, 1.2, 0] } },
  },
  {
    id: 'bhindipala',
    name: 'Bhindipala (harpoon)',
    category: 'weapon',
    source: 'procedural:bhindipala',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A short, heavy javelin, its broad iron head barbed and weighted behind: held in one hand, whirled and flung. The rakshasas hurl it at the vanaras before Lanka’s gates in the Ramayana.',
    tags: ['bhindipala', 'bhindipāla', 'harpoon', 'javelin', 'dart', 'rakshasa', 'lanka'],
    points: { tip: { at: [0, 0.8, 0] }, strike: { at: [0, 0.8, 0] } },
  },
  {
    id: 'shakti-bells',
    name: 'Shakti hung with bells',
    category: 'weapon',
    source: 'procedural:shaktiBells',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A golden javelin with a flame-shaped blade, hung with eight bells — the shakti Ravana hurls at Lakshmana in the Ramayana.',
    tags: ['shakti', 'javelin', 'spear', 'bells', 'ravana', 'lakshmana', 'maya'],
    points: { tip: { at: [0, 1.32, 0] }, strike: { at: [0, 1.32, 0] } },
  },
  // Phase 14.5: Durga's ten hands, after the Kolkata puja images.
  {
    id: 'trishul-bengal',
    name: 'Trishul (Bengal)',
    category: 'weapon',
    source: 'procedural:trishulBengal',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'The trishul of Bengal’s Durga images: a long gilt shaft, a flat gold trident head with flame-shaped prongs, and a spear blade at the foot, which Durga drives into Mahisha’s chest.',
    tags: ['trishula', 'trident', 'durga', 'bengal', 'pandal', 'mahishasuramardini'],
    // Held high on the shaft (TRISHUL_BENGAL_GRIP): the head a little above the fist, the foot's blade 1.47 m below it.
    points: { tip: { at: [0, 0.545, 0] }, head: { at: [0, 0.38, 0], radius: 0.1 }, strike: { at: [0, -1.47, 0] }, end: { at: [0, -1.47, 0] } },
  },
  {
    id: 'ghanta',
    name: 'Ghanta (hand bell)',
    category: 'handheld',
    source: 'procedural:ghanta',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A temple hand bell held by its handle, the bell below the fist and a lotus bud on top: one of Durga’s ten.',
    tags: ['bell', 'ghanta', 'durga', 'puja', 'temple'],
    points: { tip: { at: [0, 0.13, 0] }, end: { at: [0, -0.148, 0] } },
  },
  {
    id: 'naga-pasha',
    name: 'Naga-pasha (serpent noose)',
    category: 'weapon',
    source: 'procedural:nagaPasha',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A cobra held by the tail, hanging from the fist and coiled once round into a noose a metre below it, wide enough for a man’s neck, the hooded head rising out of the coil: the snake with which Durga binds Mahisha.',
    tags: ['snake', 'serpent', 'naga', 'pasha', 'noose', 'cobra', 'durga', 'varuna'],
    points: { tip: { at: [0, 0.9, 0] }, loop: { at: [0, 1.02, 0] } },
  },
);

// Moustaches and beards (Roadmap 2, Phase 11): grown on the measured face; chosen in Body → Face.
const facialHair = (id: string, name: string, description: string, tags: string[]): AssetDef => ({
  id,
  name,
  category: 'facial-hair',
  source: `procedural:${id}`,
  mounts: ['head'],
  defaults: { head: t([0, 0, 0]) },
  licence: ORIGINAL,
  description,
  tags: ['facial hair', ...tags],
});
ASSETS.push(
  facialHair('moustache', 'Moustache', 'A trimmed moustache over the upper lip, to the corners of the mouth.', ['mustache', 'mooch']),
  facialHair('moustache-twirled', 'Twirled moustache', 'A thick moustache swept out to the sides, its ends curled up: a warrior’s or a king’s, Ravana’s.', ['mustache', 'handlebar', 'ravana', 'rajput']),
  facialHair('beard-trimmed', 'Trimmed beard', 'A short beard close along the jaw and chin, with a moustache.', ['beard', 'short']),
  facialHair('beard-goatee', 'Goatee', 'Hair on the chin only, with a moustache.', ['beard', 'chin']),
  facialHair('beard-full', 'Full beard', 'A full beard standing off the jaw and chin, with a moustache.', ['beard']),
  facialHair('beard-long', 'Long beard', 'A long beard hanging on the chest, narrowing to a point: a rishi’s, an elder’s (white for Bhishma).', ['beard', 'rishi', 'sage', 'bhishma', 'drona', 'vasishtha']),
  facialHair('vanara-ruff', 'Vanara ruff', 'Fur framing the face from the temples round the jaw, the muzzle left bare: with Body → Face → Muzzle, a vanara’s face.', ['vanara', 'monkey', 'fur', 'hanuman', 'sugriva', 'vali']),
);

// Tails (Roadmap 2, Phase 13.5): from the base of the spine, swinging like the strands; colour, length and curl in the item's settings.
const tail = (id: string, name: string, description: string, tags: string[]): AssetDef => ({
  id,
  name,
  category: 'ornament',
  source: `procedural:${id}`,
  mounts: ['hips'],
  // At the base of the spine, above the buttocks; moved out of the skin of any body when draped.
  defaults: { hips: t([0, 0.09, -0.065]) },
  licence: ORIGINAL,
  description,
  tags: ['tail', 'vanara', 'monkey', ...tags],
  slot: 'tail',
});
// A vanara's head (Roadmap 2, Phase 13.5): an ape's face built as a head of its own, worn in place of the body's.
ASSETS.push({
  id: 'vanara-head',
  name: 'Vanara head',
  category: 'headwear',
  source: 'procedural:vanara-head',
  mounts: ['head'],
  defaults: { head: t([0, 0, 0]) },
  licence: ORIGINAL,
  description: 'A vanara’s head in place of the figure’s own: a heavy brow, deep-set eyes, a flat nose with open nostrils, a jutting muzzle with a wide mouth, and big round ears, furred over the skull, round the face and down the neck. The skull is the figure’s, so crowns still fit; the collar bends with the neck. Its skin and face colours are the figure’s (Body → Skin, Body → Face → Colours); the fur’s colour is in its settings.',
  tags: ['vanara', 'monkey', 'ape', 'hanuman', 'sugriva', 'vali', 'angada', 'head'],
  slot: 'head-form',
});

// A vanara's fur over the body (Roadmap 2, Phase 13.7): grown on the figure's own skin, so it has no shape of its own here.
ASSETS.push({
  id: 'vanara-fur',
  name: 'Body fur',
  category: 'ornament',
  source: 'procedural:vanara-fur',
  mounts: ['chest'],
  defaults: { chest: t([0, 0, 0]) },
  licence: ORIGINAL,
  description: 'A vanara’s fur over the body, carried on from the collar: over the shoulders, down the back to the waist and down the arms to the wrists; the chest, belly and hands bare. It moves with the skin, and the skin under it takes its colour. Its colour in its settings.',
  tags: ['vanara', 'monkey', 'ape', 'fur', 'body', 'hanuman', 'sugriva', 'vali'],
  slot: 'body-fur',
});

// The monkey mask (Roadmap 2, Phase 13.5): fitted to each face; its colour in the item's settings.
ASSETS.push({
  id: 'mask-vanara',
  name: 'Monkey mask',
  category: 'headwear',
  source: 'procedural:mask-vanara',
  mounts: ['head'],
  defaults: { head: t([0, 0, 0]) },
  licence: ORIGINAL,
  description: 'A vanara’s face worn over a man’s: a painted mask with a muzzle, a jutting brow and full cheeks, tied round the head. For the reading that takes the vanaras as men (nara). Its colour in its settings.',
  tags: ['mask', 'vanara', 'monkey', 'hanuman', 'ramlila', 'nara'],
  slot: 'mask',
});
ASSETS.push(
  tail('vanara-tail', 'Vanara tail', 'A vanara’s tail from the base of the spine, raised in an arc behind the back, ending in a tuft. Colour, length and curl in its settings.', ['hanuman', 'sugriva', 'vali', 'fur']),
  tail('tail-ornament', 'Jewelled tail', 'A tail worn as an ornament: gold bands along it, a gold cap at the root, and a gold collar with a ruby where the tuft begins. For the vanaras shown as men in masks.', ['ornament', 'jewelled', 'gold', 'mask']),
);

// Marks on the face and skin (Roadmap 2, Phase 11): fitted to each body; chosen in Body → Face and Body → Skin.
const marking = (id: string, name: string, mount: MountPoint, description: string, tags: string[], slot?: string): AssetDef => ({
  id,
  name,
  category: 'markings',
  source: `procedural:${id}`,
  mounts: [mount],
  defaults: { [mount]: t([0, 0, 0]) },
  licence: ORIGINAL,
  description,
  tags,
  ...(slot ? { slot } : {}),
});
ASSETS.push(
  marking('tripundra', 'Tripundra', 'head', 'Three lines of sacred ash across the forehead, a red dot on the middle one: worn by Shiva and Shaiva devotees.', ['tilak', 'vibhuti', 'ash', 'shiva', 'shaiva'], 'forehead'),
  marking('urdhva-pundra', 'Urdhva pundra', 'head', 'Two white lines rising from the bridge of the nose, joined at the foot, a red line between them: the Vaishnava namam (Vishnu, Rama, Krishna).', ['tilak', 'namam', 'vishnu', 'rama', 'krishna', 'vaishnava'], 'forehead'),
  marking('bindi', 'Bindi', 'head', 'A red dot of kumkum between the brows.', ['tilak', 'kumkum', 'dot'], 'forehead'),
  marking('fangs', 'Fangs', 'head', 'A pair of fangs at the corners of the mouth, over the lower lip: Kali, Bhairava, Narasimha, Ravana (“large, sharp, bright fangs”, Valmiki 5.49.5).', ['teeth', 'danta', 'kali', 'bhairava', 'narasimha', 'ravana', 'rakshasa'], 'fangs'),
  marking('sandal-chest', 'Red sandal paste', 'chest', 'Stripes of red sandal paste across the chest, a dot of kumkum: Ravana “smeared with red sandal paste, painted in designs” (Valmiki 5.10.8).', ['chandana', 'rakta chandana', 'ravana', 'paste'], 'chest-paint'),
  marking('vibhuti-chest', 'Ash on the chest', 'chest', 'Three lines of sacred ash across the chest, as Shaivas wear them.', ['vibhuti', 'bhasma', 'ash', 'shiva', 'tripundra'], 'chest-paint'),
  marking('battle-scars', 'Battle scars', 'chest', 'Old scars: Airavata’s tusks across the chest, Indra’s thunderbolt on the shoulder, Vishnu’s discus below (Ravana, Valmiki 3.32.7–10).', ['scars', 'wounds', 'ravana', 'airavata', 'vajra']),
  marking('trinetra', 'Trinetra (third eye)', 'head', 'The third eye standing upright in the middle of the forehead, a line of sindoor rising from it to the hair and a red dot between the brows: Durga, Shiva, as Bengal’s puja images paint them.', ['third eye', 'trinetra', 'durga', 'shiva', 'sindoor', 'bengal'], 'forehead'),
  marking('trishul-wound', 'Trishul wound', 'chest', 'A wound on the right of the chest below the collarbone, blood running from it down over the chest and belly: Mahisha, struck by Durga’s trishul.', ['wound', 'blood', 'mahisha', 'asura', 'trishul']),
  marking('wounds-nose-ears', 'Nose and ears cut (wounds)', 'head', 'Raw wounds where the nose and ears were cut away, blood run down over the lips and chin and down the neck: Shurpanakha after Lakshmana’s sword (Valmiki, Aranya Kanda 18). With Body → Face → Nose cut off and Ears cut off.', ['shurpanakha', 'wound', 'blood', 'cut', 'nose', 'ears', 'rakshasi'], 'wounds'),
);

/** Cloth colours a trapping can be dyed (Phase 14): kumkum red, indigo, green, turmeric, ivory, and two leathers. */
export const TRAPPING_COLOURS = ['#8e1b1b', '#1f5fa8', '#1d6b3a', '#d8a521', '#f2efe6', '#4a2a17', '#1d1612'] as const;
/** The colours' names, for the swatches' labels. */
export const TRAPPING_COLOUR_NAMES: Record<string, string> = {
  '#8e1b1b': 'Kumkum red',
  '#1f5fa8': 'Indigo',
  '#1d6b3a': 'Green',
  '#d8a521': 'Turmeric',
  '#f2efe6': 'Ivory',
  '#4a2a17': 'Brown leather',
  '#1d1612': 'Black leather',
};
const TRAPPING = { category: 'trappings' as const, mounts: [] as MountPoint[], defaults: {}, licence: ORIGINAL, metal: true };
const ALL_BEASTS = ['horse', 'lion', 'bull', 'buffalo', 'elephant'] as const;

/**
 * A creature's trappings (Roadmap 2, Phase 14, task 5): fitted to its body and carried by its bones
 * (engine/creatures/trappings.ts). Offered only to the species listed.
 */
ASSETS.push(
  {
    ...TRAPPING,
    id: 'horse-bridle',
    name: 'Bridle and reins',
    source: 'procedural:horse-bridle',
    creature: { species: ['horse'], bone: 'head', colours: TRAPPING_COLOURS },
    slot: 'bridle',
    description: 'Crownpiece and throatlatch, browband, noseband and cheekpieces in leather with gold bosses, the bit’s rings, and the reins hanging to the withers.',
    tags: ['horse', 'bridle', 'reins', 'bit', 'tack', 'leather', 'lagam'],
  },
  {
    ...TRAPPING,
    id: 'horse-saddle',
    name: 'Saddle and saddle cloth',
    source: 'procedural:horse-saddle',
    creature: { species: ['horse'], bone: 'spine2', colours: TRAPPING_COLOURS },
    slot: 'saddle',
    description: 'A quilted saddle cloth bordered in gold with tassels at its corners, a padded leather seat, girth and breastplate, and stirrups.',
    tags: ['horse', 'saddle', 'zeen', 'saddle cloth', 'stirrups', 'girth', 'tack', 'rider'],
  },
  {
    ...TRAPPING,
    id: 'horse-harness',
    name: 'Chariot harness',
    source: 'procedural:horse-harness',
    creature: { species: ['horse'], bone: 'spine3', colours: TRAPPING_COLOURS },
    slot: 'harness',
    description: 'A padded breast collar, traces along the flanks for the chariot, a bellyband and back pad with rings for the reins, and a gilded yoke saddle on the withers.',
    tags: ['horse', 'harness', 'chariot', 'ratha', 'yoke', 'traces', 'collar', 'surya', 'arjuna', 'rama'],
  },
  {
    ...TRAPPING,
    id: 'horse-plume',
    name: 'Plume and medallion',
    source: 'procedural:horse-plume',
    creature: { species: ['horse'], bone: 'head', colours: TRAPPING_COLOURS },
    slot: 'plume',
    description: 'A royal horse’s plume (kalgi) of seven feathers in a gold socket on the poll, and a jewelled medallion on the forehead.',
    tags: ['horse', 'plume', 'kalgi', 'feather', 'royal', 'medallion'],
  },
  {
    ...TRAPPING,
    id: 'neck-bells',
    name: 'Neck bells',
    source: 'procedural:neck-bells',
    creature: { species: ['horse', 'bull', 'buffalo', 'elephant'], bone: 'spine3', colours: TRAPPING_COLOURS },
    slot: 'neck-bells',
    description: 'A cloth band round the base of the neck hung with small bells, a great bell under the throat: Nandi’s, a temple elephant’s, a festival horse’s.',
    tags: ['bells', 'ghanti', 'neck', 'nandi', 'bull', 'elephant', 'horse', 'temple', 'festival'],
  },
  {
    ...TRAPPING,
    id: 'creature-garland',
    name: 'Marigold garland',
    source: 'procedural:creature-garland',
    creature: { species: ALL_BEASTS, bone: 'spine3', colours: TRAPPING_COLOURS },
    slot: 'garland',
    metal: false,
    description: 'A garland of orange and yellow marigolds round the neck, hanging in a loop before the chest.',
    tags: ['garland', 'mala', 'marigold', 'flowers', 'nandi', 'lion', 'festival', 'puja'],
  },
  {
    ...TRAPPING,
    id: 'back-cloth',
    name: 'Back cloth (jhool)',
    source: 'procedural:back-cloth',
    creature: { species: ['bull', 'buffalo'], bone: 'spine2', colours: TRAPPING_COLOURS },
    slot: 'back-cloth',
    description: 'A bright cloth over the back behind the hump, bordered in gold, gold roundels on it and tassels along its hems: Nandi dressed for a festival.',
    tags: ['jhool', 'cloth', 'nandi', 'bull', 'buffalo', 'festival', 'pongal'],
  },
  {
    ...TRAPPING,
    id: 'horn-caps',
    name: 'Horn caps',
    source: 'procedural:horn-caps',
    creature: { species: ['bull', 'buffalo'], bone: 'head' },
    slot: 'horn-caps',
    description: 'Brass caps on the tips of the horns, a knob on each.',
    tags: ['horn', 'caps', 'brass', 'nandi', 'bull', 'buffalo', 'pongal'],
  },
  {
    ...TRAPPING,
    id: 'elephant-caparison',
    name: 'Caparison (jhool)',
    source: 'procedural:elephant-caparison',
    creature: { species: ['elephant'], bone: 'spine2', colours: TRAPPING_COLOURS },
    slot: 'caparison',
    description: 'A great cloth over the back down to the knees, with a broad gold border, gold roundels, tassels along the hem and a girth rope: Airavata’s, a temple elephant’s.',
    tags: ['caparison', 'jhool', 'elephant', 'airavata', 'temple', 'royal', 'festival'],
  },
  {
    ...TRAPPING,
    id: 'elephant-headcloth',
    name: 'Head cloth (mukhapat)',
    source: 'procedural:elephant-headcloth',
    creature: { species: ['elephant'], bone: 'head', colours: TRAPPING_COLOURS },
    slot: 'headcloth',
    description: 'A panel over the forehead and down the trunk, bordered in gold, a medallion at its top and tassels at its foot.',
    tags: ['mukhapat', 'nettipattam', 'head cloth', 'elephant', 'airavata', 'temple', 'festival'],
  },
);

export const ASSET_MAP: ReadonlyMap<string, AssetDef> = new Map(ASSETS.map((a) => [a.id, a]));

/** Stands on its own in the scene (scenery and props) rather than worn or held. */
export const standsAlone = (asset: AssetDef): boolean => asset.category === 'scenery' || asset.category === 'prop';

export const ASSET_CATEGORIES: { id: AssetCategory; label: string }[] = [
  { id: 'hair', label: 'Hair' },
  { id: 'facial-hair', label: 'Facial hair' },
  { id: 'markings', label: 'Marks on the skin' },
  { id: 'headwear', label: 'Headwear' },
  { id: 'jewellery', label: 'Jewellery' },
  { id: 'ornament', label: 'Garlands & ornaments' },
  { id: 'weapon', label: 'Weapons' },
  { id: 'handheld', label: 'Held objects' },
  { id: 'scenery', label: 'Scenery' },
  { id: 'prop', label: 'Props' },
  { id: 'trappings', label: 'Trappings' },
];

/** Assets whose name, description or tags contain every word of `query` (case and accents ignored). */
/**
 * How far an item reaches from where it is held (m, at scale 1): its farthest named point. Most
 * items are within a figure's own reach; an uprooted tree is not, and the light's shadows must
 * reach its crown.
 */
export function assetReach(asset: AssetDef): number {
  let r = 0;
  for (const p of Object.values(asset.points ?? {})) if (p) r = Math.max(r, Math.hypot(...p.at) + (p.radius ?? 0));
  return r;
}

export function searchAssets(query: string, assets: readonly AssetDef[] = ASSETS): AssetDef[] {
  const norm = (t: string) => t.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [...assets];
  return assets.filter((a) => {
    const hay = norm([a.name, a.description, a.category, a.id, ...(a.tags ?? [])].join(' '));
    return words.every((w) => hay.includes(w));
  });
}

/** The mount point a canonical joint offers, if any (`hand.L` → hand). */
export function mountOfJoint(jointId: CanonicalJointId): MountPoint | null {
  const base = jointId.replace(/\.(L|R)$/, '');
  for (const [mount, joint] of Object.entries(MOUNT_JOINT)) if (joint === base) return mount as MountPoint;
  return null;
}

const neg = (n: number) => (n === 0 ? 0 : -n);

/** Default placement of an asset on a joint (right side = mirror of the authored left-side values). */
/**
 * A held item turned half round its own +Y (its handle) in the hand. An item's right-hand grip is
 * its left-hand grip mirrored, but the item itself is not mirrored, so a one-edged blade held in a
 * right hand has its edge to the palm; turned, the edge faces the knuckles, as it does in a left hand.
 * For a blade flat in its X–Y plane only the edge's side changes.
 */
export function spunInHand(tr: AttachmentTransform): AttachmentTransform {
  const D = Math.PI / 180;
  const [x, y, z] = tr.rotation.map((v) => v * D) as Vec3;
  const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z);
  // The XYZ rotation's matrix times a half turn about Y: its first and third columns negated.
  const m11 = -c * e, m12 = -c * f, m13 = -d;
  const m23 = b * c, m33 = -a * c;
  const ry = Math.asin(Math.max(-1, Math.min(1, m13)));
  const near = Math.abs(m13) > 0.9999999;
  const rx = near ? Math.atan2(b * e + a * f * d, a * e - b * f * d) : Math.atan2(-m23, m33);
  const rz = near ? 0 : Math.atan2(-m12, m11);
  const r = (v: number) => Math.round((v / D) * 100) / 100;
  return { ...tr, rotation: [r(rx), r(ry), r(rz)] };
}

export function defaultTransform(asset: AssetDef, jointId: CanonicalJointId, bodyModelId: string = DEFAULT_BODY_MODEL_ID): AttachmentTransform {
  const mount = mountOfJoint(jointId);
  const base = structuredClone((mount && asset.defaults[mount]) ?? t([0, 0, 0]));
  if (mount === 'hand') {
    const points = handPoints(bodyModelId);
    const ref = points[asset.handPoint ?? (isSurfaceHold(asset.hold) ? asset.hold : closesRound(asset.hold) ? 'grip' : 'palm')];
    base.position = base.position.map((v, i) => Math.round((v + ref[i]!) * 1e4) / 1e4) as Vec3;
  }
  if (!jointId.endsWith('.R')) return base;
  const [px, py, pz] = base.position;
  const [rx, ry, rz] = base.rotation;
  return { position: [neg(px), py, pz], rotation: [rx, neg(ry), neg(rz)], scale: base.scale };
}
