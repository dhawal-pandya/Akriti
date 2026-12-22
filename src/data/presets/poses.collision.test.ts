// @vitest-environment node
/**
 * No pose puts one body part through another (beyond resting contact: palms
 * together, forearms on the knees), on every bundled body. Measured with the
 * collision capsules fitted to each body's real mesh — the same model that
 * keeps hand edits out of the body.
 */
import { describe, expect, it } from 'vitest';
import { COLLISION_TOLERANCE, fitCollisionModel, overlaps, placeCapsules } from '../../engine/posing/bodyCollision';
import { loadLab } from '../../test/rigLab';
import { BODY_MODELS } from '../models/bodyModels';
import { POSE_PRESETS, presetPoseData } from './poses';

/** Resting contact that presses deeper by design: pairs (as 'a|b' of joint ids) allowed up to `depth` metres. */
const RESTING: Record<string, { pair: RegExp; depth: number }[]> = {
  // Forearms resting on the thighs.
  'everyday.crouching': [{ pair: /forearm\.(L|R)\|.*thigh\.\1|thigh\.(L|R)\|.*forearm\.\2/, depth: 0.045 }],
};

describe('poses keep body parts out of each other', () => {
  for (const { id: body } of BODY_MODELS) {
    it(`on ${body}`, { timeout: 120_000 }, async () => {
      const lab = await loadLab(body);
      lab.set({}, [0, 0, 0]);
      const model = fitCollisionModel(lab);
      const problems: string[] = [];
      for (const preset of POSE_PRESETS) {
        const d = presetPoseData(preset, body);
        lab.set(d.joints, d.hips);
        for (const [key, depth] of overlaps(placeCapsules(model, (_g, j) => lab.boneMatrix(j)))) {
          const pair = key.split('#')[0]!;
          const allowed = RESTING[preset.id]?.find((r) => r.pair.test(pair))?.depth ?? COLLISION_TOLERANCE;
          if (depth > allowed) problems.push(`${preset.id}: ${pair} ${(depth * 100).toFixed(1)} cm`);
        }
      }
      lab.set({}, [0, 0, 0]);
      expect(problems).toEqual([]);
    });
  }
});
