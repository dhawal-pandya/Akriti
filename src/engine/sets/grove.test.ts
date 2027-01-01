import { describe, expect, it } from 'vitest';
import { Group, InstancedMesh } from 'three';
import { SET_MAP } from '../../data/sets/sets';
import { TREE_MAP } from '../../data/sets/trees';
import { SET_GROUP } from '../rendering/capture';
import { groundHeight } from './ground';
import { boulderPile, groveMeshes, grovePlan, LIGHT_SHARE } from './grove';
import { bakeSet } from './setExport';

/** Phase 15.5: a set's forest, the trees and boulders standing round the clearing. */

const forest = SET_MAP.get('kishkindha-forest')!;
const grove = forest.grove!;
const crown = (id: string) => TREES[id]!;
const TREES = Object.fromEntries([...TREE_MAP.values()].map((t) => [t.id, t.spread * ((t.height[0] + t.height[1]) / 2)])) as Record<string, number>;
const ring = (x: number, z: number) => Math.hypot(x, z);

describe('the forest round a clearing', () => {
  const plan = grovePlan(forest, forest.seed, 0, false, []);

  it('stands the same for the same seed, and elsewhere for another', () => {
    expect(grovePlan(forest, forest.seed, 0, false, [])).toEqual(plan);
    expect(grovePlan(forest, forest.seed + 1, 0, false, []).trees.map((t) => t.x)).not.toEqual(plan.trees.map((t) => t.x));
  });

  it('has the trees it asks for, in its ring, none reaching over the clearing, each on the ground', () => {
    for (const { species, count } of grove.trees) expect(plan.trees.filter((t) => t.species === species).length, species).toBe(count);
    expect(plan.boulders.length).toBe(grove.boulders);
    for (const t of plan.trees) {
      expect(ring(t.x, t.z)).toBeGreaterThanOrEqual(grove.from - 1e-9);
      expect(ring(t.x, t.z)).toBeLessThanOrEqual(grove.to + 1e-9);
      expect(ring(t.x, t.z) - crown(t.species) * t.size * 1.15, t.species).toBeGreaterThan(forest.stage);
      expect(t.y).toBeCloseTo(groundHeight(t.x, t.z, forest, forest.seed) - 0.05, 6);
    }
    // No two trunks in one place: crowns may touch, not stand one inside the other.
    for (let i = 0; i < plan.trees.length; i++)
      for (let j = i + 1; j < plan.trees.length; j++) {
        const a = plan.trees[i]!;
        const b = plan.trees[j]!;
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan((crown(a.species) * a.size + crown(b.species) * b.size) * 0.6);
      }
  });

  it('draws its front rank finer than the trees behind it', () => {
    const near = plan.trees.filter((t) => t.detail === 'mid');
    const far = plan.trees.filter((t) => t.detail === 'light');
    expect(near.length).toBeGreaterThan(0);
    expect(far.length).toBeGreaterThan(near.length);
    const nearest = Math.min(...far.map((t) => ring(t.x, t.z) - crown(t.species) * 0.6));
    expect(Math.max(...near.map((t) => ring(t.x, t.z) - crown(t.species) * 0.6))).toBeLessThan(nearest + 7.01);
  });

  it('turns with the backdrop', () => {
    const turned = grovePlan(forest, forest.seed, 90, false, []);
    plan.trees.forEach((t, i) => {
      const u = turned.trees[i]!;
      // A quarter turn carries +Z to +X.
      expect(u.x).toBeCloseTo(t.z, 6);
      expect(u.z).toBeCloseTo(-t.x, 6);
      expect(u.y).toBeCloseTo(groundHeight(u.x, u.z, forest, forest.seed) - 0.05, 6);
    });
  });

  it('keeps fewer, plainer trees in a lighter set', () => {
    const light = grovePlan(forest, forest.seed, 0, true, []);
    expect(light.trees.length).toBeLessThan(plan.trees.length * (LIGHT_SHARE + 0.1));
    expect(light.trees.every((t) => t.detail === 'light' && t.variant === 0)).toBe(true);
    expect(light.boulders.length).toBeLessThan(plan.boulders.length);
  });

  it('keeps clear of where the figures stand', () => {
    const spot: [number, number] = [plan.trees[0]!.x, plan.trees[0]!.z];
    const moved = grovePlan(forest, forest.seed, 0, false, [spot]);
    for (const t of moved.trees) expect(Math.hypot(t.x - spot[0], t.z - spot[1])).toBeGreaterThan(1.5);
  });
});

describe('the forest’s draws', () => {
  it('draws each kind of tree in three draws, its heaps of boulders and the shade under the crowns, and goes into the 3D model', () => {
    const plan = grovePlan(forest, forest.seed, 0, false, []);
    const drawn = groveMeshes(plan, [0.5, 0.7, 0.5], (x, z) => groundHeight(x, z, forest, forest.seed), forest.stage);
    const trees = drawn.meshes.filter((m) => m.name === 'akriti-set-trees') as InstancedMesh[];
    // A palm has no crown to fill: two draws.
    const palms = plan.trees.filter((t) => t.species === 'palmyra').length;
    expect(trees.reduce((n, m) => n + m.count, 0)).toBe(plan.trees.length * 3 - palms);
    const boulders = drawn.meshes.filter((m) => m.name === 'akriti-set-boulders') as InstancedMesh[];
    expect(boulders.reduce((n, m) => n + m.count, 0)).toBe(plan.boulders.length);
    expect(drawn.meshes.filter((m) => m.name === 'akriti-set-tree-shade')).toHaveLength(1);

    const scene = new Group();
    const set = new Group();
    set.name = SET_GROUP;
    set.userData.setName = forest.name;
    for (const m of drawn.meshes) set.add(m);
    scene.add(set);
    const names = bakeSet(scene)!.root.children.map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(['Trees: Sal (wood)', 'Trees: Palmyra palm (leaves)', 'Trees: Banyan (cores)', 'Boulders']));
    // The shade is for the viewport only: the model's own light casts its shadows.
    expect(names.some((n) => n.includes('shade'))).toBe(false);
    drawn.dispose();
  });

  it('builds each heap of boulders once, resting on the ground', () => {
    const heap = boulderPile(1);
    expect(boulderPile(1)).toBe(heap);
    heap.computeBoundingBox();
    expect(heap.boundingBox!.min.y).toBeLessThan(0);
    expect(heap.boundingBox!.max.y).toBeGreaterThan(2.5);
  });
});
