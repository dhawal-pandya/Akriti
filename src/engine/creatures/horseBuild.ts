import { rng } from '../drape/hairGuides';
import { buildPart, buildSkin, growStrands, normalise, ontoSurface, shapesSdf, shapeWeights, surfaceNormal, type MeshData, type StrandData, type StrandRoot } from './creatureBuild';
import type { BoneWeights, P3 } from './creatureRig';
import { EAR_LENGTH, HEAD_AXES, HORSE_BONES, HORSE_BOUNDS, HORSE_SHAPES, MANE_LINE, earFrame, earSdf, eyes, headLocal, headPoint } from './horse';

/**
 * The horse's arrays (Phase 14): its skin, ears, eyes, mane, forelock and
 * tail, built once and the same every time (fixed seeds).
 */

export interface CreatureData {
  species: string;
  body: MeshData & {
    /** Per vertex, 5 channels: dark points (lower legs), hoof, muzzle (and the skin round the eyes), forehead star, the tail's dock (under the tail hair). */
    regions: Float32Array;
  };
  ears: MeshData[];
  eyes: Array<{ centre: P3; radius: number }>;
  strands: { mane: StrandData; forelock: StrandData; tail: StrandData };
}

export const HORSE_BONE_IDS = HORSE_BONES.map((b) => b.id);

/** Channels in the skin's regions array. */
export const REGIONS = 5;

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The horse's arrays; `cell` sets the skin's detail (m). */
export function horseData(cell = 0.011): CreatureData {
  const ids = HORSE_BONE_IDS;
  const nb = ids.length;
  const skin = buildSkin(HORSE_SHAPES, ids, { min: HORSE_BOUNDS.min, max: HORSE_BOUNDS.max, cell, smooth: 5 });
  const count = skin.position.length / 3;
  const head = ids.indexOf('head');
  const regions = new Float32Array(count * REGIONS);
  const dock = ['tail1', 'tail2', 'tail3'].map((id) => ids.indexOf(id));
  for (let v = 0; v < count; v++) {
    const x = skin.position[v * 3]!;
    const y = skin.position[v * 3 + 1]!;
    const z = skin.position[v * 3 + 2]!;
    const top = z > 0 ? 0.52 : 0.62;
    const [a, b, c] = headLocal(x, y, z);
    const onHead = skin.dense[v * nb + head]!;
    const r = v * REGIONS;
    regions[r] = smooth(top + 0.05, top - 0.05, y);
    regions[r + 1] = smooth(0.085, 0.066, y);
    // The muzzle's soft skin, and the bare dark skin round each eye.
    const eyeRing = Math.exp(-(((a - 0.175) / 0.04) ** 2) - ((b - 0.04) / 0.036) ** 2) * smooth(0.06, 0.09, Math.abs(c));
    regions[r + 2] = onHead * Math.max(smooth(0.43, 0.53, a), 0.8 * eyeRing);
    regions[r + 3] = onHead * (b > 0 ? 1 : 0) * Math.exp(-(((a - 0.16) / 0.035) ** 2) - (c / 0.026) ** 2);
    regions[r + 4] = Math.min(1, dock.reduce((sum, i) => sum + skin.dense[v * nb + i]!, 0) * 1.5);
  }
  const { dense: _dense, ...body } = skin;

  const ears = [1, -1].map((s) => {
    const side = s > 0 ? 'L' : 'R';
    const f = earFrame(s);
    const across = normalise([f.dir[1] * f.open[2] - f.dir[2] * f.open[1], f.dir[2] * f.open[0] - f.dir[0] * f.open[2], f.dir[0] * f.open[1] - f.dir[1] * f.open[0]]);
    const place = ([e, o, g]: P3): P3 => [f.base[0] + e * f.dir[0] + o * f.open[0] + g * across[0], f.base[1] + e * f.dir[1] + o * f.open[1] + g * across[1], f.base[2] + e * f.dir[2] + o * f.open[2] + g * across[2]];
    const weights = ([e]: P3): BoneWeights => {
      const t = smooth(0.005, 0.045, e);
      return [
        ['head', 1 - t],
        [`ear.${side}`, t],
      ];
    };
    return buildPart((e, o, g) => earSdf(e, o, g), [-0.012, -0.03, -0.05], [EAR_LENGTH + 0.008, 0.03, 0.05], 0.0024, place, weights, ids);
  });

  return { species: 'horse', body: { ...body, regions }, ears, eyes: eyes(), strands: horseStrands() };
}

/** The mane along the crest, falling to the horse's right; the forelock between the ears; the tail from the dock. */
function horseStrands(): CreatureData['strands'] {
  const sdf = shapesSdf(HORSE_SHAPES);
  const ids = HORSE_BONE_IDS;
  const boneIndex = new Map(ids.map((id, i) => [id, i]));
  const dense = new Float32Array(ids.length);
  const weightsAt = (p: P3): BoneWeights => {
    shapeWeights(HORSE_SHAPES, boneIndex, p[0], p[1], p[2], dense);
    const out: BoneWeights = [];
    dense.forEach((w, i) => w > 0.01 && out.push([ids[i]!, w]));
    return out;
  };

  // The mane: roots along the crest, a hand's width at most across it.
  const rand = rng(41);
  const mane: StrandRoot[] = [];
  const segs = MANE_LINE.length - 1;
  for (let i = 0; i < 4200; i++) {
    // From just behind the poll (the forelock covers the poll itself).
    const t = 0.07 + rand() * 0.93;
    const k = Math.min(segs - 1, Math.floor(t * segs));
    const u = t * segs - k;
    const a = MANE_LINE[k]!;
    const b = MANE_LINE[k + 1]!;
    const guess: P3 = [(rand() - 0.5) * 0.03, a[1] + (b[1] - a[1]) * u + 0.02, a[2] + (b[2] - a[2]) * u];
    const root = ontoSurface(sdf, guess);
    const n = surfaceNormal(sdf, root);
    // Longest along the middle of the neck; up off the crest, then over to the right.
    const length = 0.2 + 0.16 * Math.sin(Math.PI * Math.min(1, t * 1.1)) + rand() * 0.06;
    mane.push({ root, dir: normalise([n[0] * 0.4 - 0.85, n[1] * 0.4 + 0.1, n[2] * 0.4]), length, width: 0.8 + rand() * 0.5, weights: weightsAt(root) });
  }

  // The forelock: from the poll between the ears, down the forehead.
  const forelock: StrandRoot[] = [];
  const { U, F } = HEAD_AXES;
  for (let i = 0; i < 520; i++) {
    const guess = headPoint(-0.02 + rand() * 0.09, 0.11, (rand() - 0.5) * 0.07);
    const root = ontoSurface(sdf, guess);
    const dir = normalise([U[0] * 0.95 - F[0] * 0.25 + (rand() - 0.5) * 0.15, U[1] * 0.95 - F[1] * 0.25, U[2] * 0.95 - F[2] * 0.25]);
    forelock.push({ root, dir, length: 0.15 + rand() * 0.07, width: 0.8 + rand() * 0.4, weights: weightsAt(root) });
  }

  // The tail: from the top and sides of the dock, out and back, then falling to below the hocks.
  const tail: StrandRoot[] = [];
  const A: P3 = [0, 1.46, -0.8];
  const B: P3 = [0, 1.3, -0.965];
  const axis = normalise([B[0] - A[0], B[1] - A[1], B[2] - A[2]]);
  // Two directions round the dock: across (x) and the dock's upper side.
  const up = normalise([0, axis[2], -axis[1]]);
  for (let i = 0; i < 3400; i++) {
    const t = Math.pow(rand(), 0.8);
    const ang = (rand() - 0.5) * Math.PI * 1.7;
    const radial: P3 = [Math.sin(ang), up[1] * Math.cos(ang), up[2] * Math.cos(ang)];
    const c: P3 = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
    const root = ontoSurface(sdf, [c[0] + radial[0] * 0.06, c[1] + radial[1] * 0.06, c[2] + radial[2] * 0.06]);
    // Along the dock, back and down: the hair over the top of the dock lies down over it, so
    // the tail falls as one mass, not parted; the hair from its sides fans out, giving it width.
    const side = Math.sin(ang);
    const dir = normalise([side * (0.3 + 0.25 * rand()) + (rand() - 0.5) * 0.18, axis[1] * 0.9 + radial[1] * 0.15, axis[2] * 0.9 + radial[2] * 0.15 - 0.3 - rand() * 0.25]);
    tail.push({ root, dir, length: 0.78 + (1 - t) * 0.18 + rand() * 0.1, width: 0.8 + rand() * 0.5, weights: weightsAt(root) });
  }

  return {
    mane: growStrands(sdf, mane, 10, 0.4, ids),
    forelock: growStrands(sdf, forelock, 7, 0.55, ids, 0.003),
    tail: growStrands(sdf, tail, 14, 0.25, ids, 0.008),
  };
}
