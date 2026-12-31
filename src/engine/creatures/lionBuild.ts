import { capsule } from '../geometry/sdfMesh';
import { rng } from '../drape/hairGuides';
import { buildPart, buildSkin, growStrands, normalise, ontoSurface, shapesSdf, shapeWeights, surfaceNormal, type CreatureData, type MeshData, type StrandRoot } from './creatureBuild';
import { REGIONS, type BoneWeights, type P3 } from './creatureRig';
import { LION_BOUNDS, LION_FANGS, LION_SHAPES, lionEarSdf, lionEyes } from './lion';
import { LION_BONES, LION_EAR_LENGTH, LION_HEAD as H, LION_TAIL, lionEarFrame } from './lionRig';
import { smoothstep as smooth } from './shapeKit';

/**
 * The lion's arrays (Phase 14): its skin and the regions painted on it (a
 * paler belly and inner legs, the white muzzle and chin, the dark nose, lips
 * and paw pads, the tail's tip), its ears and fangs, its amber eyes, and its
 * hair: the mane (dark, over the neck, shoulders and chest), the ruff (light,
 * framing the face) and the tail's tuft. The same every time (fixed seeds).
 */

export const LION_BONE_IDS = LION_BONES.map((b) => b.id);

/** A thin part along a line (a fang), meshed in its own frame. */
function spike(root: P3, tip: P3, r0: number, r1: number, bone: string, ids: readonly string[]): MeshData {
  const dir = normalise([tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]]);
  const len = Math.hypot(tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]);
  const a = normalise(Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [dir[2], 0, -dir[0]]);
  const b: P3 = [dir[1] * a[2] - dir[2] * a[1], dir[2] * a[0] - dir[0] * a[2], dir[0] * a[1] - dir[1] * a[0]];
  const place = ([e, f, g]: P3): P3 => [root[0] + e * dir[0] + f * a[0] + g * b[0], root[1] + e * dir[1] + f * a[1] + g * b[1], root[2] + e * dir[2] + f * a[2] + g * b[2]];
  return buildPart((e, f, g) => capsule(e, f, g, [0, 0, 0], [len, 0, 0], r0, r1), [-r0 - 0.004, -r0 - 0.004, -r0 - 0.004], [len + 0.004, r0 + 0.004, r0 + 0.004], 0.0012, place, () => [[bone, 1]], ids);
}

/** The lion's arrays; `cell` sets the skin's detail (m). */
/** How far forward the hair comes over the crown, along the head (0 is level with the ears; the brows are at 0.2). */
const LION_CROWN_FRONT = 0.14;

export function lionData(cell = 0.0085): CreatureData {
  const ids = LION_BONE_IDS;
  const nb = ids.length;
  const skin = buildSkin(LION_SHAPES, ids, { min: LION_BOUNDS.min, max: LION_BOUNDS.max, cell, smooth: 5 });
  const count = skin.position.length / 3;
  const regions = new Float32Array(count * REGIONS);
  const onHead = (v: number) => skin.dense[v * nb + ids.indexOf('head')]! + skin.dense[v * nb + ids.indexOf('jaw')]!;
  const tip = ['tail4'].map((id) => ids.indexOf(id));
  for (let v = 0; v < count; v++) {
    const x = skin.position[v * 3]!;
    const y = skin.position[v * 3 + 1]!;
    const z = skin.position[v * 3 + 2]!;
    const [a, b, c] = H.local(x, y, z);
    const head = onHead(v);
    const r = v * REGIONS;
    // Paler under the belly and chest, and down the inside of the legs.
    const belly = smooth(0.78, 0.62, y) * smooth(0.4, 0.5, y) * smooth(-0.66, -0.5, z) * smooth(0.6, 0.45, z) * smooth(0.15, 0.1, Math.abs(x));
    const tail = ['tail1', 'tail2', 'tail3', 'tail4'].reduce((s, id) => s + skin.dense[v * nb + ids.indexOf(id)]!, 0);
    const inner = smooth(0.11, 0.07, Math.abs(x)) * smooth(0.7, 0.55, y) * (1 - head) * (1 - Math.min(1, tail));
    regions[r] = Math.max(belly, inner);
    // The pads under the paws.
    regions[r + 1] = smooth(0.016, 0.004, y);
    // The white muzzle: the whisker pads, the upper lip and the chin.
    // A pale patch under each eye, as a lion has.
    const underEye = smooth(0.026, 0.012, Math.hypot(a - 0.22, (b - 0.014) * 1.4, Math.abs(c) - 0.076));
    regions[r + 2] = head * Math.max(smooth(0.25, 0.31, a) * smooth(-0.03, -0.065, b), smooth(0.22, 0.28, a) * smooth(-0.1, -0.13, b), 0.8 * underEye);
    // Dark: the nose leather, the line of the lips, the inside of the mouth.
    // The nose leather: on the nose's front, a shield wide at the top, narrowing down to the lip.
    const noseHalf = 0.014 + 0.62 * Math.max(0, b + 0.03);
    const nose = smooth(0.37, 0.385, a) * smooth(-0.045, -0.03, b) * smooth(0.032, 0.02, b) * smooth(noseHalf + 0.004, noseHalf - 0.004, Math.abs(c));
    const lips = smooth(0.17, 0.22, a) * smooth(0.011, 0.004, Math.abs(b + 0.126)) * smooth(0.095, 0.075, Math.abs(c));
    // The dark rim round each eye, drawn out a little at the front corner toward the nose.
    const rim = smooth(0.006, 0.002, Math.abs(Math.hypot((a - 0.214) * 0.5, (b - 0.042) * 1.0, (Math.abs(c) - 0.075) * 0.55) - 0.0145));
    regions[r + 3] = head * Math.max(nose, lips, rim);
    // Inside the mouth (the walls of its cut, seen when the jaw opens).
    regions[r + 5] = head * smooth(0.16, 0.2, a) * smooth(0.0065, 0.002, Math.abs(b + 0.126)) * smooth(0.08, 0.06, Math.abs(c));
    // The tail's tip, under its tuft.
    regions[r + 4] = Math.min(1, tip.reduce((s, i) => s + skin.dense[v * nb + i]!, 0) * smooth(0.3, 0.2, y) * 1.4);
    // Under the crown's hair the skin takes the hair's colour, so it doesn't show between the locks.
    // The bridge of the nose, from the forehead to the nose leather, a shade darker and redder too.
    const bridge = smooth(0.1, 0.16, a) * smooth(0.39, 0.36, a) * smooth(-0.005, 0.02, b) * smooth(0.04, 0.02, Math.abs(c));
    regions[r + 6] = head * Math.max(smooth(0.02, 0.05, b) * smooth(LION_CROWN_FRONT + 0.01, LION_CROWN_FRONT - 0.03, a + 0.45 * Math.abs(c)), 0.45 * bridge);
  }
  const { dense: _dense, ...body } = skin;

  const ears = [1, -1].map((s) => {
    const sideId = s > 0 ? 'L' : 'R';
    const f = lionEarFrame(s);
    const across = normalise([f.dir[1] * f.open[2] - f.dir[2] * f.open[1], f.dir[2] * f.open[0] - f.dir[0] * f.open[2], f.dir[0] * f.open[1] - f.dir[1] * f.open[0]]);
    const place = ([e, o, g]: P3): P3 => [f.base[0] + e * f.dir[0] + o * f.open[0] + g * across[0], f.base[1] + e * f.dir[1] + o * f.open[1] + g * across[1], f.base[2] + e * f.dir[2] + o * f.open[2] + g * across[2]];
    const weights = ([e]: P3): BoneWeights => {
      const t = smooth(0.004, 0.03, e);
      return [
        ['head', 1 - t],
        [`ear.${sideId}`, t],
      ];
    };
    return { ...buildPart(lionEarSdf, [-0.012, -0.03, -0.05], [LION_EAR_LENGTH + 0.008, 0.03, 0.05], 0.0022, place, weights, ids), kind: 'ear' as const };
  });
  const fangs = LION_FANGS.map((f) => ({ ...spike(f.root, f.tip, 0.0075, 0.0018, f.bone, ids), kind: 'tusk' as const }));

  return { species: 'lion', body: { ...body, regions }, parts: [...ears, ...fangs], eyes: lionEyes(), strands: lionStrands() };
}

/** The mane over the neck, shoulders and chest; the ruff round the face and the crown's hair; the tuft at the tail's tip; the whiskers. */
function lionStrands(): CreatureData['strands'] {
  const sdf = shapesSdf(LION_SHAPES);
  const ids = LION_BONE_IDS;
  const boneIndex = new Map(ids.map((id, i) => [id, i]));
  const dense = new Float32Array(ids.length);
  const weightsAt = (p: P3): BoneWeights => {
    shapeWeights(LION_SHAPES, boneIndex, p[0], p[1], p[2], dense);
    const out: BoneWeights = [];
    dense.forEach((w, i) => w > 0.01 && out.push([ids[i]!, w]));
    return out;
  };
  const rand = rng(57);
  /** A lock's own turn: the same for every hair rooted in one small cell of skin. */
  const lockTurn = (p: P3): P3 => {
    const q = p.map((v) => Math.floor(v / 0.035));
    const h = (k: number) => {
      let n = (q[0]! * 374761393 + q[1]! * 668265263 + q[2]! * 1274126177 + k * 1442695041) | 0;
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296 - 0.5;
    };
    return [h(1), h(2), h(3)];
  };
  /** A point on the skin in a box, kept if `keep` says so. */
  const sample = (min: P3, max: P3, keep: (p: P3) => boolean, tries = 40): P3 | null => {
    for (let t = 0; t < tries; t++) {
      const guess: P3 = [min[0] + rand() * (max[0] - min[0]), min[1] + rand() * (max[1] - min[1]), min[2] + rand() * (max[2] - min[2])];
      const p = ontoSurface(sdf, guess);
      if (Math.abs(sdf(...p)) < 0.004 && keep(p)) return p;
    }
    return null;
  };

  // The mane: behind the face and ears, all round the neck, to the shoulders and down the chest between the forelegs.
  const inMane = (p: P3) => {
    const [a, b] = H.local(...p);
    if (a > 0.07) return false;
    // On the crown, the mane starts behind the ears; in front of them the crown has its own, lighter hair.
    if (b > 0.03 && a > -0.03) return false;
    if (p[2] < 0.24) return false;
    // The chest's long hair stops above the elbows.
    if (p[1] < 0.58) return false;
    if (Math.abs(p[0]) > 0.15 && p[1] < 0.82 && p[2] < 0.5) return false;
    return true;
  };
  const mane: StrandRoot[] = [];
  for (let i = 0; i < 9000; i++) {
    const p = sample([-0.3, 0.55, 0.2], [0.3, 1.48, 0.98], inMane);
    if (!p) continue;
    const n = surfaceNormal(sdf, p);
    const [a, b] = H.local(...p);
    // Fullest round the neck and over the chest; shorter on the crown and toward the shoulders. Over the
    // forehead it is a short fringe, lengthening back to the ears.
    const chest = smooth(0.95, 0.72, p[1]) * smooth(0.32, 0.45, p[2]);
    const length = 0.13 + 0.09 * smooth(0.24, 0.5, p[2]) + 0.06 * chest - 0.05 * smooth(-0.06, 0.06, a) + rand() * 0.06;
    // Out from the skin, back and down, in locks: the hairs of a lock (a few centimetres across) go one way together.
    const lock = lockTurn(p);
    // On the crown the hair lies back over the head instead of standing up.
    const crown = smooth(0.0, 0.07, b) * smooth(-0.2, -0.05, a);
    const dir = normalise([
      n[0] * (0.8 - 0.5 * crown) + lock[0] * 0.45 + (rand() - 0.5) * 0.08 - H.U[0] * crown,
      n[1] * (0.6 - 0.4 * crown) - 0.2 + lock[1] * 0.45 + (rand() - 0.5) * 0.08 - H.U[1] * crown,
      n[2] * (0.6 - 0.4 * crown) - 0.45 + lock[2] * 0.45 + (rand() - 0.5) * 0.08 - H.U[2] * crown,
    ]);
    mane.push({ root: p, dir, length, width: 0.9 + rand() * 0.7, weights: weightsAt(p) });
  }

  // The ruff: a lighter frame round the face, from the cheeks behind the eyes and under the jaw (the crown has its own hair, below).
  const inRuff = (p: P3) => {
    const [a, b, c] = H.local(...p);
    return a > -0.01 && a < 0.085 && b < 0.05 && (Math.abs(c) > 0.095 || b < -0.11);
  };
  const ruff: StrandRoot[] = [];
  for (let i = 0; i < 3200; i++) {
    const p = sample([-0.24, 0.88, 0.62], [0.24, 1.42, 1.12], inRuff);
    if (!p) continue;
    const n = surfaceNormal(sdf, p);
    const [a] = H.local(...p);
    const length = 0.08 + 0.07 * smooth(0.12, 0.0, a) + rand() * 0.04;
    // Out and back from the face, framing it.
    const dir = normalise([n[0] - H.U[0] * 0.6 + (rand() - 0.5) * 0.3, n[1] - H.U[1] * 0.6 - 0.05 + (rand() - 0.5) * 0.3, n[2] - H.U[2] * 0.6]);
    ruff.push({ root: p, dir, length, width: 0.8 + rand() * 0.5, weights: weightsAt(p) });
  }

  // The crown: from just above the brows back to the ears, its front edge curving back at the sides, a thick
  // short fringe lengthening toward the mane. It lifts off the skull and lies back, so the head's top is the
  // hair's, as a grown male's is; the ears are set in it.
  const inCrown = (p: P3) => {
    const [a, b, c] = H.local(...p);
    return b > 0.03 && a > -0.05 && a < LION_CROWN_FRONT - 0.45 * Math.abs(c);
  };
  for (let i = 0; i < 3600; i++) {
    const p = sample([-0.2, 1.12, 0.82], [0.2, 1.42, 1.12], inCrown);
    if (!p) continue;
    const n = surfaceNormal(sdf, p);
    const [a, , c] = H.local(...p);
    const back = smooth(LION_CROWN_FRONT, -0.05, a + 0.45 * Math.abs(c));
    const length = 0.05 + 0.09 * back + rand() * 0.035;
    const lock = lockTurn(p);
    const lift = 0.75 - 0.25 * back;
    const dir = normalise([
      n[0] * lift - H.U[0] + lock[0] * 0.4 + (rand() - 0.5) * 0.1,
      n[1] * lift - H.U[1] + lock[1] * 0.4 + (rand() - 0.5) * 0.1,
      n[2] * lift - H.U[2] + lock[2] * 0.4 + (rand() - 0.5) * 0.1,
    ]);
    ruff.push({ root: p, dir, length, width: 0.9 + rand() * 0.6, weights: weightsAt(p) });
  }

  // The tuft at the tail's tip.
  const end = LION_TAIL[LION_TAIL.length - 1]!;
  const before = LION_TAIL[LION_TAIL.length - 2]!;
  const along = normalise([end[0] - before[0], end[1] - before[1], end[2] - before[2]]);
  const tuft: StrandRoot[] = [];
  for (let i = 0; i < 700; i++) {
    const t = 0.55 + rand() * 0.45;
    const guess: P3 = [before[0] + (end[0] - before[0]) * t + (rand() - 0.5) * 0.04, before[1] + (end[1] - before[1]) * t, before[2] + (end[2] - before[2]) * t + (rand() - 0.5) * 0.04];
    const p = ontoSurface(sdf, guess);
    const n = surfaceNormal(sdf, p);
    tuft.push({ root: p, dir: normalise([along[0] * 0.7 + n[0] * 0.5, along[1] * 0.7 + n[1] * 0.5, along[2] * 0.7 + n[2] * 0.5]), length: 0.1 + rand() * 0.07, width: 0.9 + rand() * 0.5, weights: weightsAt(p) });
  }

  // The whiskers: rows on each whisker pad, long and white, out to the side and back, a little down.
  const whiskers: StrandRoot[] = [];
  for (const side of [1, -1]) {
    for (let row = 0; row < 5; row++) {
      for (let k = 0; k < 6; k++) {
        const guess = H.point(0.315 + k * 0.011 + rand() * 0.004, -0.062 - row * 0.009 - rand() * 0.003, 0.09 * side);
        const p = ontoSurface(sdf, guess);
        const n = surfaceNormal(sdf, p);
        const dir = normalise([n[0] - H.U[0] * 0.7 + (rand() - 0.5) * 0.2, n[1] - H.U[1] * 0.7 - 0.12 - row * 0.05, n[2] - H.U[2] * 0.7 + (rand() - 0.5) * 0.2]);
        whiskers.push({ root: p, dir, length: 0.06 + 0.05 * (1 - row / 4) * rand() + 0.03 * (1 - k / 5), width: 0.7 + rand() * 0.3, weights: weightsAt(p) });
      }
    }
  }

  // A guard: the sampler found the skin it was looking for.
  if (mane.length < 1000 || ruff.length < 300) throw new Error(`The lion's mane came out thin (${mane.length}, ${ruff.length})`);

  return {
    mane: growStrands(sdf, mane, 9, 0.6, ids, 0.008),
    ruff: growStrands(sdf, ruff, 7, 0.8, ids, 0.006),
    tuft: growStrands(sdf, tuft, 6, 0.4, ids, 0.004),
    whiskers: growStrands(sdf, whiskers, 5, 0.95, ids, 0.002),
  };
}
