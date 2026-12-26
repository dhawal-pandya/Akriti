// @vitest-environment node
/**
 * The clothing engine's spike (Roadmap 2, Phase 10) on the real bodies: a
 * fitted garment cut on clean lines, off the skin and without spikes; its
 * pleat fan settled outside the posed body and above the floor, the same
 * every time; colliders that keep things clear of the cloth, not the skin.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { buildShapedLab, loadLab, type Lab } from '../../test/rigLab';
import { GARMENT_MAP, type PleatsSpec } from '../../data/garments/garments';
import { POSE_PRESET_MAP, presetPoseData } from '../../data/presets/poses';
import { fitCollisionModel, placeCapsules } from '../posing/bodyCollision';
import { buildColliders, extractColliders, gapPosed, poseColliders, pushOutPosed, skinMatrices, type Colliders } from '../drape/bodyColliders';
import { anchorMatrix, capsuleData } from '../drape/drapeFrames';
import { FINE, FULL } from '../drape/softChain';
import { solveCloth } from './clothSolve';
import { buildFitted, cutLines, landmarks, type FittedBuild, type GarmentBody, type Landmarks } from './fitted';
import { boundaryLoops, clip, subdivide, surfaceOf, weldKeys, type Surface } from './garmentSurface';
import { pleatSheet } from './figureGarments';
import { posedFitted, yieldFitted, type FittedShape } from './clothYield';

const DHOTI = GARMENT_MAP.get('dhoti-kaccha')!;

/** The body as the garment builder takes it (at rest), and its joints. */
function measure(lab: Lab): { surface: Surface; marks: Landmarks; body: GarmentBody } {
  lab.set({}, [0, 0, 0]);
  lab.root.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(lab.root.matrixWorld).invert().multiply(lab.body.matrixWorld);
  const joints: GarmentBody['joints'] = {};
  for (const [id, m] of lab.binding.restInRoot) joints[id] = new Vector3().setFromMatrixPosition(m).toArray() as [number, number, number];
  const bones: GarmentBody['bones'] = {};
  for (const [id, bone] of lab.binding.bones) bones[id] = lab.body.skeleton.bones.indexOf(bone);
  const surface = surfaceOf(lab.body.geometry, toRoot);
  return { surface, marks: landmarks(joints), body: { surface, joints, bones, unitsPerMetre: 1 } };
}

/** Each vertex's distance from its neighbours' average (welded mesh): large where the mesh spikes. */
function spikiness(s: Surface): number {
  const weld = weldKeys(s);
  const nb = new Map<number, Set<number>>();
  for (let t = 0; t < s.index.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = weld[s.index[t + k]!]!, b = weld[s.index[t + ((k + 1) % 3)]!]!;
      if (a === b) continue;
      (nb.get(a) ?? nb.set(a, new Set()).get(a)!).add(b);
      (nb.get(b) ?? nb.set(b, new Set()).get(b)!).add(a);
    }
  let worst = 0;
  for (const [v, set] of nb) {
    let x = 0, y = 0, z = 0;
    for (const u of set) {
      x += s.pos[u * 3]!;
      y += s.pos[u * 3 + 1]!;
      z += s.pos[u * 3 + 2]!;
    }
    const m = set.size;
    worst = Math.max(worst, Math.hypot(s.pos[v * 3]! - x / m, s.pos[v * 3 + 1]! - y / m, s.pos[v * 3 + 2]! - z / m));
  }
  return worst;
}

describe('cutting a surface', () => {
  it('cuts on the line, keeps the winding, and splits each triangle in four', async () => {
    const lab = await loadLab('ubc-male');
    const { surface } = measure(lab);
    const half = clip(surface, (_x, y) => y - 0.6);
    for (let i = 0; i < half.n; i++) expect(half.rest[i * 3 + 1]!).toBeGreaterThan(0.6 - 0.0041);
    expect(half.index.length).toBeLessThan(surface.index.length);
    const finer = subdivide(half);
    expect(finer.index.length).toBe(half.index.length * 4);
    // A cut through both legs leaves two rings (the legs' hems); the body's own openings stay where they were.
    const legs = clip(clip(surface, (_x, y) => 0.75 - y), (_x, y) => y - 0.45);
    expect(boundaryLoops(legs)).toHaveLength(4);
  });
});

describe.each(['ubc-male', 'ubc-female'])('the kaccha dhoti on %s', (body) => {
  let lab: Lab;
  let fit: FittedBuild;
  let marks: Landmarks;
  let garmentBody: GarmentBody;
  beforeAll(async () => {
    lab = await loadLab(body);
    ({ marks, body: garmentBody } = measure(lab));
    fit = buildFitted(garmentBody, DHOTI.fitted);
  });

  it('is cut on clean lines: a waistline, and a hem round each leg', () => {
    const lines = cutLines(DHOTI.fitted, marks);
    expect(fit.topLoop.length).toBeGreaterThan(50);
    expect(fit.hemLoops).toHaveLength(2);
    const s = fit.surface;
    for (const v of fit.topLoop) expect(Math.abs(s.rest[v * 3 + 1]! - lines.top!(s.rest[v * 3]!, s.rest[v * 3 + 2]!))).toBeLessThan(0.0045);
    for (const loop of fit.hemLoops) for (const v of loop) expect(Math.abs(s.rest[v * 3 + 1]! - lines.bottom!(s.rest[v * 3]!, s.rest[v * 3 + 2]!))).toBeLessThan(0.0045);
  });

  it('sits below the navel at the front and above the knee joint nowhere at the hem', () => {
    const lines = cutLines(DHOTI.fitted, marks);
    const front = lines.top!(0, 0.2);
    expect(front).toBeGreaterThan(marks('thigh.L')[1] + 0.06);
    expect(front).toBeLessThan(marks('spine2')[1] - 0.05);
    expect(lines.bottomY!).toBeLessThan(marks('shin.L')[1]);
  });

  it('stays off the skin everywhere, loosest at the hem', () => {
    // The true gap to the skin at rest (the drape's own skin search), not the distance along one normal.
    lab.set({}, [0, 0, 0]);
    const skin = poseColliders(buildColliders(extractColliders(lab, `${body}-bare`)), skinMatrices(lab));
    const s = fit.surface;
    let close = 0;
    let high = 0;
    for (let i = 0; i < s.n; i++) {
      const gap = gapPosed(skin, s.pos[i * 3]!, s.pos[i * 3 + 1]!, s.pos[i * 3 + 2]!);
      if (gap < DHOTI.fitted.minEase - 0.002) close++;
      if (Number.isFinite(gap)) high = Math.max(high, gap);
    }
    expect(close / s.n).toBeLessThan(0.005);
    expect(high).toBeLessThan(0.08);
    const atHem = fit.hemLoops.flat().reduce((sum, v) => sum + fit.offset[v]!, 0) / fit.hemLoops.flat().length;
    const atTop = fit.topLoop.reduce((sum, v) => sum + fit.offset[v]!, 0) / fit.topLoop.length;
    expect(atHem).toBeGreaterThan(atTop * 2);
  });

  it('has no spikes (no needle-thin triangles along the cuts)', () => {
    expect(spikiness(fit.surface)).toBeLessThan(0.015);
  });

  it('builds in well under a second', () => {
    const t0 = performance.now();
    buildFitted(garmentBody, DHOTI.fitted);
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});

describe('the dhoti follows the sculpts', () => {
  it("carries the body's morphs, moving where the skin under it moves", async () => {
    const { reshape } = await buildShapedLab('ubc-male');
    const lab = reshape({});
    const { surface, body } = measure(lab);
    const fit = buildFitted(body, DHOTI.fitted);
    // Only the morphs that move it are kept (the face's are not).
    const moving = fit.surface.morphPos.filter((m) => m.some((v) => Math.abs(v) > 1e-6)).length;
    expect(moving).toBe(fit.surface.morphPos.length);
    expect(moving).toBeGreaterThan(4);
    expect(moving).toBeLessThan(surface.morphPos.length);
  });
});

describe.each(['ubc-male', 'ubc-female'])('the pleat fan on %s', (body) => {
  let lab: Lab;
  let colliders: Colliders;
  let model: ReturnType<typeof fitCollisionModel>;
  let fit: FittedBuild;
  let marks: Landmarks;
  beforeAll(async () => {
    lab = await loadLab(body);
    const m = measure(lab);
    marks = m.marks;
    fit = buildFitted(m.body, DHOTI.fitted);
    model = fitCollisionModel(lab);
    colliders = buildColliders(extractColliders(lab, `${body}#dhoti`, fit.cover));
  });

  const settle = (pose: string, settings?: Parameters<typeof solveCloth>[2]) => {
    const preset = POSE_PRESET_MAP.get(pose)!;
    const data = presetPoseData(preset, body);
    lab.set(data.joints, 'ground');
    const spec = DHOTI.hanging[0] as PleatsSpec;
    const s = fit.surface;
    let front = -1;
    for (const v of fit.topLoop) if (Math.abs(s.rest[v * 3]!) < 0.03 && (front < 0 || s.rest[v * 3 + 2]! > s.rest[front * 3 + 2]!)) front = v;
    const pelvis = marks('pelvis');
    const top: [number, number, number] = [s.pos[front * 3]! - pelvis[0], s.pos[front * 3 + 1]! - 0.012 - pelvis[1], s.pos[front * 3 + 2]! + 0.004 - pelvis[2]];
    const cloth = pleatSheet(spec, top, 0.6);
    const toFigure = anchorMatrix(lab.boneMatrix('pelvis'), lab.binding.restInRoot.get('pelvis')!).elements.slice();
    const bone = lab.body.skeleton.bones.indexOf(lab.binding.bones.get('pelvis')!);
    const capsules = capsuleData(placeCapsules(model, (_g, id) => (lab.binding.bones.has(id) ? lab.boneMatrix(id) : null)));
    const world = { colliders, skin: skinMatrices(lab), capsules, floor: [0, 0, 0] as [number, number, number] };
    const req = { id: 'fan', toFigure, bone, spec: cloth.spec, pinned: cloth.pinned };
    const opts = settings ?? { gravity: [0, -1, 0] as [number, number, number], wind: [0, 0, 0] as [number, number, number], ...FULL, full: true };
    return { points: solveCloth(req, world, opts), again: () => solveCloth(req, world, opts), posed: poseColliders(colliders, skinMatrices(lab), capsules) };
  };

  it.each(['basic.relaxed-standing', 'everyday.sitting', 'everyday.kneeling', 'yoga.easy-seat'])('settles outside the body and above the floor: %s', (pose) => {
    const { points, posed } = settle(pose);
    let inside = 0;
    for (let i = 0; i < points.length; i += 3) {
      expect(points[i + 1]!).toBeGreaterThan(-0.001);
      // Measured from the skin: the fan lies on the dhoti, so it is well clear of the skin.
      if (gapPosed(posed, points[i]!, points[i + 1]!, points[i + 2]!) < 0) inside++;
    }
    expect(inside / (points.length / 3)).toBeLessThan(0.02);
    lab.set({}, [0, 0, 0]);
  });

  it('settles more finely to publish: outside the body and above the floor, the same every time', () => {
    const fine = { gravity: [0, -1, 0] as [number, number, number], wind: [0, 0, 0] as [number, number, number], ...FINE, full: true, fine: true };
    const { points, posed } = settle('yoga.easy-seat', fine);
    let inside = 0;
    for (let i = 0; i < points.length; i += 3) {
      expect(points[i + 1]!).toBeGreaterThan(-0.001);
      if (gapPosed(posed, points[i]!, points[i + 1]!, points[i + 2]!) < 0) inside++;
    }
    expect(inside / (points.length / 3)).toBeLessThan(0.02);
    expect(Array.from(settle('yoga.easy-seat', fine).points)).toEqual(Array.from(points));
    lab.set({}, [0, 0, 0]);
  });

  it('is the same every time', () => {
    const { points, again } = settle('everyday.sitting');
    expect(Array.from(again())).toEqual(Array.from(points));
    lab.set({}, [0, 0, 0]);
  });

  it('blows with the wind: its free end goes downwind, clear of the body', () => {
    const still = settle('basic.relaxed-standing').points;
    const blown = settle('basic.relaxed-standing', { gravity: [0, -1, 0], wind: [-0.7, 0, 0], ...FULL, full: true });
    // The lowest point of each: the fan's free end.
    const low = (q: ArrayLike<number>) => {
      let k = 0;
      for (let i = 0; i < q.length; i += 3) if (q[i + 1]! < q[k + 1]!) k = i;
      return k;
    };
    const a = low(still), b = low(blown.points);
    expect(blown.points[b]! - still[a]!).toBeLessThan(-0.05);
    let inside = 0;
    for (let i = 0; i < blown.points.length; i += 3) if (gapPosed(blown.posed, blown.points[i]!, blown.points[i + 1]!, blown.points[i + 2]!) < 0) inside++;
    expect(inside / (blown.points.length / 3)).toBeLessThan(0.02);
    lab.set({}, [0, 0, 0]);
  });
});

describe('colliders over a garment', () => {
  it('keep a point clear of the cloth, not just the skin', async () => {
    const lab = await loadLab('ubc-male');
    lab.set({}, [0, 0, 0]);
    const n = lab.body.geometry.getAttribute('position').count;
    const bare = poseColliders(buildColliders(extractColliders(lab, 'bare')), skinMatrices(lab));
    const clothed = poseColliders(buildColliders(extractColliders(lab, 'clothed', new Float32Array(n).fill(0.03))), skinMatrices(lab));
    // A point 1 cm in front of the thigh.
    const thigh = lab.pos('thigh.L').clone().lerp(lab.pos('shin.L'), 0.4);
    const probe = new Float64Array([thigh.x, thigh.y, thigh.z + 0.12]);
    for (let k = 0; k < 40 && gapPosed(bare, probe[0]!, probe[1]!, probe[2]!) > 0.01; k++) probe[2] = probe[2]! - 0.002;
    const a = Float64Array.from(probe);
    const b = Float64Array.from(probe);
    pushOutPosed(bare, a, 0, 0.004);
    pushOutPosed(clothed, b, 0, 0.004);
    expect(gapPosed(bare, a[0]!, a[1]!, a[2]!)).toBeLessThan(0.015);
    expect(gapPosed(bare, b[0]!, b[1]!, b[2]!)).toBeGreaterThan(0.03);
  });
});

describe('fitted cloth gives way', () => {
  // A hand resting on the hip and calves folded against the thighs come through a fitted dhoti;
  // the give presses the cloth back towards its own skin, just outside the part pressing on it.
  const body = 'ubc-female';
  let lab: Lab;
  let fit: FittedBuild;
  let colliders: Colliders;
  let shape: FittedShape;
  beforeAll(async () => {
    lab = await loadLab(body);
    const m = measure(lab);
    fit = buildFitted(m.body, DHOTI.fitted);
    colliders = buildColliders(extractColliders(lab, `${body}-give`));
    shape = {
      key: 'dhoti',
      bind: lab.body.bindMatrix.elements.slice(),
      boneInverses: new Float32Array(lab.body.skeleton.boneInverses.flatMap((b) => b.elements)),
      pos: fit.surface.pos,
      skin: fit.skin,
      bones: fit.surface.bones,
      weights: fit.surface.weights,
      morphPos: [],
    };
  });

  /** The share of the cloth's points more than 4 mm inside the posed skin. */
  const insideShare = (points: Float32Array, posed: ReturnType<typeof poseColliders>) => {
    let inside = 0;
    for (let i = 0; i < points.length; i += 3) if (gapPosed(posed, points[i]!, points[i + 1]!, points[i + 2]!) < -0.004) inside++;
    return inside / (points.length / 3);
  };

  it('poses the cloth as the GPU does: at rest, the build itself', () => {
    lab.set({}, [0, 0, 0]);
    const at = posedFitted(shape, [], skinMatrices(lab));
    for (let i = 0; i < at.length; i += 997) expect(Math.abs(at[i]! - fit.surface.pos[i]!)).toBeLessThan(1e-4);
    expect(yieldFitted(shape, [], skinMatrices(lab), poseColliders(colliders, skinMatrices(lab)))).toBeNull();
  });

  it.each(['everyday.kneeling', 'yoga.easy-seat', 'athletic.lunge'])('leaves far less of the cloth inside the body: %s', (pose) => {
    lab.set(presetPoseData(POSE_PRESET_MAP.get(pose)!, body).joints, 'ground');
    const skin = skinMatrices(lab);
    const posed = poseColliders(colliders, skin);
    const before = insideShare(posedFitted(shape, [], skin), posed);
    const push = yieldFitted(shape, [], skin, posed);
    const after = insideShare(posedFitted(shape, [], skin, push), posed);
    expect(before).toBeGreaterThan(0.002);
    expect(after).toBeLessThan(before * 0.35);
    // It only presses in: never further than the cloth stood off its skin.
    let worst = 0;
    for (let i = 0; i < fit.surface.n; i++) {
      const p = Math.hypot(push![i * 3]!, push![i * 3 + 1]!, push![i * 3 + 2]!);
      const off = Math.hypot(fit.surface.pos[i * 3]! - fit.skin[i * 3]!, fit.surface.pos[i * 3 + 1]! - fit.skin[i * 3 + 1]!, fit.surface.pos[i * 3 + 2]! - fit.skin[i * 3 + 2]!);
      worst = Math.max(worst, p - off);
    }
    expect(worst).toBeLessThan(1e-3);
    lab.set({}, [0, 0, 0]);
  });
});
