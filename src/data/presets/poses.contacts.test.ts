// @vitest-environment node
/**
 * Preset accuracy on the real meshes (Phase 3.5): every preset is checked on
 * every bundled body for the contacts that define it — palms pressed together,
 * hands on thighs, knees and feet on the floor — and its stored fallback hips
 * height must match what the renderer would measure.
 */
import { ACTION_SPECS } from './actionPoses';
import { describe, expect, it } from 'vitest';
import { BODY_MODELS } from '../models/bodyModels';
import { kneeHeight, loadLab, lowestOf, skinDistance, soleHeights, type Lab } from '../../test/rigLab';
import { POSE_PRESETS, POSE_PRESET_MAP, presetPoseData } from './poses';

const BODIES = BODY_MODELS.map((m) => m.id);
const CM = 0.01;

async function posed(presetId: string, body: string): Promise<Lab> {
  const lab = await loadLab(body);
  const p = POSE_PRESET_MAP.get(presetId)!;
  const data = presetPoseData(p, body);
  lab.set(data.joints, p.ground ? 'ground' : data.hips);
  return lab;
}

function expectFlat(lab: Lab, side: 'L' | 'R', label: string) {
  const s = soleHeights(lab, side);
  for (const [k, h] of Object.entries(s)) expect.soft(h, `${label} ${side} ${k}`).toBeLessThan(1.5 * CM);
}

describe.each(BODIES)('presets on %s', (body) => {
  it('store the hips height this body grounds at (fallback without WebGL)', async () => {
    const lab = await loadLab(body);
    const measured: Record<string, number> = {};
    const wrong: string[] = [];
    // Poses solved on another build (Apasmara on the dwarf) store that build's hips; the app grounds them live.
    for (const p of POSE_PRESETS.filter((x) => x.ground && !ACTION_SPECS.find((s) => s.id === x.id)?.type)) {
      const data = presetPoseData(p, body);
      lab.set(data.joints, [0, 0, 0]);
      const y = +(-lab.lowest()).toFixed(3);
      measured[p.id] = y;
      // A leap is grounded, then lifted clear of the floor by its `airborne` height.
      if (Math.abs(y + (p.airborne ?? 0) - data.hips[1]) > 0.002) wrong.push(p.id);
    }
    // On failure, paste the measured values into FALLBACK_HIPS_Y in poses.ts.
    expect(wrong, JSON.stringify(measured)).toEqual([]);
  });

  it('prayer: palms pressed flat together in front of the chest', async () => {
    const lab = await posed('yoga.prayer', body);
    const L = lab.palm('L'), R = lab.palm('R');
    expect(L.surface.distanceTo(R.surface)).toBeLessThan(1.5 * CM);
    expect(L.normal.dot(R.normal)).toBeLessThan(-0.95);
    expect(L.surface.y).toBeGreaterThan(lab.pos('spine3').y);
    expect(L.surface.y).toBeLessThan(lab.pos('neck').y);
    expect(L.fingers.y).toBeGreaterThan(0.85); // fingers up
  });

  it('tree: palms together above the head, sole against the inner right thigh', async () => {
    const lab = await posed('yoga.tree', body);
    const L = lab.palm('L'), R = lab.palm('R');
    const headTop = Math.max(...lab.vertsOf('head', 0.5).map((v) => v.y));
    expect(L.surface.distanceTo(R.surface)).toBeLessThan(2 * CM);
    expect(L.normal.dot(R.normal)).toBeLessThan(-0.95);
    expect(L.surface.y).toBeGreaterThan(headTop + 0.05);
    const sole = lab.vertsOf('foot.L', 0.5).sort((a, b) => a.x - b.x)[0]!;
    expect(skinDistance(lab, sole, ['thigh.R'])).toBeLessThan(3 * CM);
    expectFlat(lab, 'R', 'standing');
  });

  it('feet flat on the floor where the pose stands on them', async () => {
    const flat: [string, ('L' | 'R')[]][] = [
      ['basic.t-pose', ['L', 'R']],
      ['basic.a-pose', ['L', 'R']],
      ['basic.neutral-standing', ['L', 'R']],
      ['basic.relaxed-standing', ['L', 'R']],
      ['everyday.sitting', ['L', 'R']],
      ['athletic.squat', ['L', 'R']],
      ['athletic.lunge', ['L']],
      ['athletic.side-stretch', ['L', 'R']],
      ['yoga.warrior-2', ['L', 'R']],
      ['yoga.prayer', ['L', 'R']],
      ['dance.aramandi', ['L', 'R']],
      ['dance.chowk', ['L', 'R']],
      ['dance.tribhanga', ['L']],
      ['martial.horse-stance', ['L', 'R']],
      ['martial.front-kick', ['L']],
      ['everyday.kneeling-one-knee', ['L']],
    ];
    for (const [id, sides] of flat) {
      const lab = await posed(id, body);
      for (const s of sides) expectFlat(lab, s, id);
    }
  });

  it('kneeling poses put the knees on the floor; seated poses sit on it', async () => {
    let lab = await posed('everyday.kneeling', body);
    expect(kneeHeight(lab, 'L')).toBeLessThan(1.5 * CM);
    expect(kneeHeight(lab, 'R')).toBeLessThan(1.5 * CM);
    lab = await posed('everyday.kneeling-one-knee', body);
    expect(kneeHeight(lab, 'R')).toBeLessThan(1.5 * CM);
    expect(soleHeights(lab, 'R').toe).toBeLessThan(1.5 * CM); // toes tucked under
    lab = await posed('athletic.lunge', body);
    expect(kneeHeight(lab, 'R')).toBeLessThan(10 * CM);
    expect(kneeHeight(lab, 'R')).toBeGreaterThan(3 * CM);
    lab = await posed('yoga.easy-seat', body);
    expect(lowestOf(lab, ['pelvis'])).toBeLessThan(4 * CM); // sitting on the floor (buttocks), not on the feet
  });

  it('hands rest where the description says', async () => {
    let lab = await posed('everyday.sitting', body);
    for (const s of ['L', 'R'] as const) expect(skinDistance(lab, lab.palm(s).surface, [`thigh.${s}`]), `sitting ${s}`).toBeLessThan(2 * CM);
    lab = await posed('yoga.easy-seat', body);
    for (const s of ['L', 'R'] as const) expect(skinDistance(lab, lab.palm(s).surface, [`shin.${s}`, `thigh.${s}`]), `easy seat ${s}`).toBeLessThan(2.5 * CM);
    lab = await posed('athletic.lunge', body);
    for (const s of ['L', 'R'] as const) expect(skinDistance(lab, lab.palm(s).surface, ['pelvis', 'spine1', `thigh.${s}`]), `hands on hips ${s}`).toBeLessThan(2.5 * CM);
    lab = await posed('everyday.kneeling-one-knee', body);
    const mid = lab.pos('forearm.L').lerp(lab.pos('hand.L'), 0.45);
    expect(skinDistance(lab, mid, ['shin.L', 'thigh.L'])).toBeLessThan(6 * CM); // forearm across the knee
  });

  it('running: only the rear toes touch the floor, the drive knee is high', async () => {
    const lab = await posed('athletic.running', body);
    expect(soleHeights(lab, 'R').toe).toBeLessThan(1 * CM);
    expect(soleHeights(lab, 'R').heel).toBeGreaterThan(5 * CM);
    expect(Math.min(...Object.values(soleHeights(lab, 'L')))).toBeGreaterThan(10 * CM);
    expect(lab.pos('shin.L').y).toBeGreaterThan(lab.pos('thigh.L').y - 0.2);
  });
});
