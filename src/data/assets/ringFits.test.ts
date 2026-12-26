// @vitest-environment node
/**
 * Mesh checks for the Phase 11 jewellery fits on every bundled body: each ring
 * closes round its limb (no skin where it sits pokes through it), is not
 * loose, and the ear lobes sit at the sides of the head.
 */
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { loadLab } from '../../test/rigLab';
import { BODY_MODELS } from '../models/bodyModels';
import { ringSection } from '../../engine/fitting/fitInput';
import { RING_STATION_IDS, earFit, ringFit, ringRadius } from './ringFits';

for (const { id: body } of BODY_MODELS) {
  describe(`ring fits on ${body}`, () => {
    it('each ring closes round its limb: the skin where it sits lies inside it, and it is not loose', async () => {
      const lab = await loadLab(body);
      lab.set({}, [0, 0, 0]);
      for (const station of RING_STATION_IDS) {
        const fit = ringFit(body, station);
        // Where the skin crosses the ring's plane (its triangles cut by it), in the joint's frame.
        const { points } = ringSection(lab, station);
        const centre = new Vector3(...fit.centre);
        const axis = new Vector3(...fit.axis);
        const ref = new Vector3(...fit.ref);
        const side = axis.clone().cross(ref);
        const gaps: number[] = [];
        for (let i = 0; i < points.length; i += 3) {
          const d = new Vector3(points[i]!, points[i + 1]!, points[i + 2]!).sub(centre);
          const angle = (Math.atan2(d.dot(side), d.dot(ref)) * 180) / Math.PI;
          gaps.push(ringRadius(fit, angle) - d.length());
        }
        expect(gaps.length, `${station}: skin at the station`).toBeGreaterThan(20);
        // Nothing pokes through (beyond the jewellery's own lift); a fold of skin further out at the same angle is allowed.
        const through = gaps.filter((g) => g < -0.003).length;
        expect(through / gaps.length, `${station}: skin through the ring (worst ${Math.min(...gaps).toFixed(4)} m)`).toBeLessThan(0.12);
        // Not loose: it touches the skin somewhere round it.
        expect(Math.min(...gaps.map(Math.abs)), `${station}: gap to the skin`).toBeLessThan(0.002);
      }
    }, 60000);

    it('the ear lobes sit either side of the head, level, low on the ear', () => {
      const { L, R } = earFit(body);
      expect(L[0]).toBeGreaterThan(0.05);
      expect(R[0]).toBeCloseTo(-L[0], 3);
      expect(R[1]).toBeCloseTo(L[1], 3);
      // Below the eyes, above the jaw's corner (head joint frame).
      expect(L[1]).toBeGreaterThan(0.01);
      expect(L[1]).toBeLessThan(0.09);
    });
  });
}
