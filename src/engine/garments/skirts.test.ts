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
import { GARMENT_MAP, type SkirtSpec } from '../../data/garments/garments';
import { POSE_PRESET_MAP, presetPoseData } from '../../data/presets/poses';
import { fitCollisionModel, placeCapsules } from '../posing/bodyCollision';
import { buildColliders, extractColliders, gapPosed, poseColliders, skinMatrices, type Colliders } from '../drape/bodyColliders';
import { anchorMatrix, capsuleData } from '../drape/drapeFrames';
import { FULL } from '../drape/softChain';
import { solveCloth } from './clothSolve';
import { buildFitted, landmarks, type FittedBuild, type GarmentBody, type Landmarks } from './fitted';
import { surfaceOf } from './garmentSurface';
import { skirtSheet } from './figureGarments';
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

  it('pleats: a panel of folds facing the front, four columns to a fold, each rising out and turning back under, as deep at the hem', () => {
    const nivi = GARMENT_MAP.get('saree-nivi')!.hanging[0] as SkirtSpec;
    const pleats = nivi.pleats!;
    const { spec } = skirtSheet(nivi, RING, -0.8);
    const { cols, rows, rest } = spec;
    expect(spec.seam).toBe(true);
    const out = Array.from({ length: cols }, (_, c) => Math.hypot(rest[c * 3]!, rest[c * 3 + 2]!) - 0.16);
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
    const ring = Math.hypot(rest[deep * 3]!, rest[deep * 3 + 2]!) - out[deep]!;
    expect(Math.hypot(rest[hem]!, rest[hem + 2]!) - ring * nivi.flare).toBeCloseTo(out[deep]!, 2);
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
];

describe.each(CASES)('the %s on %s', (garment, body, poses) => {
  const def = GARMENT_MAP.get(garment)!;
  const spec = def.hanging[0] as SkirtSpec;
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
  const settle = (pose: string, wind: P3 = [0, 0, 0]) => {
    const s = fit.surface;
    const loop = fit.hemLoops.reduce<number[]>((a, b) => (b.length > a.length ? b : a), []);
    const pelvis = marks('pelvis');
    const ring = loop.map((v): P3 => [s.pos[v * 3]! - pelvis[0], s.pos[v * 3 + 1]! - pelvis[1], s.pos[v * 3 + 2]! - pelvis[2]]);
    const hemY = marks(spec.bottom.from)[1] + (marks(spec.bottom.to)[1] - marks(spec.bottom.from)[1]) * spec.bottom.t - pelvis[1];
    const cloth = skirtSheet(spec, ring, hemY);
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
    const points = solveCloth(req, world, opts);
    return { points, spec: cloth.spec, posed: poseColliders(colliders, skin, capsules), again: () => solveCloth(req, world, opts) };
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
    expect(inside / n).toBeLessThan(0.01);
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

  it.runIf(garment === 'veshti')('keeps the outer layer over the inner one', () => {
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
      // Standing, much of the overlap lies closed; seated, the wrap opens at the front.
      expect(lying, pose).toBeGreaterThan(pose === 'everyday.sitting' ? 8 : pairs.length / 10);
      expect(crossed / lying, pose).toBeLessThan(0.06);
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

  it('is the same every time', () => {
    const { points, again } = settle(poses.includes('everyday.walking') ? 'everyday.walking' : 'everyday.sitting');
    expect(Array.from(again())).toEqual(Array.from(points));
    lab.set({}, [0, 0, 0]);
  });
});
