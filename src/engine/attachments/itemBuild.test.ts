import { Group, Mesh, type Object3D } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apeHeadFromData, buildApeHead, furOf } from './apeHead';
import { maskFromData, monkeyMask } from './maskBuilders';
import { builtOffThread, itemBuffers, itemData, type ItemData } from './itemBuild';

/**
 * The long items built off the main thread (Phase 13.7): the ape head and
 * the monkey mask. Their arrays are computed in a worker and the meshes made
 * from them on the main thread; until a build arrives, the figure keeps what
 * it had (`proceduralAssets.offThread.test.ts`).
 */

const meshes = (o: Object3D) => {
  const out: Mesh[] = [];
  o.traverse((x) => x instanceof Mesh && out.push(x));
  return out;
};

describe('items built off the main thread (Phase 13.7)', () => {
  it('the ape head and the mask are; nothing else is', () => {
    expect(builtOffThread('vanara-head')).toBe(true);
    expect(builtOffThread('mask-vanara')).toBe(true);
    expect(builtOffThread('trishul')).toBe(false);
    expect(() => itemData('trishul', 'ubc-male')).toThrow();
  });

  it('their arrays travel from the worker (moved, each buffer once) and make the same meshes as a build on the main thread', () => {
    const items: [string, (d: ItemData) => Group, (body: string) => Group][] = [
      ['mask-vanara', (d) => maskFromData(d as Parameters<typeof maskFromData>[0]), monkeyMask],
      ['vanara-head', (d) => apeHeadFromData(d as Parameters<typeof apeHeadFromData>[0]), (b) => buildApeHead(b)],
    ];
    for (const [key, make, here] of items) {
      const data = itemData(key, 'ubc-female');
      const buffers = itemBuffers(data);
      expect(new Set(buffers).size, key).toBe(buffers.length);
      const sent = structuredClone(data, { transfer: buffers });
      // Moved, not copied: the worker's copies are emptied.
      expect(buffers.every((b) => b.byteLength === 0), key).toBe(true);
      const made = meshes(make(sent));
      const built = meshes(here('ubc-female'));
      expect(made.map((m) => m.name), key).toEqual(built.map((m) => m.name));
      made.forEach((m, i) => {
        const b = built[i]!;
        expect(Object.keys(m.geometry.attributes).sort(), `${key} ${m.name}`).toEqual(Object.keys(b.geometry.attributes).sort());
        // (Compared as plain arrays: a clone's typed arrays belong to another realm under jsdom.)
        for (const name of Object.keys(b.geometry.attributes)) expect(Array.from(m.geometry.getAttribute(name).array), `${key} ${m.name} ${name}`).toEqual(Array.from(b.geometry.getAttribute(name).array));
        expect(m.geometry.getIndex()?.count, `${key} ${m.name}`).toBe(b.geometry.getIndex()?.count);
        expect(m.userData, `${key} ${m.name}`).toEqual(b.userData);
      });
      // The head's fur data comes with it (the fur grown on the skinned head reads it).
      if (key === 'vanara-head') expect(furOf(made.find((m) => m.userData.akritiFur)!)?.count).toBe(furOf(built.find((m) => m.userData.akritiFur)!)?.count);
    }
  }, 60000);
});

afterEach(() => vi.unstubAllGlobals());
