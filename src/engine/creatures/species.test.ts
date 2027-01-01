import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CREATURE_POSES, creaturePosesFor } from '../../data/presets/creaturePoses';
import type { CreatureData } from './creatureBuild';
import { CREATURE_BODIES } from './creatureJoints';
import { CREATURE_LOOKS } from './creatureLooks';
import { createCreature } from './creatureModel';
import { creatureGroundedHips } from './creaturePose';
import { CREATURE_BUILDERS } from './creatureSpecies';
import { SERPENTS } from './serpentRig';
import { lowestSkinnedPoint } from '../rigging/grounding';

/**
 * Every animal (Phase 14) and serpent (Phase 16), checked the same way: its skeleton, its skin
 * (closed, weighted, standing on the ground), its parts and hair, its coats
 * and its poses. A coarse build: the checks are about structure, not detail.
 */

const builds = new Map<string, CreatureData>();
const data = (species: string) => {
  let d = builds.get(species);
  if (!d) builds.set(species, (d = CREATURE_BUILDERS[species]!(0.026)));
  return d;
};

describe.each(CREATURE_BODIES.map((b) => [b.id, b] as const))('the %s', (species, body) => {
  it('has a builder, a look with coats, and poses', () => {
    expect(CREATURE_BUILDERS[species]).toBeDefined();
    const look = CREATURE_LOOKS[species]!;
    expect(look.coats[look.default]).toBeDefined();
    for (const id of Object.keys(look.coats)) expect(look.names[id], id).toBeTruthy();
    expect(creaturePosesFor(species).length).toBeGreaterThanOrEqual(3);
  });

  it('lists every bone after its parent, once, with mirrored left and right', () => {
    const seen = new Set<string>();
    for (const b of body.bones) {
      expect(seen.has(b.id), b.id).toBe(false);
      if (b.parent) expect(seen.has(b.parent), b.id).toBe(true);
      seen.add(b.id);
      if (b.id.endsWith('.L')) {
        const r = body.bones.find((o) => o.id === `${b.id.slice(0, -2)}.R`);
        expect(r, b.id).toBeDefined();
        expect(r!.head[0]).toBeCloseTo(-b.head[0], 6);
        expect(r!.head[1]).toBeCloseTo(b.head[1], 6);
        expect(r!.head[2]).toBeCloseTo(b.head[2], 6);
      }
    }
  });

  it('builds a skin standing on the ground, every vertex fully weighted, with its parts, eyes and hair', () => {
    const d = data(species);
    expect(d.species).toBe(species);
    const count = d.body.position.length / 3;
    expect(count).toBeGreaterThan(2000);
    let low = Infinity;
    for (let v = 0; v < count; v++) {
      low = Math.min(low, d.body.position[v * 3 + 1]!);
      let sum = 0;
      for (let j = 0; j < 4; j++) sum += d.body.skinWeight[v * 4 + j]!;
      expect(sum).toBeCloseTo(1, 4);
    }
    // On its feet: the sole within a couple of cells of the floor.
    expect(Math.abs(low)).toBeLessThan(0.05);
    // The animals on legs have ears; the serpents (Phase 16) none.
    expect(d.parts.some((p) => p.kind === 'ear')).toBe(!SERPENTS.some((s) => s.id === species));
    // Two eyes a head (a many-hooded serpent has several).
    expect(d.eyes).toHaveLength(2 * (SERPENTS.find((s) => s.id === species)?.fan?.heads ?? 1));
    for (const [key, s] of Object.entries(d.strands)) {
      expect(s.count, key).toBeGreaterThan(50);
      expect(CREATURE_LOOKS[species]!.hair[key], `${key} has a look`).toBeDefined();
    }
  }, 240_000);

  it('takes every coat and every pose; its poses stand on the ground as built; it frees what it made', () => {
    const look = CREATURE_LOOKS[species]!;
    const m = createCreature(data(species), body.bones, look.coats[look.default]!);
    for (const coat of Object.values(look.coats)) m.setCoat(coat);
    for (const p of CREATURE_POSES.filter((p) => p.body === species)) {
      const hips = creatureGroundedHips(species, p.pose.joints);
      m.setPose(p.pose.joints, hips);
      // The skin's lowest point near the floor: the bones' grounding is close to the skin's.
      expect(Math.abs(lowestSkinnedPoint(m.group, m.skinned)), p.id).toBeLessThan(0.08);
      for (const b of m.bones.values()) expect(Number.isFinite(b.getWorldPosition(new Vector3()).y), p.id).toBe(true);
    }
    m.dispose();
  }, 240_000);
});
