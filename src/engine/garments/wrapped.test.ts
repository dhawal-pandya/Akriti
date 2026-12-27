// @vitest-environment node
/**
 * Wrapped garments (Roadmap 2, Phase 13.8) on the feminine body: a breast
 * band goes round the body as cloth does, spanning the cleavage and the
 * crease under the bust instead of hugging each breast, and a pallu wrapped
 * over it lies smooth.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { loadLab, type Lab } from '../../test/rigLab';
import { GARMENT_MAP } from '../../data/garments/garments';
import { buildFitted, type FittedBuild, type FittedSpec, type GarmentBody } from './fitted';
import { buildStack } from './garmentBuild';
import { surfaceOf, weldKeys, type Surface } from './garmentSurface';

const BAND = GARMENT_MAP.get('kuchabandha')!;
const PALLU = GARMENT_MAP.get('saree-pallu')!;

/** The body as the garment builder takes it (at rest). */
function measure(lab: Lab): GarmentBody {
  lab.set({}, [0, 0, 0]);
  lab.root.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(lab.root.matrixWorld).invert().multiply(lab.body.matrixWorld);
  const joints: GarmentBody['joints'] = {};
  for (const [id, m] of lab.binding.restInRoot) joints[id] = new Vector3().setFromMatrixPosition(m).toArray() as [number, number, number];
  const bones: GarmentBody['bones'] = {};
  for (const [id, bone] of lab.binding.bones) bones[id] = lab.body.skeleton.bones.indexOf(bone);
  return { surface: surfaceOf(lab.body.geometry, toRoot), joints, bones, unitsPerMetre: 1 };
}

/** The garment's vertices at rest (root space: the builder's units are metres here). */
function points(b: FittedBuild): Vector3[] {
  return Array.from({ length: b.surface.n }, (_, i) => new Vector3().fromArray(b.surface.pos, i * 3));
}

/** The most forward point on the middle line, at a height. */
function frontAt(ps: Vector3[], y: number): number {
  return Math.max(...ps.filter((p) => Math.abs(p.x) < 0.006 && Math.abs(p.y - y) < 0.006).map((p) => p.z));
}

/** Each vertex's distance from its neighbours' average (welded mesh): large where the cloth folds or spikes. */
function spikiness(s: Surface): number {
  const weld = weldKeys(s);
  const nb = new Map<number, Set<number>>();
  for (let t = 0; t < s.index.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = weld[s.index[t + k]!]!, b = weld[s.index[t + ((k + 1) % 3)]!]!;
      if (a === b) continue;
      (nb.get(a) ?? nb.set(a, new Set()).get(a)!).add(b);
      (nb.get(b) ?? nb.set(b, new Set()).get(b)!).add(a);
    }
  let worst = 0;
  for (const [v, set] of nb) {
    let x = 0, y = 0, z = 0;
    for (const u of set) {
      x += s.pos[u * 3]!;
      y += s.pos[u * 3 + 1]!;
      z += s.pos[u * 3 + 2]!;
    }
    worst = Math.max(worst, Math.hypot(s.pos[v * 3]! - x / set.size, s.pos[v * 3 + 1]! - y / set.size, s.pos[v * 3 + 2]! - z / set.size));
  }
  return worst;
}

let body: GarmentBody;
let wrapped: FittedBuild;
let hugging: FittedBuild;

beforeAll(async () => {
  body = measure(await loadLab('ubc-female'));
  wrapped = buildFitted(body, BAND.fitted);
  const plain: FittedSpec = { ...BAND.fitted, wrapped: false };
  hugging = buildFitted(body, plain);
}, 120_000);

describe('a wrapped breast band', () => {
  it('spans the cleavage: well in front of where a hugging band dips between the breasts', () => {
    const ps = points(wrapped);
    const hug = points(hugging);
    // The bust's height: where the band reaches furthest forward.
    const bust = ps.reduce((best, p) => (p.z > best.z ? p : best), ps[0]!).y;
    expect(frontAt(ps, bust) - frontAt(hug, bust)).toBeGreaterThan(0.01);
    // Between the breasts the band stands well off the skin.
    const cleavage = ps.map((p, i) => ({ p, i })).filter(({ p }) => Math.abs(p.x) < 0.006 && Math.abs(p.y - bust) < 0.006 && p.z > 0);
    expect(Math.max(...cleavage.map(({ i }) => wrapped.offset[i]!))).toBeGreaterThan(0.01);
  });

  it('is convex across the front at every height seen from above: no vertex sits in a hollow of its slice', () => {
    const ps = points(wrapped);
    const ys = ps.map((p) => p.y);
    const lo = Math.min(...ys) + 0.01;
    const hi = Math.max(...ys) - 0.01;
    let deepest = 0;
    for (let y = lo; y <= hi; y += 0.01) {
      const slice = ps.filter((p) => Math.abs(p.y - y) < 0.003);
      const cx = slice.reduce((s, p) => s + p.x, 0) / slice.length;
      const cz = slice.reduce((s, p) => s + p.z, 0) / slice.length;
      // In narrow sectors round the middle, how far each point falls short of the furthest one.
      const sectors = new Map<number, number[]>();
      for (const p of slice) {
        // The front half, across the breasts (the sides near the armpits are the arms' business).
        const angle = Math.atan2(p.x - cx, p.z - cz);
        if (Math.abs(angle) > Math.PI / 3) continue;
        const k = Math.round(angle / 0.15);
        (sectors.get(k) ?? sectors.set(k, []).get(k)!).push(Math.hypot(p.x - cx, p.z - cz));
      }
      for (const rs of sectors.values()) if (rs.length > 1) deepest = Math.max(deepest, Math.max(...rs) - Math.min(...rs));
    }
    // A slice's sector holds the cloth's front and back of a fold at most a few millimetres apart.
    expect(deepest).toBeLessThan(0.012);
  });

  it('stays off the skin', () => {
    expect(Math.min(...wrapped.offset)).toBeGreaterThan(BAND.fitted.minEase - 0.001);
  });

  it('has no folds or spikes, and a pallu wrapped over it lies smooth', () => {
    expect(spikiness(wrapped.surface)).toBeLessThan(0.008);
    const [, pallu] = buildStack(body, [
      { id: BAND.id, spec: BAND.fitted },
      { id: PALLU.id, spec: PALLU.fitted },
    ]);
    // As every fitted garment is held (garments.test.ts): its cut edge crossing the armpit is its worst place.
    expect(spikiness(pallu!.surface)).toBeLessThan(0.015);
  });
});
