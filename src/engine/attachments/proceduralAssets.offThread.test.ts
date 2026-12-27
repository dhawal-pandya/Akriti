import { Group, Mesh } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** Builds sent to a stand-in worker, answered (or failed) by the test. */
const jobs: { key: string; body: string | undefined; resolve: (g: Group) => void; reject: (e: Error) => void }[] = [];
vi.mock('./itemBuild', async (importOriginal) => {
  const real = await importOriginal<typeof import('./itemBuild')>();
  return {
    ...real,
    buildOffThread: (key: string, body: string | undefined) =>
      real.builtOffThread(key) && typeof Worker !== 'undefined' ? new Promise<Group>((resolve, reject) => jobs.push({ key, body, resolve, reject })) : null,
  };
});
const { assetBuilt, assetReady, assetsBuilding, instantiateAsset, onAssetBuilt } = await import('./proceduralAssets');

const settle = () => new Promise((r) => setTimeout(r, 0));

describe('an item built off the main thread (Phase 13.7)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    jobs.length = 0;
  });

  it('is not ready until its build arrives, built once; then it is, its listeners hear, and it is made from the build', async () => {
    vi.stubGlobal('Worker', class {});
    const heard: string[] = [];
    const off = onAssetBuilt((body) => heard.push(body));
    // Every other item is ready at once.
    expect(assetReady('procedural:trishul', 'ubc-male')).toBe(true);
    expect(jobs).toHaveLength(0);
    expect(assetBuilt('procedural:vanara-head', 'ubc-male')).toBe(false);
    expect(assetReady('procedural:vanara-head', 'ubc-male')).toBe(false);
    expect(assetReady('procedural:vanara-head', 'ubc-male')).toBe(false);
    expect(jobs.map((j) => [j.key, j.body])).toEqual([['vanara-head', 'ubc-male']]);
    expect(assetsBuilding()).toBe(1);
    // Its build arrives.
    const sent = new Group();
    const marker = new Mesh();
    marker.name = 'from-the-worker';
    marker.userData.akritiKeepAttributes = true;
    sent.add(marker);
    jobs[0]!.resolve(sent);
    await settle();
    expect(heard).toEqual(['ubc-male']);
    expect(assetsBuilding()).toBe(0);
    expect(assetBuilt('procedural:vanara-head', 'ubc-male')).toBe(true);
    expect(assetReady('procedural:vanara-head', 'ubc-male')).toBe(true);
    const { object } = instantiateAsset('procedural:vanara-head', 'ubc-male');
    expect(object.getObjectByName('from-the-worker')).toBeDefined();
    off();
  });

  it('a failed build is built on the main thread instead; without workers, everything is ready', async () => {
    vi.stubGlobal('Worker', class {});
    expect(assetReady('procedural:mask-vanara', 'ubc-female')).toBe(false);
    jobs[0]!.reject(new Error('worker failed'));
    await settle();
    expect(assetReady('procedural:mask-vanara', 'ubc-female')).toBe(true);
    expect(jobs).toHaveLength(1);
    vi.unstubAllGlobals();
    expect(typeof Worker).toBe('undefined');
    expect(assetReady('procedural:vanara-head', 'ubc-female')).toBe(true);
    expect(assetBuilt('procedural:vanara-head', 'ubc-female')).toBe(true);
    expect(jobs).toHaveLength(1);
  });
});
