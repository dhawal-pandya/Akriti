import { describe, expect, it } from 'vitest';
import { clampRotation } from '../../engine/rigging/jointFrames';
import { poseDataSchema } from '../../persistence/schemas';
import { BODY_MODELS } from '../models/bodyModels';
import { POSE_CATEGORIES, POSE_PRESET_MAP, POSE_PRESETS, presetPoseData } from './poses';

const BODIES = BODY_MODELS.map((m) => m.id);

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

  it('are valid pose documents on every body (same schema as imported files)', () => {
    for (const p of POSE_PRESETS) {
      for (const body of BODIES) {
        const r = poseDataSchema.safeParse(presetPoseData(p, body));
        expect(r.success, `${p.id} on ${body}: ${r.error?.message}`).toBe(true);
      }
    }
  });

  it('respect the anatomical limits on every body, so they apply unchanged with limits on', () => {
    for (const p of POSE_PRESETS) {
      for (const body of BODIES) {
        for (const [id, rot] of Object.entries(presetPoseData(p, body).joints)) {
          expect.soft(clampRotation(id, rot!), `${p.id} ${body} ${id}`).toEqual(rot);
        }
      }
    }
  });

  it('only override known bodies, and merge overrides over the base pose', () => {
    const known = new Set(BODIES);
    for (const p of POSE_PRESETS) for (const body of Object.keys(p.bodies ?? {})) expect(known.has(body), `${p.id}: ${body}`).toBe(true);
    const prayer = POSE_PRESET_MAP.get('yoga.prayer')!;
    const female = presetPoseData(prayer, 'ubc-female');
    expect(female.joints['upperArm.L']).toEqual(prayer.bodies!['ubc-female']!['upperArm.L']);
    expect(female.joints['index1.L']).toEqual(prayer.pose.joints['index1.L']); // fingers from the base
    expect(presetPoseData(prayer, 'ubc-male').joints).toEqual(prayer.pose.joints);
    expect(presetPoseData(prayer, 'some-future-body').joints).toEqual(prayer.pose.joints);
  });

  it('grounded presets carry a measured fallback hips height per body', () => {
    for (const p of POSE_PRESETS.filter((x) => x.ground)) {
      for (const body of BODIES) expect(Number.isFinite(presetPoseData(p, body).hips[1]), `${p.id} ${body}`).toBe(true);
    }
    expect(presetPoseData(POSE_PRESET_MAP.get('everyday.kneeling')!, 'ubc-male').hips[1]).toBeLessThan(-0.3);
    expect(presetPoseData(POSE_PRESET_MAP.get('yoga.easy-seat')!, 'ubc-female').hips[1]).toBeLessThan(-0.7);
    expect(presetPoseData(POSE_PRESET_MAP.get('athletic.star-jump')!, 'ubc-male').hips[1]).toBeGreaterThan(0.1);
  });

  it('traditional forms are labelled as approximations', () => {
    for (const p of POSE_PRESETS.filter((x) => x.category === 'dance' && x.id !== 'dance.contemporary-reach')) {
      expect(p.note).toMatch(/approximation/i);
    }
  });
});
