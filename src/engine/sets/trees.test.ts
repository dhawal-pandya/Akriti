import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { TREE_MAP, TREE_SPECIES } from '../../data/sets/trees';
import { treeParts } from './trees';

/** Phase 15.5: the tree builder, a standing tree of each species from a seed. */

const tris = (g: BufferGeometry) => (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3;
const minY = (g: BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!.min.y;
};

describe('the tree builder', () => {
  it('builds every species the same from the same seed, and another tree from another', () => {
    for (const sp of TREE_SPECIES) {
      const a = treeParts(sp, 1, 'light');
      const b = treeParts(sp, 1, 'light');
      const c = treeParts(sp, 2, 'light');
      expect(a.wood.getAttribute('position').array).toEqual(b.wood.getAttribute('position').array);
      expect(a.leaves.getAttribute('position').array).toEqual(b.leaves.getAttribute('position').array);
      expect(c.wood.getAttribute('position').array).not.toEqual(a.wood.getAttribute('position').array);
    }
  });

  it('grows each to its species’ size, standing on the ground, leaves above it', () => {
    for (const sp of TREE_SPECIES)
      for (const seed of [1, 2, 3]) {
        const t = treeParts(sp, seed, 'light');
        expect(t.height, sp.id).toBeGreaterThan(sp.height[0] * 0.9);
        expect(t.height, sp.id).toBeLessThan(sp.height[1] * 1.12);
        // The crown about as wide as the species' spread says (a palm's head a few metres across).
        expect(t.radius, sp.id).toBeGreaterThan(sp.spread * t.height * 0.7);
        expect(t.radius, sp.id).toBeLessThan(Math.max(sp.spread * t.height * 1.6, 3.5));
        // The trunk runs a little into the ground (so it stands on a slope), no deeper.
        expect(minY(t.wood), sp.id).toBeLessThan(0);
        expect(minY(t.wood), sp.id).toBeGreaterThan(-0.5);
        expect(minY(t.leaves), sp.id).toBeGreaterThan(0.5);
      }
  });

  it('keeps a forest’s tree light, and a tree among the figures within bounds', () => {
    for (const sp of TREE_SPECIES) {
      const light = treeParts(sp, 1, 'light');
      const full = treeParts(sp, 1, 'full');
      const lightTris = tris(light.wood) + tris(light.cores) + tris(light.leaves);
      const fullTris = tris(full.wood) + tris(full.cores) + tris(full.leaves);
      expect(lightTris, sp.id).toBeLessThan(45_000);
      expect(fullTris, sp.id).toBeLessThan(220_000);
      expect(fullTris, sp.id).toBeGreaterThan(lightTris * 2);
    }
  });

  it('gives each form its own shape', () => {
    // A sal's bole is clear of leaves for half its height; a palmyra's for most of it.
    expect(minY(treeParts(TREE_MAP.get('sal')!, 1, 'light').leaves) / treeParts(TREE_MAP.get('sal')!, 1, 'light').height).toBeGreaterThan(0.4);
    const palm = treeParts(TREE_MAP.get('palmyra')!, 1, 'light');
    expect(minY(palm.leaves) / palm.height).toBeGreaterThan(0.65);
    // A banyan is far wider than it is tall, a sal far taller than wide.
    const banyan = treeParts(TREE_MAP.get('banyan')!, 1, 'light');
    expect(banyan.radius * 2).toBeGreaterThan(banyan.height * 1.4);
    const sal = treeParts(TREE_MAP.get('sal')!, 1, 'light');
    expect(sal.radius * 2).toBeLessThan(sal.height * 0.6);
  });

  it('shows the blossom of the trees in flower, among the leaves', () => {
    for (const id of ['ashoka', 'kadamba'] as const) {
      const sp = TREE_MAP.get(id)!;
      const colour = treeParts(sp, 1, 'full').leaves.getAttribute('color');
      let flowers = 0;
      // Leaves are green (more green than red); the flowers red, orange or gold.
      for (let i = 0; i < colour.count; i++) if (colour.getX(i) > colour.getY(i)) flowers++;
      expect(flowers / colour.count, id).toBeGreaterThan(0.02);
      expect(flowers / colour.count, id).toBeLessThan(0.3);
    }
    const sal = treeParts(TREE_MAP.get('sal')!, 1, 'full').leaves.getAttribute('color');
    for (let i = 0; i < sal.count; i += 97) expect(sal.getX(i)).toBeLessThan(sal.getY(i));
  });
});
