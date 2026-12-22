// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { loadLab } from '../../test/rigLab';
import { POSE_PRESETS, presetPoseData } from '../../data/presets/poses';
import { COLLISION_TOLERANCE, fitCollisionModel, limitRotation, overlaps, placeCapsules, segmentDistance } from './bodyCollision';
import type { JointRotation } from '../../types/pose';

const BODIES = ['ubc-male', 'ubc-female'] as const;

async function setup(body: string) {
  const lab = await loadLab(body);
  lab.set({}, [0, 0, 0]);
  const model = fitCollisionModel(lab);
  const measure = () => overlaps(placeCapsules(model, (_g, id) => lab.boneMatrix(id)));
  return { lab, model, measure };
}

describe('segment distance', () => {
  it('measures parallel, crossing and end-point cases', () => {
    const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
    expect(segmentDistance(v(0, 0, 0), v(1, 0, 0), v(0, 1, 0), v(1, 1, 0))).toBeCloseTo(1);
    expect(segmentDistance(v(-1, 0, 0), v(1, 0, 0), v(0, -1, 0.5), v(0, 1, 0.5))).toBeCloseTo(0.5);
    expect(segmentDistance(v(0, 0, 0), v(1, 0, 0), v(2, 0, 0), v(3, 0, 0))).toBeCloseTo(1);
  });
});

describe.each(BODIES)('body collision on %s', (body) => {
  it('fits capsules inside the flesh with plausible radii', async () => {
    const { model } = await setup(body);
    const r = (part: string) => model.body.find((c) => c.part === part)!.r;
    expect(model.body.length).toBeGreaterThan(15);
    expect(r('spine3')).toBeGreaterThan(0.06);
    expect(r('spine3')).toBeLessThan(0.13);
    expect(r('upperArm.L')).toBeGreaterThan(0.025);
    expect(r('upperArm.L')).toBeLessThan(0.07);
    expect(r('upperArm.L')).toBeCloseTo(r('upperArm.R'), 3);
    expect(model.arm.L.length).toBeGreaterThan(2);
  });

  it('finds no overlaps at rest', async () => {
    const { measure } = await setup(body);
    const deep = [...measure().values()].filter((d) => d > COLLISION_TOLERANCE);
    expect(deep).toEqual([]);
  });

  it('no preset passes a part through another', async () => {
    const { lab, measure } = await setup(body);
    for (const preset of POSE_PRESETS) {
      const d = presetPoseData(preset, body);
      lab.set(d.joints, d.hips);
      for (const [pair, depth] of measure()) expect({ preset: preset.id, pair, ok: depth < 0.045 }).toEqual({ preset: preset.id, pair, ok: true });
    }
  });

  it('stops an elbow folding the forearm into the chest', async () => {
    const { lab, measure } = await setup(body);
    const upper: JointRotation = { x: 0, y: 90, z: -10 };
    const from: JointRotation = { x: 0, y: 0, z: 0 };
    const to: JointRotation = { x: 0, y: 150, z: 0 };
    const allowed = limitRotation(from, to, (r) => {
      lab.set({ 'upperArm.L': upper, 'forearm.L': r }, [0, 0, 0]);
      return measure();
    });
    expect(allowed.y).toBeGreaterThan(60);
    expect(allowed.y).toBeLessThan(140);
    // A clear edit goes through untouched.
    const free = limitRotation(from, { x: 0, y: 40, z: 0 }, (r) => {
      lab.set({ 'upperArm.L': upper, 'forearm.L': r }, [0, 0, 0]);
      return measure();
    });
    expect(free).toEqual({ x: 0, y: 40, z: 0 });
  });

  it('lets a pose already overlapping move out of it', async () => {
    const { lab, measure } = await setup(body);
    const deepIn: JointRotation = { x: 0, y: 150, z: 0 };
    const upper: JointRotation = { x: 0, y: 90, z: -10 };
    const back = limitRotation(deepIn, { x: 0, y: 30, z: 0 }, (r) => {
      lab.set({ 'upperArm.L': upper, 'forearm.L': r }, [0, 0, 0]);
      return measure();
    });
    expect(back.y).toBe(30);
  });
});
