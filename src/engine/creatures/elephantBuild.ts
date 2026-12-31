import { rng } from '../drape/hairGuides';
import { buildPart, buildSkin, growStrands, normalise, ontoSurface, shapesSdf, shapeWeights, surfaceNormal, type CreatureData, type StrandRoot } from './creatureBuild';
import { REGIONS, type BoneWeights, type P3 } from './creatureRig';
import { ELEPHANT_BOUNDS, ELEPHANT_SHAPES, elephantEarSdf, elephantEyes, elephantTusk } from './elephant';
import { ELEPHANT_BONES, ELEPHANT_EAR_LENGTH, ELEPHANT_FRONT_X, ELEPHANT_FRONT_Z, ELEPHANT_HIND_X, ELEPHANT_HIND_Z, ELEPHANT_TAIL, elephantEarFrame } from './elephantRig';
import { smoothstep as smooth, tube } from './shapeKit';

/**
 * The elephant's arrays (Phase 14): its skin and the regions painted on it
 * (the pale freckling of an old tusker's face, ears and trunk; the nails,
 * five on each forefoot and four on each hind; the soles; the tail's end),
 * its ears and tusks, its eyes, and the bristles of its tail. The same every
 * time (fixed seeds).
 */

export const ELEPHANT_BONE_IDS = ELEPHANT_BONES.map((b) => b.id);

/** A smooth value noise in (0, 1) (a few sines; patchy at about `scale` m). */
function patches(x: number, y: number, z: number, scale: number): number {
  const f = 1 / scale;
  return 0.5 + 0.25 * Math.sin(x * f * 1.7 + Math.sin(z * f * 1.3)) * Math.sin(y * f * 1.9 + 1.3) + 0.25 * Math.sin(z * f * 2.3 + Math.sin(y * f * 1.1) * 2) * Math.sin(x * f * 0.9 + y * f * 0.7);
}

/** The elephant's arrays; `cell` sets the skin's detail (m). */
export function elephantData(cell = 0.017): CreatureData {
  const ids = ELEPHANT_BONE_IDS;
  const nb = ids.length;
  const skin = buildSkin(ELEPHANT_SHAPES, ids, { min: ELEPHANT_BOUNDS.min, max: ELEPHANT_BOUNDS.max, cell, smooth: 6 });
  const count = skin.position.length / 3;
  const regions = new Float32Array(count * REGIONS);
  const weightOf = (v: number, names: string[]) => names.reduce((s, id) => s + skin.dense[v * nb + ids.indexOf(id)]!, 0);
  const feet = [
    { x: ELEPHANT_FRONT_X, z: ELEPHANT_FRONT_Z - 0.02, nails: [-0.95, -0.48, 0, 0.48, 0.95] },
    { x: ELEPHANT_HIND_X, z: ELEPHANT_HIND_Z - 0.02, nails: [-0.75, -0.25, 0.25, 0.75] },
  ];
  for (let v = 0; v < count; v++) {
    const x = skin.position[v * 3]!;
    const y = skin.position[v * 3 + 1]!;
    const z = skin.position[v * 3 + 2]!;
    const r = v * REGIONS;
    // The pale freckling of an old tusker: over the face below the eyes and the trunk's root, in patches.
    const face = weightOf(v, ['head', 'trunk1', 'trunk2']) * smooth(2.05, 1.75, y) * smooth(1.75, 1.95, z);
    regions[r] = face * smooth(0.62, 0.8, patches(x, y, z, 0.045)) * 0.85;
    // The nails: round the front of each foot, just above the sole.
    let nail = 0;
    for (const f of feet) {
      const dx = Math.abs(x) - f.x;
      const dz = z - f.z;
      if (Math.hypot(dx, dz) > 0.35) continue;
      const a = Math.atan2(dx, dz);
      let one = 0;
      for (const n of f.nails) one = Math.max(one, Math.exp(-(((a - n) / 0.12) ** 2)));
      nail = Math.max(nail, smooth(0.35, 0.6, one) * smooth(0.012, 0.03, y) * smooth(0.12, 0.08, y) * smooth(-0.05, 0.05, dz));
    }
    regions[r + 1] = nail;
    // The soles.
    regions[r + 2] = smooth(0.012, 0.004, y);
    // The tail's end, under its bristles.
    regions[r + 4] = Math.min(1, weightOf(v, ['tail4']) * smooth(1.2, 1.05, y) * 1.4);
  }
  const { dense: _dense, ...body } = skin;

  const ears = [1, -1].map((s) => {
    const sideId = s > 0 ? 'L' : 'R';
    const f = elephantEarFrame(s);
    const place = ([e, o, g]: P3): P3 => [f.base[0] + e * f.down[0] + o * f.out[0] + g * f.back[0], f.base[1] + e * f.down[1] + o * f.out[1] + g * f.back[1], f.base[2] + e * f.down[2] + o * f.out[2] + g * f.back[2]];
    const weights = ([e, , g]: P3): BoneWeights => {
      const t = smooth(0.02, 0.12, g) * smooth(-0.02, 0.1, e);
      return [
        ['head', 1 - t],
        [`ear.${sideId}`, t],
      ];
    };
    return { ...buildPart(elephantEarSdf, [-0.08, -0.4, -0.08], [ELEPHANT_EAR_LENGTH, 0.08, 0.7], 0.006, place, weights, ids), kind: 'ear' as const };
  });

  const tusks = [1, -1].map((s) => {
    const { path, radius } = elephantTusk(s);
    const min: P3 = [Infinity, Infinity, Infinity];
    const max: P3 = [-Infinity, -Infinity, -Infinity];
    for (const p of path)
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i]!, p[i]! - 0.14);
        max[i] = Math.max(max[i]!, p[i]! + 0.14);
      }
    return { ...buildPart(tube(path, radius), min, max, 0.006, (p) => p, () => [['head', 1]], ids), kind: 'tusk' as const };
  });

  return { species: 'elephant', body: { ...body, regions }, parts: [...ears, ...tusks], eyes: elephantEyes(), strands: elephantStrands() };
}

/** The bristles at the tail's end. */
function elephantStrands(): CreatureData['strands'] {
  const sdf = shapesSdf(ELEPHANT_SHAPES);
  const ids = ELEPHANT_BONE_IDS;
  const boneIndex = new Map(ids.map((id, i) => [id, i]));
  const dense = new Float32Array(ids.length);
  const weightsAt = (p: P3): BoneWeights => {
    shapeWeights(ELEPHANT_SHAPES, boneIndex, p[0], p[1], p[2], dense);
    const out: BoneWeights = [];
    dense.forEach((w, i) => w > 0.01 && out.push([ids[i]!, w]));
    return out;
  };
  const rand = rng(23);
  const end = ELEPHANT_TAIL[ELEPHANT_TAIL.length - 1]!;
  const before = ELEPHANT_TAIL[ELEPHANT_TAIL.length - 2]!;
  const along = normalise([end[0] - before[0], end[1] - before[1], end[2] - before[2]]);
  const roots: StrandRoot[] = [];
  for (let i = 0; i < 360; i++) {
    const t = 0.35 + rand() * 0.65;
    const guess: P3 = [before[0] + (end[0] - before[0]) * t + (rand() - 0.5) * 0.06, before[1] + (end[1] - before[1]) * t, before[2] + (end[2] - before[2]) * t + (rand() - 0.5) * 0.06];
    const p = ontoSurface(sdf, guess);
    const n = surfaceNormal(sdf, p);
    roots.push({ root: p, dir: normalise([along[0] * 0.6 + n[0] * 0.6, along[1] * 0.6 + n[1] * 0.6, along[2] * 0.6 + n[2] * 0.6]), length: 0.1 + rand() * 0.08, width: 1.2 + rand() * 0.6, weights: weightsAt(p) });
  }
  return { tuft: growStrands(sdf, roots, 5, 0.9, ids, 0.005) };
}
