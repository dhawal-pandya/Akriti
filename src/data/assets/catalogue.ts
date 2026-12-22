import type { CanonicalJointId } from '../../engine/rigging/canonicalRig';
import type { AttachmentTransform } from '../../types/figure';
import type { Vec3 } from '../../types/pose';
import { baseBodyId, measuredFits } from './measuredFits';
import { DEFAULT_BODY_MODEL_ID } from '../models/bodyModels';

/**
 * The attachable asset catalogue (Claude.md §7.2). Data only: adding an asset
 * means adding an entry here plus its geometry source — the posing engine and
 * attachment system never change for a new asset.
 *
 * Phase 3 assets are procedural (built from three.js primitives at runtime, see
 * engine/attachments/proceduralAssets.ts): original to Akriti, no external
 * files, no licence obligations. Glb-file assets slot in through `source`.
 */

export type AssetCategory = 'hair' | 'headwear' | 'ornament' | 'weapon' | 'handheld';

/** Where on a body an asset is designed to sit. Each maps to a base joint name. */
export type MountPoint = 'head' | 'chest' | 'hand';

export const MOUNT_JOINT: Record<MountPoint, string> = { head: 'head', chest: 'spine3', hand: 'hand' };

/**
 * How a hand takes an item attached to it: fingers closed round it (`grip`),
 * a relaxed open palm it rests on (`open`), or fingers left as they are.
 * Applied only when the hand's fingers are not already posed.
 */
export type HoldStyle = 'grip' | 'open' | 'none';

export interface AssetDef {
  id: string;
  name: string;
  category: AssetCategory;
  /** Geometry source: `procedural:<builder>` (later also a bundled `models/…glb` path). */
  source: string;
  /** Compatible mount points, first = default. */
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
export type HandPoint = 'grip' | 'palm' | 'tip';
export const HAND_POINTS: Record<string, Record<HandPoint, Vec3>> = {
  'ubc-male': { grip: [0.104, -0.0375, 0.007], palm: [0.0623, -0.0331, 0.0082], tip: [0.2025, -0.0114, 0.0482] },
  'ubc-female': { grip: [0.0709, -0.0289, 0], palm: [0.047, -0.0251, 0.0051], tip: [0.1752, -0.0063, 0.0364] },
};

/** A body's hand points: measured in the browser, else stored for it or its base body. */
export function handPoints(bodyKey: string): Record<HandPoint, Vec3> {
  return measuredFits(bodyKey)?.hand ?? HAND_POINTS[bodyKey] ?? HAND_POINTS[baseBodyId(bodyKey)] ?? HAND_POINTS[DEFAULT_BODY_MODEL_ID]!;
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
    // Standing on the index fingertip, facing where the palm faces (the viewer,
    // with the hand raised in Abhaya); turned so the finger sits between spikes.
    defaults: { hand: t([0.098, 0, 0], [90, 0, 11.25]) },
    handPoint: 'tip',
    licence: ORIGINAL,
    description: 'Spoked discus (Sudarshana chakra) — the weapon of Vishnu, shown spinning on a raised index finger.',
    hold: 'none',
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
    id: 'hair-locks',
    name: 'Flowing locks',
    category: 'hair',
    source: 'procedural:hair-locks',
    mounts: ['head'],
    defaults: { head: t([0, 0, 0]) },
    licence: ORIGINAL,
    description: 'Long locks streaming out to the sides, as in Shiva Nataraja’s dance.',
    tags: ['nataraja', 'jata', 'flying', 'shiva', 'dance'],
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
    id: 'karanda-mukuta',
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
    description: 'A recurved bow held at its middle — Rama’s Kodanda, Shiva’s Pinaka, Arjuna’s Gandiva.',
    tags: ['dhanus', 'kodanda', 'pinaka', 'rama', 'arjuna', 'archery'],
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
  },
  {
    id: 'gada',
    name: 'Gada (mace)',
    category: 'weapon',
    source: 'procedural:gada',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'A mace with a heavy fluted head — Vishnu’s Kaumodaki and Hanuman’s weapon.',
    tags: ['mace', 'kaumodaki', 'vishnu', 'hanuman', 'bhima'],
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
];

export const ASSET_MAP: ReadonlyMap<string, AssetDef> = new Map(ASSETS.map((a) => [a.id, a]));

export const ASSET_CATEGORIES: { id: AssetCategory; label: string }[] = [
  { id: 'hair', label: 'Hair' },
  { id: 'headwear', label: 'Headwear' },
  { id: 'ornament', label: 'Garlands & ornaments' },
  { id: 'weapon', label: 'Weapons' },
  { id: 'handheld', label: 'Held objects' },
];

/** Assets whose name, description or tags contain every word of `query` (case and accents ignored). */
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
export function defaultTransform(asset: AssetDef, jointId: CanonicalJointId, bodyModelId: string = DEFAULT_BODY_MODEL_ID): AttachmentTransform {
  const mount = mountOfJoint(jointId);
  const base = structuredClone((mount && asset.defaults[mount]) ?? t([0, 0, 0]));
  if (mount === 'hand') {
    const points = handPoints(bodyModelId);
    const ref = points[asset.handPoint ?? ((asset.hold ?? 'grip') === 'grip' ? 'grip' : 'palm')];
    base.position = base.position.map((v, i) => Math.round((v + ref[i]!) * 1e4) / 1e4) as Vec3;
  }
  if (!jointId.endsWith('.R')) return base;
  const [px, py, pz] = base.position;
  const [rx, ry, rz] = base.rotation;
  return { position: [neg(px), py, pz], rotation: [rx, neg(ry), neg(rz)], scale: base.scale };
}
