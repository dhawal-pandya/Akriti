import { describe, expect, it } from 'vitest';
import { Box3, Vector3, type SkinnedMesh } from 'three';
import { CREATURE_BUILDERS } from './creatureSpecies';
import { getCreatureBody } from './creatureJoints';
import { CREATURE_COATS, createCreature } from './creatureModel';
import type { CreatureData } from './creatureBuild';
import { surfaceOf } from './creatureFit';
import { TRAPPING_BUILDERS, buildTrapping } from './trappings';
import { ASSETS } from '../../data/assets/catalogue';

const builds = new Map<string, CreatureData>();
const data = (species: string) => {
  let d = builds.get(species);
  if (!d) builds.set(species, (d = CREATURE_BUILDERS[species]!(0.026)));
  return d;
};

const TRAPPINGS = ASSETS.filter((a) => a.category === 'trappings');

describe('creature trappings (Phase 14, task 5)', () => {
  it('are catalogue items with a builder, offered to creatures that have the bone they are chosen at', () => {
    expect(TRAPPINGS.length).toBeGreaterThanOrEqual(10);
    for (const a of TRAPPINGS) {
      expect(TRAPPING_BUILDERS[a.source.replace('procedural:', '')], a.id).toBeDefined();
      expect(a.creature, a.id).toBeDefined();
      expect(a.mounts, a.id).toEqual([]);
      for (const s of a.creature!.species) expect(getCreatureBody(s)?.bones.some((b) => b.id === a.creature!.bone), `${a.id} on ${s}`).toBe(true);
    }
  });

  const cases = TRAPPINGS.flatMap((a) => a.creature!.species.map((s) => [a.id, s] as const));
  it.each(cases)('%s fits the %s: on its skin, never inside it, and carried by its bones', (assetId, species) => {
    const asset = TRAPPINGS.find((a) => a.id === assetId)!;
    const body = getCreatureBody(species)!;
    const d = data(species);
    const coats = CREATURE_COATS[species]!;
    const model = createCreature(d, body.bones, coats.coats[coats.default]!);
    const built = buildTrapping(asset.source, { species, data: d, bones: body.bones, skeleton: model.skeleton, colour: null })!;
    expect(built.object.children.length).toBeGreaterThan(0);
    model.group.add(built.object);
    const surf = surfaceOf(d.body);
    let inside = 0;
    let total = 0;
    built.object.traverse((o) => {
      const mesh = o as SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      const pos = mesh.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i += 7) {
        const p: [number, number, number] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
        const h = surf.closest(p, 0.06);
        total++;
        // More than 5 mm under the skin counts as inside.
        if (h && (p[0] - h.p[0]) * h.n[0] + (p[1] - h.p[1]) * h.n[1] + (p[2] - h.p[2]) * h.n[2] < -0.005) inside++;
      }
    });
    expect(total).toBeGreaterThan(20);
    expect(inside / total, `${assetId} on ${species}: ${inside} of ${total} points inside the skin`).toBeLessThan(0.03);
    // It moves with the bone it is chosen at: turning that bone carries the piece's bounds with it.
    const bounds = () => {
      model.group.updateMatrixWorld(true);
      const b = new Box3();
      built.object.traverse((o) => {
        const m = o as SkinnedMesh;
        if (!m.isSkinnedMesh) return;
        m.skeleton.update();
        const v = new Vector3();
        const pos = m.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i += 5) b.expandByPoint(m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld));
      });
      return b.getCenter(new Vector3());
    };
    const before = bounds();
    const joint = `${species}.${asset.creature!.bone}`;
    model.setPose({ [joint]: { x: 25, y: 15, z: 0 } }, [0, 0, 0], false);
    const after = bounds();
    expect(after.distanceTo(before), `${assetId} follows ${joint}`).toBeGreaterThan(0.01);
    built.dispose();
    model.dispose();
  }, 60_000);
});
