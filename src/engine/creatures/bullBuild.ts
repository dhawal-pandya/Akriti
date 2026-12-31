import { buildPart, buildSkin, growStrands, normalise, ontoSurface, shapesSdf, shapeWeights, surfaceNormal, type CreatureData, type StrandRoot } from './creatureBuild';
import { rng } from '../drape/hairGuides';
import { REGIONS, type BoneWeights, type P3 } from './creatureRig';
import type { Shape } from './shapeKit';
import { BULL_BOUNDS, BULL_DEWCLAWS, BULL_SHAPES, bullEarSdf, bullEyes, bullHorn } from './bull';
import { BULL_BONES, BULL_EAR_LENGTH, BULL_HEAD as H, BULL_TAIL, bullEarFrame } from './bullRig';
import { smoothstep as smooth, tube } from './shapeKit';

/**
 * The bull's arrays (Phase 14): its skin and the regions painted on it (the
 * darker forehand of a zebu bull: the hump, the neck and the shoulders; the
 * dark hooves, muzzle, eye rims and tail end), its ears and horns, its eyes
 * and the switch of hair at the tail's end. The same every time (fixed seeds).
 */

export const BULL_BONE_IDS = BULL_BONES.map((b) => b.id);

/**
 * What a bovine on the bull's skeleton is made of (the bull, the buffalo):
 * its shapes, its box, its horns and eyes, and the first painted region
 * (the bull's darker forehand; the buffalo's pale stockings).
 */
export interface BovineKit {
  species: string;
  shapes: readonly Shape[];
  bounds: { min: P3; max: P3 };
  horn: (s: number) => { path: P3[]; radius: (t: number) => number };
  eyes: () => Array<{ centre: P3; radius: number }>;
  /** The horns' detail (m): finer for the bull's, coarser for the buffalo's great ones. */
  hornCell: number;
  /** Region 0's weight at a skin point (`onHead`: how far it is the head's). */
  shade: (x: number, y: number, z: number, onHead: number) => number;
}

const BULL_KIT: BovineKit = {
  species: 'bull',
  shapes: BULL_SHAPES,
  bounds: BULL_BOUNDS,
  horn: bullHorn,
  hornCell: 0.0035,
  eyes: bullEyes,
  // The forehand: the hump, the neck and the shoulders, shading off down the forelegs and along the back.
  shade: (_x, y, z, onHead) => smooth(0.1, 0.5, z) * smooth(0.8, 1.15, y) * (1 - onHead * 0.6),
};

/** The bull's arrays; `cell` sets the skin's detail (m). */
export const bullData = (cell = 0.011): CreatureData => bovineData(BULL_KIT, cell);

/** A bovine's arrays, on the bull's skeleton. */
export function bovineData(kit: BovineKit, cell = 0.011): CreatureData {
  const ids = BULL_BONE_IDS;
  const nb = ids.length;
  const skin = buildSkin(kit.shapes, ids, { min: kit.bounds.min, max: kit.bounds.max, cell, smooth: 8 });
  const count = skin.position.length / 3;
  const regions = new Float32Array(count * REGIONS);
  const head = ids.indexOf('head');
  const tailEnd = ids.indexOf('tail4');
  for (let v = 0; v < count; v++) {
    const x = skin.position[v * 3]!;
    const y = skin.position[v * 3 + 1]!;
    const z = skin.position[v * 3 + 2]!;
    const [a, b, c] = H.local(x, y, z);
    const onHead = skin.dense[v * nb + head]!;
    const r = v * REGIONS;
    regions[r] = kit.shade(x, y, z, onHead);
    // The hooves and the dewclaws.
    const dew = Math.min(...BULL_DEWCLAWS.map((d) => Math.hypot(Math.abs(x) - d[0], y - d[1], z - d[2])));
    regions[r + 1] = Math.max(smooth(0.085, 0.07, y), smooth(0.022, 0.014, dew));
    // The muzzle's dark leather, on its front, and the lips.
    regions[r + 2] = onHead * Math.max(smooth(0.51, 0.55, a), smooth(0.47, 0.52, a) * smooth(-0.06, -0.085, b));
    // The dark rims round the eyes.
    const eye = Math.hypot(a - 0.21, b - 0.025, Math.abs(c) - 0.112);
    regions[r + 3] = onHead * smooth(0.05, 0.028, eye);
    // The tail's end, under the switch.
    regions[r + 4] = Math.min(1, skin.dense[v * nb + tailEnd]! * smooth(0.56, 0.48, y) * 1.4);
  }
  const { dense: _dense, ...body } = skin;

  const ears = [1, -1].map((s) => {
    const sideId = s > 0 ? 'L' : 'R';
    const f = bullEarFrame(s);
    const across = normalise([f.dir[1] * f.open[2] - f.dir[2] * f.open[1], f.dir[2] * f.open[0] - f.dir[0] * f.open[2], f.dir[0] * f.open[1] - f.dir[1] * f.open[0]]);
    const place = ([e, o, g]: P3): P3 => [f.base[0] + e * f.dir[0] + o * f.open[0] + g * across[0], f.base[1] + e * f.dir[1] + o * f.open[1] + g * across[1], f.base[2] + e * f.dir[2] + o * f.open[2] + g * across[2]];
    const weights = ([e]: P3): BoneWeights => {
      const t = smooth(0.006, 0.05, e);
      return [
        ['head', 1 - t],
        [`ear.${sideId}`, t],
      ];
    };
    return { ...buildPart(bullEarSdf, [-0.012, -0.03, -0.07], [BULL_EAR_LENGTH + 0.008, 0.03, 0.07], 0.003, place, weights, ids), kind: 'ear' as const };
  });

  const horns = [1, -1].map((s) => {
    const { path, radius } = kit.horn(s);
    const min: P3 = [Infinity, Infinity, Infinity];
    const max: P3 = [-Infinity, -Infinity, -Infinity];
    for (const p of path)
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i]!, p[i]! - 0.08);
        max[i] = Math.max(max[i]!, p[i]! + 0.08);
      }
    return { ...buildPart(tube(path, radius), min, max, kit.hornCell, (p) => p, () => [['head', 1]], ids), kind: 'horn' as const };
  });

  return { species: kit.species, body: { ...body, regions }, parts: [...ears, ...horns], eyes: kit.eyes(), strands: bovineStrands(kit.shapes) };
}

/** The switch: the long hair at the tail's end, falling past the hocks. */
function bovineStrands(shapes: readonly Shape[]): CreatureData['strands'] {
  const sdf = shapesSdf(shapes);
  const ids = BULL_BONE_IDS;
  const boneIndex = new Map(ids.map((id, i) => [id, i]));
  const dense = new Float32Array(ids.length);
  const weightsAt = (p: P3): BoneWeights => {
    shapeWeights(shapes, boneIndex, p[0], p[1], p[2], dense);
    const out: BoneWeights = [];
    dense.forEach((w, i) => w > 0.01 && out.push([ids[i]!, w]));
    return out;
  };
  const rand = rng(91);
  const end = BULL_TAIL[BULL_TAIL.length - 1]!;
  const before = BULL_TAIL[BULL_TAIL.length - 2]!;
  const along = normalise([end[0] - before[0], end[1] - before[1], end[2] - before[2]]);
  const roots: StrandRoot[] = [];
  for (let i = 0; i < 900; i++) {
    const t = 0.25 + rand() * 0.75;
    const guess: P3 = [before[0] + (end[0] - before[0]) * t + (rand() - 0.5) * 0.05, before[1] + (end[1] - before[1]) * t, before[2] + (end[2] - before[2]) * t + (rand() - 0.5) * 0.05];
    const p = ontoSurface(sdf, guess);
    const n = surfaceNormal(sdf, p);
    roots.push({ root: p, dir: normalise([along[0] * 0.8 + n[0] * 0.3, along[1] * 0.8 + n[1] * 0.3, along[2] * 0.8 + n[2] * 0.3]), length: 0.2 + 0.1 * t + rand() * 0.06, width: 0.9 + rand() * 0.5, weights: weightsAt(p) });
  }
  return { switch: growStrands(sdf, roots, 7, 0.3, ids, 0.004) };
}
