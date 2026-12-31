import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createCreature, HORSE_COATS } from './creatureModel';
import { HORSE_BONES } from './horse';
import { horseData, type CreatureData } from './horseBuild';
import { CREATURE_POSES } from '../../data/presets/creaturePoses';

// A coarse build: the checks are about structure, not detail.
let built: CreatureData | null = null;
const data = () => (built ??= horseData(0.024));

describe('the horse (Phase 14 spike)', () => {
  it('lists every bone after its parent, once, with mirrored left and right', () => {
    const seen = new Set<string>();
    for (const b of HORSE_BONES) {
      expect(seen.has(b.id)).toBe(false);
      if (b.parent) expect(seen.has(b.parent)).toBe(true);
      seen.add(b.id);
      if (b.id.endsWith('.L')) {
        const r = HORSE_BONES.find((o) => o.id === `${b.id.slice(0, -2)}.R`);
        expect(r).toBeDefined();
        expect(r!.head[0]).toBeCloseTo(-b.head[0], 6);
        expect(r!.head[1]).toBeCloseTo(b.head[1], 6);
        expect(r!.head[2]).toBeCloseTo(b.head[2], 6);
      }
    }
  });

  it('builds a closed skin standing on the ground, about 1.6 m at the withers, every vertex fully weighted', () => {
    const { body } = data();
    const count = body.position.length / 3;
    expect(count).toBeGreaterThan(3000);
    let low = Infinity;
    let withers = -Infinity;
    for (let v = 0; v < count; v++) {
      const y = body.position[v * 3 + 1]!;
      const z = body.position[v * 3 + 2]!;
      low = Math.min(low, y);
      if (z > 0.3 && z < 0.5) withers = Math.max(withers, y);
      let sum = 0;
      for (let j = 0; j < 4; j++) sum += body.skinWeight[v * 4 + j]!;
      expect(Math.abs(sum - 1)).toBeLessThan(1e-4);
    }
    expect(low).toBeGreaterThan(-0.01);
    expect(low).toBeLessThan(0.01);
    expect(withers).toBeGreaterThan(1.54);
    expect(withers).toBeLessThan(1.66);
    // No edge has only one triangle: the skin is closed (surface nets may pinch an edge between four).
    const edges = new Map<string, number>();
    for (let t = 0; t < body.index.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const a = body.index[t + k]!;
        const b = body.index[t + ((k + 1) % 3)]!;
        const key = a < b ? `${a},${b}` : `${b},${a}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    expect([...edges.values()].filter((n) => n % 2 === 1)).toEqual([]);
  }, 120000);

  it('carries the hooves on the hoof bones and the head on the head bone', () => {
    const { body } = data();
    const ids = HORSE_BONES.map((b) => b.id);
    const count = body.position.length / 3;
    for (let v = 0; v < count; v++) {
      const y = body.position[v * 3 + 1]!;
      const z = body.position[v * 3 + 2]!;
      const main = ids[body.skinIndex[v * 4]!]!;
      if (y < 0.03) expect(main).toMatch(/oof\.[LR]$/);
      if (y > 1.75 && z > 1.0) expect(['head', 'neck3', 'ear.L', 'ear.R']).toContain(main);
    }
  }, 120000);

  it('drops the mane down the right side of the neck, and the tail below the hocks', () => {
    const mane = data().strands.mane!;
    const tail = data().strands.tail!;
    let right = 0;
    for (let s = 0; s < mane.count; s++) {
      const tip = (s * mane.n + mane.n - 1) * 3;
      if (mane.points[tip]! < 0) right++;
    }
    expect(right / mane.count).toBeGreaterThan(0.9);
    let low = Infinity;
    for (let s = 0; s < tail.count; s++) low = Math.min(low, tail.points[(s * tail.n + tail.n - 1) * 3 + 1]!);
    expect(low).toBeLessThan(0.6);
    expect(Number.isFinite(low)).toBe(true);
  }, 120000);

  it('poses: walking lifts the near fore off the ground; the model frees what it made', () => {
    const horse = createCreature(data(), HORSE_BONES, HORSE_COATS.bay!);
    const hoof = horse.bones.get('hoof.L')!;
    const stand = hoof.getWorldPosition(new Vector3()).y;
    horse.setPose(CREATURE_POSES.find((p) => p.id === 'horse-walk')!.pose.joints);
    const walking = hoof.getWorldPosition(new Vector3()).y;
    expect(walking - stand).toBeGreaterThan(0.08);
    horse.setCoat(HORSE_COATS.grey!);
    horse.dispose();
  }, 120000);
});
