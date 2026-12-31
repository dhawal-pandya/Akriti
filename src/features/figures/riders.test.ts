import { describe, expect, it } from 'vitest';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { CREATURE_BUILDERS } from '../../engine/creatures/creatureSpecies';
import { getCreatureBody } from '../../engine/creatures/creatureJoints';
import { surfaceOf } from '../../engine/creatures/creatureFit';
import { creatureSeat } from '../../engine/creatures/creatureSeat';
import { SEAT_CLEARANCE } from '../../engine/scene/RiderSeat';
import { loadLab } from '../../test/rigLab';
import { RIDING_STYLES, ridingPose, type RidingStyle } from './riderActions';

/**
 * Riders (Phase 14, task 9): each way of sitting, on each creature it is for, seated as the
 * renderer seats it (the pelvis on the seat), on the creature at rest. Its legs go round the
 * creature's body, never into it: the skin of the shins and feet stays out of the creature's
 * skin, and the thighs press into it no more than a rider's grip does.
 */
const CASES: [RidingStyle, string][] = [
  ['astride', 'horse'],
  ['astride', 'bull'],
  ['astride', 'buffalo'],
  ['astride', 'lion'],
  ['astride', 'elephant'],
  ['side', 'horse'],
  ['side', 'bull'],
  ['side', 'lion'],
];
const BODIES = ['ubc-male', 'ubc-female'];
const DEG = Math.PI / 180;

const data = new Map<string, ReturnType<(typeof CREATURE_BUILDERS)[string]>>();
const creature = (species: string) => {
  if (!data.has(species)) data.set(species, CREATURE_BUILDERS[species]!(0.026));
  return data.get(species)!;
};

describe('riders sit on their creatures (Phase 14, task 9)', () => {
  it.each(CASES.flatMap(([style, species]) => BODIES.map((body) => [style, species, body] as const)))('%s on a %s (%s): legs round its body, not into it', async (style, species, body) => {
    const way = RIDING_STYLES[style];
    const d = creature(species);
    const seat = creatureSeat(species, d, getCreatureBody(species)!.bones)!;
    expect(seat).toBeTruthy();
    const surf = surfaceOf(d.body);
    const lab = await loadLab(body);
    lab.set(ridingPose(style, species, body), [0, 0, 0]);
    try {
      const pelvis = lab.pos('pelvis');
      const toCreature = new Matrix4()
        .makeTranslation(...seat.point)
        .multiply(new Matrix4().compose(new Vector3(...way.seat.position), new Quaternion().setFromEuler(new Euler(...way.seat.rotation.map((r) => r * DEG) as [number, number, number])), new Vector3(1, 1, 1)))
        .multiply(new Matrix4().makeTranslation(-pelvis.x, SEAT_CLEARANCE - pelvis.y, -pelvis.z));
      const depth = (p: Vector3) => {
        const q = p.clone().applyMatrix4(toCreature);
        const h = surf.closest([q.x, q.y, q.z], 0.3);
        return h ? (q.x - h.p[0]) * h.n[0] + (q.y - h.p[1]) * h.n[1] + (q.z - h.p[2]) * h.n[2] : 1;
      };
      const report: string[] = [];
      for (const part of ['thigh', 'shin', 'foot', 'toes'] as const) {
        const verts = [...lab.vertsOf(`${part}.L`, 0.5), ...lab.vertsOf(`${part}.R`, 0.5)];
        const deep = verts.filter((v) => depth(v) < -0.03).length / verts.length;
        report.push(`${part} ${(deep * 100).toFixed(1)}%`);
        if (process.env.AKRITI_RIDE) console.log(style, species, body, part, (deep * 100).toFixed(1), '% deeper than 3 cm', 'min', Math.min(...verts.map(depth)).toFixed(3));
        expect(deep, `${style} on ${species} (${body}): ${report.join(', ')}`).toBeLessThan(part === 'thigh' ? 0.08 : 0.02);
      }
      // Seated: the pelvis is over the creature's back, within a hand of the seat.
      const p = pelvis.clone().applyMatrix4(toCreature);
      expect(Math.abs(p.z - seat.point[2])).toBeLessThan(0.15);
    } finally {
      lab.set({}, [0, 0, 0]);
    }
  }, 60000);
});
