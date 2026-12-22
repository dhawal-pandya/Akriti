// @vitest-environment node
/**
 * The drape engine (Phase 5.8) on the real bodies: hair and garlands settle
 * outside the posed skin in standing, bending, kneeling, kicking and leaping
 * poses; the result is deterministic; gravity and wind pull the way they say.
 */
import { describe, expect, it } from 'vitest';
import { loadLab } from '../../test/rigLab';
import { POSE_PRESETS, presetPoseData } from '../../data/presets/poses';
import { buildColliders, extractColliders, gapPosed, poseColliders, skinMatrices, type Colliders } from './bodyColliders';
import { anchorMatrix, capsuleData } from './drapeFrames';
import { fitCollisionModel, placeCapsules, type CollisionModel } from '../posing/bodyCollision';
import { solveDrape, type DrapeRequest } from './drapeSolve';
import { SOFT_DEFS } from './softParts';
import type { Lab } from '../../test/rigLab';

const ITEMS: [string, string][] = [
  ['hair-long', 'head'],
  ['hair-curly', 'head'],
  ['hair-ponytail', 'head'],
  ['hair-braids', 'head'],
  ['hair-dreads', 'head'],
  ['hair-topknot', 'head'],
  ['hair-shikha', 'head'],
  ['hair-tousled', 'head'],
  ['hair-jata', 'head'],
  ['rudraksha', 'spine3'],
  ['mundmala', 'spine3'],
  ['flowers', 'spine3'],
];
const POSES = ['basic.neutral-standing', 'everyday.bending', 'everyday.kneeling', 'martial.front-kick', 'athletic.star-jump'];

const models = new Map<string, CollisionModel>();

function request(lab: Lab, items: [string, string][], opts: Partial<DrapeRequest> = {}): DrapeRequest {
  const ctx = { bodyKey: lab.bodyId, underCrown: false, quality: 'low' as const, side: 'L' as const };
  const frame = (joint: string) => anchorMatrix(lab.boneMatrix(joint), lab.binding.restInRoot.get(joint)!).elements.slice();
  return {
    seq: 1,
    bodyKey: lab.bodyId,
    skin: skinMatrices(lab),
    capsules: capsuleData(placeCapsules(models.get(lab.bodyId)!, (_g, id) => (lab.binding.bones.has(id) ? lab.boneMatrix(id) : null))),
    frames: { 'hand.L': frame('hand.L'), 'hand.R': frame('hand.R') },
    gravity: [0, -1, 0],
    wind: [0, 0, 0],
    full: true,
    items: items.map(([key, joint]) => ({ id: key, toFigure: frame(joint), plan: SOFT_DEFS[key]!.plan(ctx) })),
    ...opts,
  };
}

const allPoints = (r: { chains: Float32Array[]; strands: Float32Array | null }) => [...r.chains, ...(r.strands ? [r.strands] : [])];

describe.each(['ubc-male', 'ubc-female'])('drape on %s', (body) => {
  let lab: Lab;
  let colliders: Colliders;
  const setup = async () => {
    if (colliders) return;
    lab = await loadLab(body);
    const t0 = performance.now();
    colliders = buildColliders(extractColliders(lab, body));
    lab.set({}, [0, 0, 0]);
    models.set(body, fitCollisionModel(lab));
    // eslint-disable-next-line no-console
    console.log(body, 'colliders', Math.round(performance.now() - t0), 'ms');
  };

  it.each(POSES)('keeps every soft item outside the body in %s', async (poseId) => {
    await setup();
    const preset = POSE_PRESETS.find((p) => p.id === poseId)!;
    const data = presetPoseData(preset, body);
    lab.set(data.joints, [...data.hips]);
    try {
      const req = request(lab, ITEMS);
      const t0 = performance.now();
      const results = solveDrape(req, colliders);
      const ms = performance.now() - t0;
      const posed = poseColliders(colliders, req.skin, req.capsules);
      for (const r of results) {
        const toFigure = req.items.find((i) => i.id === r.id)!.toFigure;
        let worst = Infinity;
        let where = '';
        for (const [pi, pts] of allPoints(r).entries())
          for (let i = 0; i < pts.length; i += 3) {
            const x = pts[i]!, y = pts[i + 1]!, z = pts[i + 2]!;
            const fx = toFigure[0]! * x + toFigure[4]! * y + toFigure[8]! * z + toFigure[12]!;
            const fy = toFigure[1]! * x + toFigure[5]! * y + toFigure[9]! * z + toFigure[13]!;
            const fz = toFigure[2]! * x + toFigure[6]! * y + toFigure[10]! * z + toFigure[14]!;
            const g = gapPosed(posed, fx, fy, fz);
            if (g < worst) { worst = g; where = `${pi === r.chains.length ? 'strand' : 'chain ' + pi} point ${i / 3} at ${[fx, fy, fz].map((v) => v.toFixed(3))}`; }
          }
        // Drawn strands may sit a few millimetres into a pinched crease (a folded elbow, the neck under a tilted head),
        // where the nearest-skin estimate itself jumps between surfaces: invisible at a hair's width.
        expect(worst, `${r.id} deepest point: ${where}`).toBeGreaterThan(where.startsWith('strand') ? -0.01 : -0.004);
      }
      // eslint-disable-next-line no-console
      console.log(body, poseId, Math.round(ms), 'ms full');
    } finally {
      lab.set({}, [0, 0, 0]);
    }
  }, 120_000);

  it('is deterministic, and follows gravity and wind', async () => {
    await setup();
    lab.set({}, 'ground');
    try {
      const hair: [string, string][] = [['hair-long', 'head']];
      const a = solveDrape(request(lab, hair), colliders)[0]!;
      const b = solveDrape(request(lab, hair), colliders)[0]!;
      expect(Array.from(a.strands!)).toEqual(Array.from(b.strands!));
      const tip = (r: typeof a) => {
        const c = r.chains;
        const n = c[0]!.length / 3;
        const m: [number, number, number] = [0, 0, 0];
        for (const ch of c) for (let k = 0 as 0 | 1 | 2; k < 3; k++) m[k] += ch[(n - 1) * 3 + k]! / c.length;
        return m;
      };
      const still = tip(a);
      const windy = tip(solveDrape(request(lab, hair, { wind: [0.9, 0, 0] }), colliders)[0]!);
      expect(windy[0]! - still[0]!, 'wind to +X').toBeGreaterThan(0.03);
      // Lying face down (gravity along the figure's -Z): hair falls forward.
      const prone = tip(solveDrape(request(lab, hair, { gravity: [0, 0, 1] }), colliders)[0]!);
      expect(prone[2]! - still[2]!, 'gravity along +Z').toBeGreaterThan(0.05);
    } finally {
      lab.set({}, [0, 0, 0]);
    }
  }, 120_000);
});
