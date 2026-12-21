import type { CanonicalJointId } from '../../engine/rigging/canonicalRig';
import type { AttachmentTransform } from '../../types/figure';

/**
 * The attachable asset catalogue (Claude.md §7.2). Data only: adding an asset
 * means adding an entry here plus its geometry source — the posing engine and
 * attachment system never change for a new asset.
 *
 * Phase 3 assets are procedural (built from three.js primitives at runtime, see
 * engine/attachments/proceduralAssets.ts): original to Akriti, no external
 * files, no licence obligations. Glb-file assets slot in through `source`.
 */

export type AssetCategory = 'hair' | 'headwear' | 'handheld';

/** Where on a body an asset is designed to sit. Each maps to a base joint name. */
export type MountPoint = 'head' | 'hand';

export const MOUNT_JOINT: Record<MountPoint, string> = { head: 'head', hand: 'hand' };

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
}

const t = (position: [number, number, number], rotation: [number, number, number] = [0, 0, 0], scale = 1): AttachmentTransform => ({
  position,
  rotation,
  scale,
});

const ORIGINAL = 'Akriti original (procedural geometry), same licence as the app';

/** Grip point of a closed fist, in the hand's frame; shafts run through the fist (+Z in the T-pose). */
const GRIP = t([0.085, -0.035, 0], [90, 0, 0]);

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
  },
  {
    id: 'trishul',
    name: 'Trishul',
    category: 'handheld',
    source: 'procedural:trishul',
    mounts: ['hand'],
    defaults: { hand: GRIP },
    licence: ORIGINAL,
    description: 'Trident with three prongs — the weapon of Shiva, also held by Durga.',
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
  },
  {
    id: 'chakra',
    name: 'Chakra',
    category: 'handheld',
    source: 'procedural:chakra',
    mounts: ['hand'],
    defaults: { hand: t([0.12, 0.11, 0]) },
    licence: ORIGINAL,
    description: 'Spoked discus (Sudarshana chakra) — the weapon of Vishnu, often shown on a raised finger.',
  },
  {
    id: 'kapala',
    name: 'Kapala (skull bowl)',
    category: 'handheld',
    source: 'procedural:kapala',
    mounts: ['hand'],
    defaults: { hand: t([0.07, -0.035, 0], [180, 0, 0]) },
    licence: ORIGINAL,
    description: 'Bowl made from a skull cap, carried on the palm — associated with Kali, Bhairava and tantric figures.',
  },
];

export const ASSET_MAP: ReadonlyMap<string, AssetDef> = new Map(ASSETS.map((a) => [a.id, a]));

export const ASSET_CATEGORIES: { id: AssetCategory; label: string }[] = [
  { id: 'hair', label: 'Hair' },
  { id: 'headwear', label: 'Headwear' },
  { id: 'handheld', label: 'Held objects' },
];

/** The mount point a canonical joint offers, if any (`hand.L` → hand). */
export function mountOfJoint(jointId: CanonicalJointId): MountPoint | null {
  const base = jointId.replace(/\.(L|R)$/, '');
  for (const [mount, joint] of Object.entries(MOUNT_JOINT)) if (joint === base) return mount as MountPoint;
  return null;
}

const neg = (n: number) => (n === 0 ? 0 : -n);

/** Default placement of an asset on a joint (right side = mirror of the authored left-side values). */
export function defaultTransform(asset: AssetDef, jointId: CanonicalJointId): AttachmentTransform {
  const mount = mountOfJoint(jointId);
  const base = (mount && asset.defaults[mount]) ?? t([0, 0, 0]);
  if (!jointId.endsWith('.R')) return structuredClone(base);
  const [px, py, pz] = base.position;
  const [rx, ry, rz] = base.rotation;
  return { position: [neg(px), py, pz], rotation: [rx, neg(ry), neg(rz)], scale: base.scale };
}
