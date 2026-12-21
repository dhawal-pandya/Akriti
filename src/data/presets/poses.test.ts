import { describe, expect, it } from 'vitest';
import { clampRotation } from '../../engine/rigging/jointFrames';
import { poseDataSchema } from '../../persistence/schemas';
import { POSE_CATEGORIES, POSE_PRESET_MAP, POSE_PRESETS } from './poses';

describe('pose presets (data)', () => {
  it('have unique ids, known categories, names and descriptions', () => {
    expect(POSE_PRESET_MAP.size).toBe(POSE_PRESETS.length);
    const cats = new Set(POSE_CATEGORIES.map((c) => c.id));
    for (const p of POSE_PRESETS) {
      expect(cats.has(p.category)).toBe(true);
      expect(p.name.length).toBeGreaterThan(1);
      expect(p.description.length).toBeGreaterThan(10);
      expect(p.id.startsWith(`${p.category}.`)).toBe(true);
    }
  });

  it('cover every Phase 2 category', () => {
    for (const c of ['basic', 'everyday', 'athletic', 'yoga', 'dance', 'martial']) {
      expect(POSE_PRESETS.filter((p) => p.category === c).length).toBeGreaterThanOrEqual(3);
    }
    for (const name of ['T-pose', 'A-pose', 'Neutral standing', 'Relaxed standing', 'Walking', 'Sitting', 'Crouching', 'Kneeling', 'Running', 'Squat']) {
      expect(POSE_PRESETS.some((p) => p.name === name)).toBe(true);
    }
  });

  it('are valid pose documents (same schema as imported files)', () => {
    for (const p of POSE_PRESETS) {
      const r = poseDataSchema.safeParse(p.pose);
      expect(r.success, `${p.id}: ${r.error?.message}`).toBe(true);
    }
  });

  it('respect the anatomical limits, so they apply unchanged with limits on', () => {
    for (const p of POSE_PRESETS) {
      for (const [id, rot] of Object.entries(p.pose.joints)) {
        expect.soft(clampRotation(id, rot!), `${p.id} ${id}`).toEqual(rot);
      }
    }
  });

  it('grounded presets carry a measured fallback hips height', () => {
    for (const p of POSE_PRESETS.filter((x) => x.ground && Object.keys(x.pose.joints).length > 0)) {
      expect(Number.isFinite(p.pose.hips[1]), p.id).toBe(true);
    }
    expect(POSE_PRESET_MAP.get('everyday.kneeling')!.pose.hips[1]).toBeLessThan(-0.3);
    expect(POSE_PRESET_MAP.get('athletic.star-jump')!.pose.hips[1]).toBeGreaterThan(0.1);
  });

  it('traditional forms are labelled as approximations', () => {
    for (const p of POSE_PRESETS.filter((x) => x.category === 'dance' && x.id !== 'dance.contemporary-reach')) {
      expect(p.note).toMatch(/approximation/i);
    }
  });
});
