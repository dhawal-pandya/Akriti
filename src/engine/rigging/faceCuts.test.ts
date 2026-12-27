import type { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildShapedLab, type Lab } from '../../test/rigLab';
import type { ShapeValues } from '../../types/bodyShape';

/**
 * Nose cut off and Ears cut off (Phase 13.5), on the real bodies: the nose
 * goes back to a stump and the ears flat to the head, and nothing else of the
 * face moves.
 */

const BODIES = ['ubc-male', 'ubc-female'] as const;
const labs = new Map<string, { reshape: (v: ShapeValues) => Lab; head: number[] }>();

beforeAll(async () => {
  for (const id of BODIES) {
    const { reshape } = await buildShapedLab(id);
    labs.set(id, { reshape, head: reshape({}).vertexIndices('head', 0.5) });
  }
}, 120_000);

/** The head's vertices at rest and with a shape. */
function heads(id: string, values: ShapeValues): [Vector3[], Vector3[]] {
  const { reshape, head } = labs.get(id)!;
  return [reshape({}).vertices(head), reshape(values).vertices(head)];
}

describe.each(BODIES)('face cuts on %s', (id) => {
  it('Nose cut off leaves a stump: the tip goes well back, the lips, eyes and cheeks stay', () => {
    const [rest, cut] = heads(id, { noseCut: 1 });
    // The nose tip: the most forward point of the head on its middle line.
    let tip = -1;
    for (let i = 0; i < rest.length; i++) if (Math.abs(rest[i]!.x) < 0.006 && (tip < 0 || rest[i]!.z > rest[tip]!.z)) tip = i;
    expect(rest[tip]!.z - cut[tip]!.z).toBeGreaterThan(0.015);
    // Below the nose (the lips) and well to its sides (the cheeks, the eyes) nothing moves.
    const y = rest[tip]!.y;
    for (let i = 0; i < rest.length; i++) {
      const p = rest[i]!;
      if (p.y < y - 0.035 || Math.abs(p.x) > 0.032) expect(p.distanceTo(cut[i]!), `vertex ${i}`).toBeLessThan(1e-4);
    }
  });

  it('Ears cut off brings both ears in against the head, and leaves the face', () => {
    const [rest, cut] = heads(id, { earsCut: 1 });
    for (const k of [1, -1]) {
      // The ear: the widest point of the head on this side.
      let ear = -1;
      for (let i = 0; i < rest.length; i++) if (ear < 0 || rest[i]!.x * k > rest[ear]!.x * k) ear = i;
      expect((rest[ear]!.x - cut[ear]!.x) * k, `side ${k}`).toBeGreaterThan(0.008);
    }
    // The face, in front of the ears, does not move.
    const front = Math.max(...rest.map((p) => p.z)) - 0.06;
    for (let i = 0; i < rest.length; i++) if (rest[i]!.z > front) expect(rest[i]!.distanceTo(cut[i]!)).toBeLessThan(1e-4);
  });
});
