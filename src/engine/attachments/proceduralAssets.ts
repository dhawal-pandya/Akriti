import {
  BoxGeometry,
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
  type Mesh,
  type Object3D,
  PointLight,
} from 'three';
import type { ItemMetal } from '../../types/figure';
import { ASSET_MATERIALS, group, mergeByMaterial, part } from './assetKit';
import { FACIAL_HAIR_STYLES } from '../../data/assets/facialHair';
import { facialHairRest } from './facialHair';
import { HAIR_BUILDERS } from './hairBuilders';
import { HEADWEAR_BUILDERS } from './headwearBuilders';
import { JEWELLERY_BUILDERS } from './jewelleryBuilders';
import { MARKING_BUILDERS } from './markingBuilders';
import { ORNAMENT_BUILDERS, peacockFeather } from './ornamentBuilders';
import { WEAPON_BUILDERS } from './weaponBuilders';
import { SCENERY_BUILDERS } from './sceneryBuilders';
import { BATTLE_BUILDERS } from './battleBuilders';
import { PANDAL_BUILDERS } from './pandalBuilders';
import { TREE_BUILDERS } from './treeBuilders';
import { PROP_BUILDERS } from './propBuilders';
import type { ItemLight } from '../../data/assets/props';
import { APE_HEAD_BUILDERS } from './apeHead';
import { buildOffThread, builtOffThread } from './itemBuild';
import { MASK_BUILDERS } from './maskBuilders';
import { SOFT_DEFS } from '../drape/softParts';
import { measuredFits } from '../../data/assets/measuredFits';

export { ASSET_MATERIALS };

/**
 * Procedural attachment assets (Phase 3 starter set). Each builder returns a
 * Group in the asset's own frame:
 *  - head assets: the head joint's frame (figure axes at the head bone,
 *    metres) — sized for the bundled bodies (skull top ≈ +0.21 m);
 *  - held objects: origin = grip point, +Y = shaft / main axis.
 * Builders run once per asset; instances are clones sharing geometry and the
 * shared materials below (cheap, few draw calls).
 */

/**
 * A crescent: the outer disc minus a disc shifted upwards, so it is thickest
 * at the bottom and tapers to two horns pointing up (the moon in Shiva's
 * hair). Lies in the XY plane, facing +Z, centred on its depth.
 */
function crescentGeometry(outer = 0.045, inner = 0.0411, shift = 0.0081, depth = 0.007): BufferGeometry {
  // Where the two circles cross: the horn tips.
  const hornY = (outer * outer - inner * inner + shift * shift) / (2 * shift);
  const hornX = Math.sqrt(outer * outer - hornY * hornY);
  const shape = new Shape();
  const a = Math.atan2(hornY, hornX);
  shape.absarc(0, 0, outer, a, Math.PI - a, true); // underside, right horn → left horn
  const b = Math.atan2(hornY - shift, -hornX);
  shape.absarc(0, shift, inner, b, 3 * Math.PI - b, false); // inner edge back to the right horn
  const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.0015, bevelSegments: 2, curveSegments: 32 });
  // Origin just above the belly, so the mount point sits it on the skull.
  g.translate(0, outer - 0.018, -depth / 2);
  return g;
}

const BUILDERS: Record<string, () => Group> = {
  // Grown on the figure's own skin when worn (`bodyFur.ts`, by FigureModel): nothing of its own.
  'vanara-fur': () => new Group(),
  'crescent-moon': () => group(part(crescentGeometry(), ASSET_MATERIALS.ivory)),

  'peacock-feather': peacockFeather,
  ...WEAPON_BUILDERS,
  ...SCENERY_BUILDERS,
  ...BATTLE_BUILDERS,
  ...PANDAL_BUILDERS,
  ...TREE_BUILDERS,
  ...PROP_BUILDERS,

  trishul: () => {
    const g = group(
      part(new CylinderGeometry(0.011, 0.011, 1.5, 12), ASSET_MATERIALS.wood, [0, 0.2, 0]),
      part(new SphereGeometry(0.016, 12, 8), ASSET_MATERIALS.steel, [0, -0.55, 0]),
      part(new BoxGeometry(0.05, 0.024, 0.024), ASSET_MATERIALS.steel, [0, 0.95, 0]),
      part(new CylinderGeometry(0.014, 0.02, 0.06, 12), ASSET_MATERIALS.steel, [0, 0.99, 0]),
      part(new ConeGeometry(0.018, 0.2, 12), ASSET_MATERIALS.steel, [0, 1.12, 0]),
    );
    for (const s of [-1, 1]) {
      const curve = new CatmullRomCurve3([
        new Vector3(0, 0.96, 0),
        new Vector3(s * 0.06, 0.98, 0),
        new Vector3(s * 0.085, 1.05, 0),
        new Vector3(s * 0.075, 1.15, 0),
      ]);
      g.add(part(new TubeGeometry(curve, 16, 0.009, 8), ASSET_MATERIALS.steel));
      g.add(part(new ConeGeometry(0.0095, 0.04, 8), ASSET_MATERIALS.steel, [s * 0.072, 1.17, 0], [0, 0, s * 0.15]));
    }
    return g;
  },

  damaru: () =>
    group(
      part(new CylinderGeometry(0.05, 0.012, 0.065, 24), ASSET_MATERIALS.wood, [0, 0.0325, 0]),
      part(new CylinderGeometry(0.012, 0.05, 0.065, 24), ASSET_MATERIALS.wood, [0, -0.0325, 0]),
      part(new CylinderGeometry(0.051, 0.051, 0.004, 24), ASSET_MATERIALS.ivory, [0, 0.066, 0]),
      part(new CylinderGeometry(0.051, 0.051, 0.004, 24), ASSET_MATERIALS.ivory, [0, -0.066, 0]),
      part(new TorusGeometry(0.014, 0.004, 6, 16), ASSET_MATERIALS.gold, [0, 0, 0], [Math.PI / 2, 0, 0]),
    ),

  lotus: () => {
    const g = group(
      part(new CylinderGeometry(0.005, 0.006, 0.26, 8), ASSET_MATERIALS.leaf, [0, 0.03, 0]),
      part(new SphereGeometry(0.018, 14, 10), ASSET_MATERIALS.yellow, [0, 0.175, 0], [0, 0, 0], [1, 0.6, 1]),
    );
    const petals = (count: number, tilt: number, len: number, offset: number) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + offset;
        const p = part(new SphereGeometry(1, 12, 8), ASSET_MATERIALS.lotus, [0, 0, 0], [0, 0, 0], [0.018, len, 0.008]);
        const pivot = new Group();
        pivot.position.set(0, 0.165, 0);
        pivot.rotation.set(0, a, 0);
        const tiltG = new Group();
        tiltG.rotation.set(tilt, 0, 0);
        p.position.set(0, len, 0);
        tiltG.add(p);
        pivot.add(tiltG);
        g.add(pivot);
      }
    };
    petals(9, 1.05, 0.045, 0);
    petals(7, 0.55, 0.04, 0.4);
    return g;
  },

  chakra: () => {
    const g = group(
      part(new TorusGeometry(0.085, 0.01, 10, 40), ASSET_MATERIALS.gold),
      // The nave: deep enough that the fingertip it spins on sits in it.
      part(new CylinderGeometry(0.02, 0.02, 0.032, 24), ASSET_MATERIALS.gold, [0, 0, 0], [Math.PI / 2, 0, 0]),
    );
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.add(part(new BoxGeometry(0.006, 0.07, 0.006), ASSET_MATERIALS.gold, [Math.sin(a) * 0.05, Math.cos(a) * 0.05, 0], [0, 0, -a]));
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      g.add(part(new ConeGeometry(0.008, 0.024, 6), ASSET_MATERIALS.gold, [Math.sin(a) * 0.104, Math.cos(a) * 0.104, 0], [0, 0, -a]));
    }
    return g;
  },

  kapala: () => {
    // Bowl opening towards +Y, its base at the origin (rests on the palm).
    const profile = [
      new Vector2(0, 0),
      new Vector2(0.03, 0.004),
      new Vector2(0.055, 0.02),
      new Vector2(0.068, 0.045),
      new Vector2(0.07, 0.06),
      new Vector2(0.066, 0.062),
    ];
    return group(part(new LatheGeometry(profile, 28), ASSET_MATERIALS.bone, [0, 0, 0], [0, 0, 0], [1, 1, 1.15]));
  },
};

const MISSING = () => group(part(new BoxGeometry(0.08, 0.08, 0.08), ASSET_MATERIALS.missing));

/** Builders whose shape is fitted to the wearer's body (chest ornaments). */
/** Soft-only items drawn in their rest shape (no drape: solid quality, or no Web Workers). */
const restShape = (key: string) => (bodyModelId: string | undefined) => {
  const ctx = { bodyKey: bodyModelId ?? '', underCrown: false, quality: 'solid' as const, side: 'L' as const };
  const def = SOFT_DEFS[key]!;
  return def.render(ctx, def.plan(ctx)).object;
};

const FITTED_BUILDERS: Record<string, (bodyModelId: string | undefined) => Group> = {
  ...ORNAMENT_BUILDERS,
  ...HAIR_BUILDERS,
  ...HEADWEAR_BUILDERS,
  ...JEWELLERY_BUILDERS,
  ...MARKING_BUILDERS,
  ...MASK_BUILDERS,
  ...APE_HEAD_BUILDERS,
  'japa-mala': restShape('japa-mala'),
  'vanara-tail': restShape('vanara-tail'),
  'tail-ornament': restShape('tail-ornament'),
  'held-garland': restShape('held-garland'),
  ...Object.fromEntries(Object.keys(FACIAL_HAIR_STYLES).map((id) => [id, (body: string | undefined) => facialHairRest(id, body)])),
};

const cache = new Map<string, Group>();

const builderKey = (source: string | undefined) => (source?.startsWith('procedural:') ? source.slice('procedural:'.length) : '');
/** An item's place in the cache: a fitted item built before the body's measured fits arrived must not be reused once they have. */
const cacheKeyOf = (key: string, bodyModelId: string | undefined) =>
  FITTED_BUILDERS[key] ? `${key}@${bodyModelId ?? ''}@${measuredFits(bodyModelId) ? 'measured' : 'stored'}` : BUILDERS[key] ? key : '__missing__';

const building = new Map<string, Promise<void>>();
const failed = new Set<string>();
const builtListeners = new Set<(bodyKey: string) => void>();

/**
 * Whether an item can be made now without a long build on the main thread
 * (Phase 13.7). The ape head and the mask are built in a worker: the first
 * ask starts their build and answers false, and `onAssetBuilt` says when it
 * has arrived. Every other item, and every item where there are no workers
 * (or the worker failed), is ready: built here when it is asked for.
 */
export function assetReady(source: string | undefined, bodyModelId: string | undefined): boolean {
  const key = builderKey(source);
  if (!builtOffThread(key)) return true;
  const cacheKey = cacheKeyOf(key, bodyModelId);
  if (cache.has(cacheKey) || failed.has(cacheKey)) return true;
  if (building.has(cacheKey)) return false;
  const job = buildOffThread(key, bodyModelId);
  if (!job) return true;
  building.set(
    cacheKey,
    job
      .then(
        (g) => void cache.set(cacheKey, mergeByMaterial(g) as Group),
        // Built on the main thread instead, when next asked for.
        () => void failed.add(cacheKey),
      )
      .finally(() => {
        building.delete(cacheKey);
        for (const l of builtListeners) l(bodyModelId ?? '');
      }),
  );
  return false;
}

/** Whether an item is ready without starting its build (for drawing what it replaces until then). */
export function assetBuilt(source: string | undefined, bodyModelId: string | undefined): boolean {
  const key = builderKey(source);
  if (!builtOffThread(key) || typeof Worker === 'undefined') return true;
  const cacheKey = cacheKeyOf(key, bodyModelId);
  return cache.has(cacheKey) || failed.has(cacheKey);
}

/** Items being built off the main thread now. */
export const assetsBuilding = () => building.size;

/** Called with the body key when an item built off the main thread has arrived (or failed, to be built here). */
export function onAssetBuilt(listener: (bodyKey: string) => void): () => void {
  builtListeners.add(listener);
  return () => void builtListeners.delete(listener);
}

/**
 * A new instance of an asset (geometry shared with other instances). Fitted
 * assets are built for `bodyModelId`. Unknown sources give a visible placeholder.
 */
export function instantiateAsset(source: string | undefined, bodyModelId?: string): { object: Group; missing: boolean } {
  const key = builderKey(source);
  const plain = BUILDERS[key];
  const fitted = FITTED_BUILDERS[key];
  const cacheKey = cacheKeyOf(key, bodyModelId);
  let proto = cache.get(cacheKey);
  if (!proto) {
    proto = mergeByMaterial(fitted ? fitted(bodyModelId) : (plain ?? MISSING)()) as Group;
    cache.set(cacheKey, proto);
  }
  const object = proto.clone();
  // A lamp's light: added to each instance (a merge keeps only meshes), warm, casting no shadow.
  for (const l of (proto.userData.akritiLights as ItemLight[] | undefined) ?? []) {
    const light = new PointLight(l.colour, l.intensity, l.distance, 2);
    light.position.set(...l.at);
    light.name = 'item-light';
    object.add(light);
  }
  return { object, missing: !plain && !fitted };
}

/** A piece of jewellery in silver: its gold parts take the silver material (the instance's own meshes; geometry stays shared). */
export function setItemMetal(object: Object3D, metal: ItemMetal | undefined): void {
  if (!metal || metal === 'gold') return;
  object.traverse((o) => {
    const mesh = o as Mesh;
    if (mesh.isMesh && (mesh.material as Material).name === 'gold') mesh.material = ASSET_MATERIALS.silver;
  });
}

export const PROCEDURAL_BUILDERS = [...Object.keys(BUILDERS), ...Object.keys(FITTED_BUILDERS)];
