import { BufferGeometry, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { faceFit, facePoint, faceRadius } from '../../data/assets/faceFits';
import { ASSET_MATERIALS as M } from './assetKit';
import { MARKING_BUILDERS } from './markingBuilders';
import { maskSurface, monkeyMask } from './maskBuilders';

/**
 * Items fitted to the face (Phase 13.5): the vanara mask, shaped from the ape
 * head and covering the man's face from the brows to under the chin; and the
 * wounds of the nose and ears cut off.
 */

const BODIES = ['ubc-male', 'ubc-female'] as const;
const DEG = 180 / Math.PI;

const meshes = (o: { traverse: (f: (c: unknown) => void) => void }) => {
  const out: Mesh[] = [];
  o.traverse((c) => {
    if (c instanceof Mesh) out.push(c);
  });
  return out;
};

describe.each(BODIES)('the vanara mask on %s', (body) => {
  const f = faceFit(body);
  const { pos, face, layout } = maskSurface(body);
  const [cx, cy, cz] = f.centre;
  /** A point's elevation and azimuth seen from the face's centre, and its distance. */
  const polar = (k: number) => {
    const x = pos[k * 3]! - cx;
    const y = pos[k * 3 + 1]! - cy;
    const z = pos[k * 3 + 2]! - cz;
    return { e: Math.atan2(y, Math.hypot(x, z)) * DEG, a: Math.atan2(x, z) * DEG, r: Math.hypot(x, y, z) };
  };

  it('is finite', () => {
    expect(pos.every((v) => Number.isFinite(v))).toBe(true);
  });

  it('covers the face from above the brows to under the chin', () => {
    expect(layout.top).toBeGreaterThan(f.profile.glabella);
    expect(layout.bottom).toBeLessThan(f.profile.chin);
    // Its lowest point on the middle line is under the chin.
    let low = Infinity;
    for (let k = 0; k < pos.length / 3; k++) {
      const p = polar(k);
      if (Math.abs(p.a) < 4) low = Math.min(low, p.e);
    }
    expect(low).toBeLessThan(f.profile.underChin + 4);
  });

  it('stands clear of the skin everywhere', () => {
    for (let k = 0; k < pos.length / 3; k++) {
      const p = polar(k);
      expect(p.r - faceRadius(f, p.e, p.a), `vertex ${k}`).toBeGreaterThan(0.001);
    }
  });

  it('has an ape’s muzzle, well forward of the man’s lips', () => {
    let front = -Infinity;
    for (let k = 0; k < pos.length / 3; k++) front = Math.max(front, pos[k * 3 + 2]!);
    expect(front - facePoint(f, f.profile.upperLip, 0, 0)[2]).toBeGreaterThan(0.02);
  });

  it('is open at the eyes', () => {
    for (let t = 0; t < face.length; t += 3) {
      const inside = [face[t]!, face[t + 1]!, face[t + 2]!].every((k) => {
        const p = polar(k);
        return layout.hole(p.e, p.a) < 0.9;
      });
      expect(inside, `triangle ${t / 3}`).toBe(false);
    }
  });

  it('keeps its painted colours apart from the merge, and takes the item’s colour', () => {
    const painted = meshes(monkeyMask(body)).find((m) => m.name === 'mask-face')!;
    expect(painted.geometry.getAttribute('color')).toBeDefined();
    expect(painted.userData.akritiKeepAttributes).toBe(true);
    expect((painted.material as { name: string }).name).toBe('hair');
  });
});

describe.each(BODIES)('the wounds of the nose and ears on %s', (body) => {
  const group = MARKING_BUILDERS['wounds-nose-ears']!(body);
  const parts = meshes(group);

  it('lays a wound on the nose and one where each ear was, with blood running from each', () => {
    expect(parts.filter((m) => m.material === M.wound)).toHaveLength(3);
    expect(parts.filter((m) => m.material === M.blood).length).toBeGreaterThanOrEqual(7);
    for (const m of parts) {
      const p = m.geometry.getAttribute('position').array as Float32Array;
      expect(p.every((v) => Number.isFinite(v)), m.uuid).toBe(true);
    }
  });

  it('faces its wounds outwards, towards the eye looking at them', () => {
    for (const m of parts.filter((x) => x.material === M.wound)) {
      const g = m.geometry as BufferGeometry;
      const pos = g.getAttribute('position');
      const nor = g.getAttribute('normal');
      const index = g.getIndex()!;
      let agree = 0;
      for (let t = 0; t < index.count; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(pos, index.getX(t + k)));
        const n = new Vector3().subVectors(b!, a!).cross(new Vector3().subVectors(c!, a!));
        if (n.dot(new Vector3().fromBufferAttribute(nor, index.getX(t))) > 0) agree++;
      }
      expect(agree / (index.count / 3)).toBeGreaterThan(0.95);
    }
  });

  it('lies the nose’s wound on the cut, not on the nose that was', () => {
    const nose = parts.filter((m) => m.material === M.wound).sort((p, q) => Math.abs(centre(p).x) - Math.abs(centre(q).x))[0]!;
    const f = faceFit(body);
    let tip = -Infinity;
    for (let e = f.profile.noseBase; e <= f.profile.nasion; e += 0.5) tip = Math.max(tip, facePoint(f, e, 0, 0)[2]);
    const p = nose.geometry.getAttribute('position').array as Float32Array;
    for (let k = 2; k < p.length; k += 3) expect(p[k]!).toBeLessThan(tip - 0.015);
  });
});

function centre(m: Mesh): Vector3 {
  m.geometry.computeBoundingBox();
  return m.geometry.boundingBox!.getCenter(new Vector3());
}
