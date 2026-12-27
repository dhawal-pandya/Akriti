// @vitest-environment node
/**
 * Skirts (Roadmap 2, Phase 13) on the real bodies: a cloth hung round the
 * hips from a fitted yoke, as a welded tube (the lehenga, and the saree with
 * its panel of pressed pleats) or wrapped over itself with its ends free (the
 * veshti). It settles outside the posed body
 * and above the floor in the hard poses, covers the knees when seated, stays
 * on the lap cross-legged (the cloth grips the skin), keeps a wrap's outer
 * layer over its inner one, and is the same every time.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { loadLab, type Lab } from '../../test/rigLab';
import { GARMENT_MAP, type PleatsSpec, type SkirtSpec } from '../../data/garments/garments';
import { POSE_PRESET_MAP, presetPoseData } from '../../data/presets/poses';
import { fitCollisionModel, placeCapsules } from '../posing/bodyCollision';
import { buildColliders, extractColliders, gapPosed, poseColliders, skinMatrices, type Colliders } from '../drape/bodyColliders';
import { anchorMatrix, capsuleData } from '../drape/drapeFrames';
import { FULL } from '../drape/softChain';
import { solveCloth, underCloth } from './clothSolve';
import { buildFitted, landmarks, type FittedBuild, type GarmentBody, type Landmarks } from './fitted';
import { surfaceOf } from './garmentSurface';
import { pleatSheet, skirtSheet, type Legs } from './figureGarments';
import { posedFitted, type FittedShape } from './clothYield';

type P3 = [number, number, number];

/** A ring round the hips (a circle of 0.16 m, 40 points) for the sheet's own tests. */
const RING: P3[] = Array.from({ length: 40 }, (_, k) => {
  const a = (k / 40) * Math.PI * 2;
  return [Math.sin(a) * 0.16, 0, Math.cos(a) * 0.16];
});
const angleOf = (p: ArrayLike<number>, o: number) => (Math.atan2(p[o]!, p[o + 2]!) * 180) / Math.PI;

describe('a skirt’s cloth', () => {
  const veshti = GARMENT_MAP.get('veshti')!.hanging[0] as SkirtSpec;
  const lehenga = GARMENT_MAP.get('lehenga')!.hanging[0] as SkirtSpec;

  it('a tube: once round, welded at the seam, pinned all along the top, falling to a level hem', () => {
    const { spec, pinned } = skirtSheet({ ...lehenga, gathers: undefined }, RING, -0.8);
    expect(spec.seam).toBe(true);
    expect(spec.over).toBeUndefined();
    const { cols, rows, rest } = spec;
    // The last column is the first again.
    for (let r = 0; r < rows; r++) for (let k = 0; k < 3; k++) expect(rest[(r * cols + cols - 1) * 3 + k]!).toBeCloseTo(rest[r * cols * 3 + k]!, 5);
    expect(spec.pins).toEqual(Array.from({ length: cols }, (_, c) => c));
    expect(pinned.length).toBe(cols * 3);
    for (let c = 0; c < cols; c++) expect(rest[((rows - 1) * cols + c) * 3 + 1]!).toBeCloseTo(-0.8, 5);
  });

  it('spaces its columns at the hem, so a full skirt is gathered in at the top', () => {
    const girth = 2 * Math.PI * 0.16;
    const { spec } = skirtSheet(lehenga, RING, -0.8);
    const n = spec.cols - 1;
    expect(n).toBeGreaterThanOrEqual(Math.round((girth * lehenga.flare) / lehenga.spacing));
    // A whole number of folds.
    expect(n % lehenga.gathers!.count).toBe(0);
    // The hem's girth is the top's times the flare (less a little: the folds add to the top's).
    const round = (r: number) => {
      let s = 0;
      for (let c = 0; c < n; c++) {
        const a = (r * spec.cols + c) * 3, b = (r * spec.cols + c + 1) * 3;
        s += Math.hypot(spec.rest[b]! - spec.rest[a]!, spec.rest[b + 2]! - spec.rest[a + 2]!);
      }
      return s;
    };
    expect(round(spec.rows - 1) / round(0)).toBeGreaterThan(lehenga.flare * 0.9);
  });

  it('a skirt that hugs the hips is gathered flat into its band, the gathers opening below it (no shelf at the hips)', () => {
    const depth = lehenga.gathers!.depth;
    expect(lehenga.hugsHips).toBe(true);
    // How far the gathers stand out in a row: its furthest column from the body's axis less its nearest.
    const relief = (s: ReturnType<typeof skirtSheet>, row: number) => {
      const r = Array.from({ length: s.spec.cols }, (_, c) => Math.hypot(s.spec.rest[(row * s.spec.cols + c) * 3]!, s.spec.rest[(row * s.spec.cols + c) * 3 + 2]!));
      return Math.max(...r) - Math.min(...r);
    };
    const hugging = skirtSheet(lehenga, RING, -0.8);
    const below = Math.round((0.25 / 0.8) * (hugging.spec.rows - 1));
    expect(relief(hugging, 0)).toBeLessThan(depth * 0.2);
    expect(relief(hugging, below)).toBeGreaterThan(depth);
    // A skirt that does not hug the hips is gathered full at the top.
    expect(relief(skirtSheet({ ...lehenga, hugsHips: undefined }, RING, -0.8), 0)).toBeGreaterThan(depth * 0.8);
  });

  it('a wrap: once round and on over itself, its outer end at the seam, the layers paired and the outer one further out', () => {
    const girth = 2 * Math.PI * 0.16;
    const { spec } = skirtSheet(veshti, RING, -0.8);
    expect(spec.seam).toBeUndefined();
    const { cols, rows, rest } = spec;
    // The outer end lies at the seam, the inner end the overlap's angle before it (towards the front).
    expect(angleOf(rest, (cols - 1) * 3)).toBeCloseTo(veshti.seam, -1);
    expect(angleOf(rest, 0)).toBeCloseTo(veshti.seam - (veshti.wrap! / girth) * 360, -1);
    // Every point of the outer layer is paired with the one under it, and kept further from the skin.
    const pairs = spec.over!.pairs;
    const outerCols = new Set<number>();
    for (let k = 0; k < pairs.length; k += 2) {
      const o = pairs[k]!, u = pairs[k + 1]!;
      outerCols.add(o % cols);
      expect(Math.floor(o / cols)).toBe(Math.floor(u / cols));
      expect(Math.hypot(rest[o * 3]!, rest[o * 3 + 2]!)).toBeGreaterThan(Math.hypot(rest[u * 3]!, rest[u * 3 + 2]!));
      expect(spec.clear![o]).toBeGreaterThan(0);
      expect(spec.clear![u]).toBe(0);
    }
    expect(outerCols.size / (cols - 1)).toBeCloseTo(veshti.wrap! / (girth + veshti.wrap!), 1);
    expect(pairs.length / 2).toBe(outerCols.size * rows);
  });

  it('pleats: a panel of folds facing the front, four columns to a fold, each rising out and turning back under; pressed flat where tucked in, opening below', () => {
    const nivi = GARMENT_MAP.get('saree-nivi')!.hanging[0] as SkirtSpec;
    const pleats = nivi.pleats!;
    const { spec } = skirtSheet({ ...nivi, pleats: { ...pleats, spread: undefined } }, RING, -0.8);
    const { cols, rows, rest } = spec;
    expect(spec.seam).toBe(true);
    // Each column's fold where the pleats are open (25 cm down), out from the flared girth there.
    const open = Math.round((0.25 / 0.8) * (rows - 1));
    const radius = (row: number, c: number) => Math.hypot(rest[(row * cols + c) * 3]!, rest[(row * cols + c) * 3 + 2]!);
    // Out from the plain cloth round the body there (the panel's folds stand out from it).
    const base = Math.min(...Array.from({ length: cols }, (_, c) => radius(open, c)));
    const out = Array.from({ length: cols }, (_, c) => radius(open, c) - base);
    // At the tuck they lie flat: a fifth of their depth at most.
    const flat = Array.from({ length: cols }, (_, c) => Math.hypot(rest[c * 3]!, rest[c * 3 + 2]!) - 0.16);
    expect(Math.max(...flat)).toBeLessThan(pleats.depth * 0.2);
    expect(Math.max(...flat)).toBeGreaterThan(0.002);
    const folded = out.flatMap((o, c) => (o > 0.002 ? [c] : []));
    // Three of each fold's four columns stand out (the fourth is its inner crease), side by side.
    expect(folded.length).toBe(pleats.count * 3);
    expect(folded.at(-1)! - folded[0]!).toBe(pleats.count * 4 - 2);
    // Centred on the pleats' angle, and as wide as the panel.
    const angles = folded.map((c) => angleOf(rest, c * 3));
    expect(angles.reduce((a, b) => a + b, 0) / angles.length).toBeCloseTo(pleats.angle, -1);
    const span = ((Math.max(...angles) - Math.min(...angles)) * Math.PI) / 180;
    expect(span * 0.16).toBeGreaterThan(pleats.width * 0.75);
    expect(span * 0.16).toBeLessThan(pleats.width * 1.05);
    // Each fold rises to its full depth and drops back at its edge.
    for (let k = 0; k < folded.length; k += 3) {
      const [a, b, c] = [out[folded[k]!]!, out[folded[k + 1]!]!, out[folded[k + 2]!]!];
      expect(a).toBeLessThan(b);
      expect(b).toBeLessThan(c);
      expect(c).toBeCloseTo(pleats.depth, 2);
      expect(out[folded[k + 2]! + 1]!).toBeLessThan(0.002);
    }
    // Pressed pleats keep their depth down to the hem as the cloth flares.
    const deep = folded[2]!;
    const hem = ((rows - 1) * cols + deep) * 3;
    expect(Math.hypot(rest[hem]!, rest[hem + 2]!) - 0.16 * nivi.flare).toBeCloseTo(out[deep]!, 2);
    // A skirt that hugs the hips flares slowly at first: a quarter of the way down, less than a fifth of its flare.
    expect(nivi.hugsHips).toBe(true);
    const quarter = Math.round((rows - 1) / 4);
    expect(Math.min(...Array.from({ length: cols }, (_, c) => radius(quarter, c))) / 0.16 - 1).toBeLessThan((nivi.flare - 1) / 5);
  });

  it('pleats fan out towards the hem, `spread` times as wide there; the cloth beside them makes room and the back stays put', () => {
    const nivi = GARMENT_MAP.get('saree-nivi')!.hanging[0] as SkirtSpec;
    const pleats = nivi.pleats!;
    expect(pleats.spread).toBeGreaterThan(1.5);
    const { spec } = skirtSheet(nivi, RING, -0.8);
    const { cols, rows, rest } = spec;
    const out = Array.from({ length: cols }, (_, c) => Math.hypot(rest[c * 3]!, rest[c * 3 + 2]!) - 0.16);
    const folded = out.flatMap((o, c) => (o > 0.002 ? [c] : []));
    const spanAt = (row: number) => {
      const angles = folded.map((c) => angleOf(rest, (row * cols + c) * 3));
      return Math.max(...angles) - Math.min(...angles);
    };
    expect(spanAt(rows - 1) / spanAt(0)).toBeGreaterThan(pleats.spread! * 0.85);
    expect(spanAt(rows - 1) / spanAt(0)).toBeLessThan(pleats.spread! * 1.1);
    // Fanning out from the waist: half-way down, part of the way open.
    const half = spanAt(Math.round((rows - 1) / 2)) / spanAt(0);
    expect(half).toBeGreaterThan(1.2);
    expect(half).toBeLessThan(spanAt(rows - 1) / spanAt(0));
    // The column at the back hangs straight down.
    const back = Array.from({ length: cols }, (_, c) => c).reduce((b, c) => (Math.abs(Math.abs(angleOf(rest, c * 3)) - 180) < Math.abs(Math.abs(angleOf(rest, b * 3)) - 180) ? c : b), 0);
    expect(Math.abs(Math.abs(angleOf(rest, ((rows - 1) * cols + back) * 3)) - Math.abs(angleOf(rest, back * 3)))).toBeLessThan(2);
    // Without a spread, the panel keeps its width.
    const plain = skirtSheet({ ...nivi, pleats: { ...pleats, spread: undefined } }, RING, -0.8).spec;
    const plainSpan = (row: number) => {
      const angles = folded.map((c) => angleOf(plain.rest, (row * cols + c) * 3));
      return Math.max(...angles) - Math.min(...angles);
    };
    expect(plainSpan(rows - 1)).toBeCloseTo(plainSpan(0), 0);
  });

  it('a hide’s ragged hem: uneven, within its bound, the same every time', () => {
    const tiger = GARMENT_MAP.get('tiger-skin')!.hanging[0] as SkirtSpec;
    const { spec } = skirtSheet(tiger, RING, -0.5);
    const hem = Array.from({ length: spec.cols }, (_, c) => spec.rest[((spec.rows - 1) * spec.cols + c) * 3 + 1]!);
    expect(Math.max(...hem) - Math.min(...hem)).toBeGreaterThan(tiger.ragged!);
    for (const y of hem) expect(Math.abs(y + 0.5)).toBeLessThanOrEqual(tiger.ragged! + 1e-6);
    expect(Array.from(skirtSheet(tiger, RING, -0.5).spec.rest)).toEqual(Array.from(spec.rest));
  });

  it('worn kaccha: the hem goes round each leg, its middle at the front and the back joined under the crotch', () => {
    const dhoti = GARMENT_MAP.get('dhoti-draped')!.hanging.find((h) => h.kind === 'skirt') as SkirtSpec;
    const legs: Legs = {
      hip: [[0.09, -0.02, 0], [-0.09, -0.02, 0]],
      knee: [[0.1, -0.45, 0.01], [-0.1, -0.45, 0.01]],
      ankle: [[0.1, -0.85, -0.02], [-0.1, -0.85, -0.02]],
    };
    const { spec } = skirtSheet(dhoti, RING, -0.6, legs);
    const { cols, rows, rest } = spec;
    expect(spec.base).toBe(true);
    expect(spec.seam).toBe(true);
    // One pair joined: the hem's front middle and back middle, both under the crotch.
    const joins = spec.joins!;
    expect(joins.length).toBe(2);
    const crotch = [0, -0.02 - dhoti.kaccha!.drop, 0];
    const angles: number[] = [];
    for (const i of joins) {
      expect(Math.floor(i / cols)).toBe(rows - 1);
      for (let k = 0; k < 3; k++) expect(rest[i * 3 + k]!).toBeCloseTo(crotch[k]!, 2);
      angles.push(Math.abs(angleOf(rest, (i % cols) * 3)));
    }
    expect(Math.min(...angles)).toBeLessThan(10);
    expect(Math.max(...angles)).toBeGreaterThan(170);
    // Each half round its own leg: the hem at the side, away from the front and back, level and round
    // the leg on that side.
    // Half the waist's radius, times the flare, round the leg's middle at the hem's height.
    const loop = 0.16 * 0.5 * dhoti.flare;
    for (let c = 0; c < cols; c++) {
      const theta = angleOf(rest, c * 3);
      const u = Math.abs(theta) / 180;
      const h = ((rows - 1) * cols + c) * 3;
      if (u < 0.3 || u > 0.7) continue;
      expect(rest[h + 1]!).toBeCloseTo(-0.6, 3);
      const leg = theta > 0 ? 0.1 : -0.1;
      expect(Math.sign(rest[h]!)).toBe(Math.sign(leg));
      expect(Math.hypot(rest[h]! - leg, rest[h + 2]! + 0.00125)).toBeCloseTo(loop, 2);
    }
  });
});

/** The body as the garment builder takes it (at rest). */
function measure(lab: Lab): { marks: Landmarks; body: GarmentBody } {
  lab.set({}, [0, 0, 0]);
  lab.root.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(lab.root.matrixWorld).invert().multiply(lab.body.matrixWorld);
  const joints: GarmentBody['joints'] = {};
  for (const [id, m] of lab.binding.restInRoot) joints[id] = new Vector3().setFromMatrixPosition(m).toArray() as P3;
  const bones: GarmentBody['bones'] = {};
  for (const [id, bone] of lab.binding.bones) bones[id] = lab.body.skeleton.bones.indexOf(bone);
  return { marks: landmarks(joints), body: { surface: surfaceOf(lab.body.geometry, toRoot), joints, bones, unitsPerMetre: 1 } };
}

const HARD = ['basic.relaxed-standing', 'everyday.walking', 'martial.horse-stance', 'everyday.sitting', 'everyday.kneeling', 'yoga.easy-seat'];

const CASES: [string, string, readonly string[]][] = [
  ['veshti', 'ubc-male', HARD],
  ['lehenga', 'ubc-female', HARD],
  ['veshti', 'ubc-female', ['basic.relaxed-standing', 'everyday.sitting']],
  ['lehenga', 'ubc-male', ['basic.relaxed-standing', 'everyday.sitting']],
  ['saree-nivi', 'ubc-female', HARD],
  ['saree-nivi', 'ubc-male', ['basic.relaxed-standing', 'everyday.sitting']],
  ['dhoti-draped', 'ubc-male', [...HARD, 'athletic.lunge']],
  ['tiger-skin', 'ubc-male', ['basic.relaxed-standing', 'martial.horse-stance', 'everyday.sitting', 'yoga.easy-seat']],
  ['valkala', 'ubc-male', HARD],
  ['dhoti-draped', 'ubc-female', ['basic.relaxed-standing', 'martial.horse-stance', 'everyday.sitting']],
];

describe.each(CASES)('the %s on %s', (garment, body, poses) => {
  const def = GARMENT_MAP.get(garment)!;
  const spec = def.hanging.find((h) => h.kind === 'skirt') as SkirtSpec;
  let lab: Lab;
  let colliders: Colliders;
  let model: ReturnType<typeof fitCollisionModel>;
  let fit: FittedBuild;
  let marks: Landmarks;
  let shape: FittedShape;
  beforeAll(async () => {
    lab = await loadLab(body);
    const m = measure(lab);
    marks = m.marks;
    fit = buildFitted(m.body, def.fitted);
    model = fitCollisionModel(lab);
    colliders = buildColliders(extractColliders(lab, `${body}#${garment}`, fit.cover));
    shape = { key: garment, bind: lab.body.bindMatrix.elements.slice(), boneInverses: new Float32Array(lab.body.skeleton.boneInverses.flatMap((b) => b.elements)), pos: fit.surface.pos, skin: fit.skin, bones: fit.surface.bones, weights: fit.surface.weights, morphPos: [] };
  });

  /** Settles the skirt in a pose, its top pinned to the posed yoke's edge as the app pins it. */
  const settle = (pose: string, wind: P3 = [0, 0, 0], record?: Float64Array[]) => {
    const s = fit.surface;
    const loop = fit.hemLoops.reduce<number[]>((a, b) => (b.length > a.length ? b : a), []);
    const pelvis = marks('pelvis');
    const ring = loop.map((v): P3 => [s.pos[v * 3]! - pelvis[0], s.pos[v * 3 + 1]! - pelvis[1], s.pos[v * 3 + 2]! - pelvis[2]]);
    const hemY = marks(spec.bottom.from)[1] + (marks(spec.bottom.to)[1] - marks(spec.bottom.from)[1]) * spec.bottom.t - pelvis[1];
    const joint = (id: string): P3 => {
      const q = marks(id);
      return [q[0] - pelvis[0], q[1] - pelvis[1], q[2] - pelvis[2]];
    };
    const legs: Legs = { hip: [joint('thigh.L'), joint('thigh.R')], knee: [joint('shin.L'), joint('shin.R')], ankle: [joint('foot.L'), joint('foot.R')] };
    const cloth = skirtSheet(spec, ring, hemY, legs);
    lab.set(presetPoseData(POSE_PRESET_MAP.get(pose)!, body).joints, 'ground');
    const skin = skinMatrices(lab);
    const toFigure = anchorMatrix(lab.boneMatrix('pelvis'), lab.binding.restInRoot.get('pelvis')!);
    const toSheet = toFigure.clone().invert();
    const yoke = posedFitted(shape, [], skin);
    const pinned = new Float32Array(cloth.pinned.length);
    const v = new Vector3();
    for (let k = 0; k < cloth.pinned.length / 3; k++) {
      let best = -1;
      let bd = Infinity;
      for (const u of loop) {
        const d = (s.pos[u * 3]! - pelvis[0] - cloth.pinned[k * 3]!) ** 2 + (s.pos[u * 3 + 1]! - pelvis[1] - cloth.pinned[k * 3 + 1]!) ** 2 + (s.pos[u * 3 + 2]! - pelvis[2] - cloth.pinned[k * 3 + 2]!) ** 2;
        if (d < bd) [bd, best] = [d, u];
      }
      v.set(yoke[best * 3]!, yoke[best * 3 + 1]!, yoke[best * 3 + 2]!).applyMatrix4(toSheet);
      pinned.set([v.x + cloth.pinned[k * 3]! - (s.pos[best * 3]! - pelvis[0]), v.y + cloth.pinned[k * 3 + 1]! - (s.pos[best * 3 + 1]! - pelvis[1]), v.z + cloth.pinned[k * 3 + 2]! - (s.pos[best * 3 + 2]! - pelvis[2])], k * 3);
    }
    const bone = lab.body.skeleton.bones.indexOf(lab.binding.bones.get('pelvis')!);
    const capsules = capsuleData(placeCapsules(model, (_g, id) => (lab.binding.bones.has(id) ? lab.boneMatrix(id) : null)));
    const world = { colliders, skin, capsules, floor: [0, 0, 0] as P3 };
    const req = { id: garment, toFigure: toFigure.elements.slice(), bone, spec: cloth.spec, pinned };
    const opts = { gravity: [0, -1, 0] as P3, wind, ...FULL, full: true };
    const points = solveCloth(req, world, opts, record);
    return { points, spec: cloth.spec, posed: poseColliders(colliders, skin, capsules), world, opts, toFigure, bone, again: () => solveCloth(req, world, opts) };
  };
  const J = (id: string) => new Vector3().setFromMatrixPosition(lab.boneMatrix(id));

  it.each(poses)('settles outside the body and above the floor, clear between its points too: %s', (pose) => {
    const { points, spec: cloth, posed } = settle(pose);
    const n = points.length / 3;
    let inside = 0;
    for (let i = 0; i < n; i++) {
      expect(points[i * 3 + 1]!).toBeGreaterThan(-0.001);
      if (gapPosed(posed, points[i * 3]!, points[i * 3 + 1]!, points[i * 3 + 2]!) < -0.004) inside++;
    }
    // Worn kaccha and cross-legged, the cloth passed between the legs is caught where they press together.
    expect(inside / n).toBeLessThan(spec.kaccha && pose === 'yoga.easy-seat' ? 0.015 : 0.01);
    // Between neighbouring points (where a knee would show through taut cloth).
    let through = 0;
    let spans = 0;
    for (let r = 0; r < cloth.rows; r++)
      for (let c = 0; c + 1 < cloth.cols; c++) {
        const a = (r * cloth.cols + c) * 3, b = a + 3;
        spans++;
        if (gapPosed(posed, (points[a]! + points[b]!) / 2, (points[a + 1]! + points[b + 1]!) / 2, (points[a + 2]! + points[b + 2]!) / 2) < -0.004) through++;
      }
    // Cross-legged, cloth caught where the legs press on each other and on the floor stays there (buried, as cloth is).
    expect(through / spans).toBeLessThan(pose === 'yoga.easy-seat' ? 0.04 : 0.01);
    lab.set({}, [0, 0, 0]);
  });

  it.runIf(poses.includes('yoga.easy-seat'))('stays on the lap cross-legged: cloth lies over both thighs', () => {
    const { points } = settle('yoga.easy-seat');
    for (const side of ['L', 'R']) {
      const T = J(`thigh.${side}`), K = J(`shin.${side}`);
      const ax = K.clone().sub(T);
      let over = 0;
      const p = new Vector3();
      for (let i = 0; i < points.length; i += 3) {
        p.set(points[i]!, points[i + 1]!, points[i + 2]!);
        const t = p.clone().sub(T).dot(ax) / ax.lengthSq();
        if (t < 0.3 || t > 1) continue;
        const d = p.clone().sub(T.clone().addScaledVector(ax, t));
        if (d.length() < 0.2 && d.y > 0.03) over++;
      }
      expect(over, `cloth over the ${side} thigh`).toBeGreaterThan(10);
    }
    lab.set({}, [0, 0, 0]);
  });

  it.runIf(!!spec.wrap)('keeps the outer layer over the inner one', () => {
    /** The cloth's normal at a point, from its neighbours in the grid. */
    const normal = (q: ArrayLike<number>, cols: number, rows: number, i: number) => {
      const c = i % cols, r = (i - c) / cols;
      const at = (cc: number, rr: number) => new Vector3(q[(rr * cols + cc) * 3]!, q[(rr * cols + cc) * 3 + 1]!, q[(rr * cols + cc) * 3 + 2]!);
      const across = at(Math.min(cols - 1, c + 1), r).sub(at(Math.max(0, c - 1), r));
      const down = at(c, Math.min(rows - 1, r + 1)).sub(at(c, Math.max(0, r - 1)));
      return across.cross(down).normalize();
    };
    for (const pose of ['basic.relaxed-standing', 'everyday.sitting']) {
      const { points, spec: cloth } = settle(pose);
      const { pairs } = cloth.over!;
      let crossed = 0;
      let lying = 0;
      for (let k = 0; k < pairs.length; k += 2) {
        const o = pairs[k]!, u = pairs[k + 1]!;
        // The top row is pinned to the waistband, both layers tucked in together there.
        if (o < cloth.cols) continue;
        const offset = (q: ArrayLike<number>) => new Vector3(q[o * 3]! - q[u * 3]!, q[o * 3 + 1]! - q[u * 3 + 1]!, q[o * 3 + 2]! - q[u * 3 + 2]!);
        // Outward: the side of the cloth under it that the outer layer was on at rest (the grid's own
        // sense of its faces, which turns with the cloth).
        const side = Math.sign(offset(cloth.rest).dot(normal(cloth.rest, cloth.cols, cloth.rows, u)));
        const n = normal(points, cloth.cols, cloth.rows, u).multiplyScalar(side);
        const d = offset(points);
        const depth = d.dot(n);
        // Only where one lies right over the other (not slid apart; further along a curve, as over a
        // knee, the tangent plane is no measure).
        if (d.clone().addScaledVector(n, -depth).length() > 0.02) continue;
        lying++;
        if (depth < -0.002) crossed++;
      }
      // Standing, much of the overlap lies closed; seated, the wrap opens at the front (more so for a
      // wrap to the knee, the tiger skin's or the bark cloth's, than for the veshti to the ankles).
      const long = garment === 'veshti';
      expect(lying, pose).toBeGreaterThan(pose === 'everyday.sitting' ? (long ? 8 : 3) : pairs.length / 10);
      expect(crossed / lying, pose).toBeLessThan(long ? 0.06 : 0.08);
    }
    lab.set({}, [0, 0, 0]);
  });

  it.runIf(poses.includes('everyday.walking'))('leans with the wind: the hem goes downwind, the cloth clear of the body', () => {
    const hemX = (q: ArrayLike<number>, cloth: { cols: number; rows: number }) => {
      let x = 0;
      for (let c = 0; c < cloth.cols; c++) x += q[((cloth.rows - 1) * cloth.cols + c) * 3]!;
      return x / cloth.cols;
    };
    const still = settle('basic.relaxed-standing');
    const blown = settle('basic.relaxed-standing', [0.6, 0, 0]);
    expect(hemX(blown.points, blown.spec) - hemX(still.points, still.spec)).toBeGreaterThan(0.03);
    let inside = 0;
    for (let i = 0; i < blown.points.length; i += 3) if (gapPosed(blown.posed, blown.points[i]!, blown.points[i + 1]!, blown.points[i + 2]!) < -0.004) inside++;
    expect(inside / (blown.points.length / 3)).toBeLessThan(0.01);
    lab.set({}, [0, 0, 0]);
  });

  it.runIf(spec.kaccha && poses.includes('martial.horse-stance'))('worn kaccha, spans between the legs in a wide stance (no V at the crotch)', () => {
    const { points } = settle('martial.horse-stance');
    const [kl, kr, hl, hr] = ['shin.L', 'shin.R', 'thigh.L', 'thigh.R'].map(J);
    const crotch = (hl!.y + hr!.y) / 2 - 0.08;
    const knees = (kl!.y + kr!.y) / 2;
    // Cloth between the knees, below the crotch: none there if each leg were wrapped on its own.
    let between = 0;
    for (let i = 0; i < points.length; i += 3) {
      const x = points[i]!, y = points[i + 1]!;
      if (x > Math.min(kl!.x, kr!.x) + 0.08 && x < Math.max(kl!.x, kr!.x) - 0.08 && y < crotch && y > knees) between++;
    }
    expect(between).toBeGreaterThan(40);
    lab.set({}, [0, 0, 0]);
  });

  it.runIf(garment === 'dhoti-draped')('the pleat fan lies over it, not under it', () => {
    const stages: Float64Array[] = [];
    const skirt = settle('martial.horse-stance', [0, 0, 0], stages);
    const fanSpec = def.hanging.find((h) => h.kind === 'pleats') as PleatsSpec;
    const s = fit.surface;
    const pelvis = marks('pelvis');
    let front = -1;
    for (const v of fit.topLoop) if (Math.abs(s.pos[v * 3]! - pelvis[0]) < 0.03 && (front < 0 || s.pos[v * 3 + 2]! > s.pos[front * 3 + 2]!)) front = v;
    const bottomY = marks(fanSpec.bottom.from)[1] + (marks(fanSpec.bottom.to)[1] - marks(fanSpec.bottom.from)[1]) * fanSpec.bottom.t;
    const top: P3 = [s.pos[front * 3]! - pelvis[0], s.pos[front * 3 + 1]! - 0.012 - pelvis[1], s.pos[front * 3 + 2]! + 0.004 - pelvis[2]];
    const fan = pleatSheet(fanSpec, top, Math.max(0.1, s.pos[front * 3 + 1]! - 0.012 - bottomY));
    const req = { id: 'fan', toFigure: skirt.toFigure.elements.slice(), bone: skirt.bone, spec: fan.spec, pinned: fan.pinned };
    const behind = (under: boolean) => {
      const points = solveCloth(req, under ? { ...skirt.world, under: [{ spec: skirt.spec, stages }] } : skirt.world, skirt.opts);
      const u = underCloth(skirt.spec, skirt.points);
      let lying = 0;
      let back = 0;
      for (let i = 0; i < points.length / 3; i++) {
        let best = -1;
        let bd = 0.05 ** 2;
        for (let j = 0; j < u.points.length / 3; j++) {
          const d = (points[i * 3]! - u.points[j * 3]!) ** 2 + (points[i * 3 + 1]! - u.points[j * 3 + 1]!) ** 2 + (points[i * 3 + 2]! - u.points[j * 3 + 2]!) ** 2;
          if (d < bd) [bd, best] = [d, j];
        }
        if (best < 0) continue;
        const e = [0, 1, 2].map((k) => points[i * 3 + k]! - u.points[best * 3 + k]!);
        const out = e[0]! * u.normals[best * 3]! + e[1]! * u.normals[best * 3 + 1]! + e[2]! * u.normals[best * 3 + 2]!;
        if (Math.hypot(e[0]! - u.normals[best * 3]! * out, e[1]! - u.normals[best * 3 + 1]! * out, e[2]! - u.normals[best * 3 + 2]! * out) > 0.02) continue;
        lying++;
        if (out < -0.002) back++;
      }
      return { lying, back };
    };
    const over = behind(true);
    // The fan lies on the dhoti's front, all of it in front.
    expect(over.lying).toBeGreaterThan(30);
    expect(over.back / over.lying).toBeLessThan(0.03);
    // Solved alone, it hangs through the dhoti: the check bites.
    const alone = behind(false);
    expect(alone.back / Math.max(1, alone.lying)).toBeGreaterThan(0.2);
    lab.set({}, [0, 0, 0]);
  });

  it('is the same every time', () => {
    const { points, again } = settle(poses.includes('everyday.walking') ? 'everyday.walking' : 'everyday.sitting');
    expect(Array.from(again())).toEqual(Array.from(points));
    lab.set({}, [0, 0, 0]);
  });
});
