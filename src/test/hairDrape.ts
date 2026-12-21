import { Vector3 } from 'three';
import { hairline, skullDirection, skullPoint, type SkullFit } from '../data/assets/skullFits';
import { nearest, skinFor } from './garlandDrape';
import type { Lab } from './rigLab';

/**
 * Offline hair draping (Phase 5): strands of long hair, each pinned where it
 * leaves the scalp at the back of the head, fall under gravity onto the body's
 * rest mesh (same position-based dynamics and skin lookup as the garlands).
 * Used to generate `src/data/assets/hairFalls.data.ts`. Not shipped.
 */

/** Azimuths (degrees from the face) of the strands, behind the ears round the back. */
export const FALL_AZIMUTHS = Array.from({ length: 15 }, (_, i) => 110 + i * 10);
export const FALL_LENGTH = 0.4;
export const FALL_POINTS = 14;
/** Clearance kept from the skin (half the hair's thickness). */
const RADIUS = 0.01;

/** Strands in the head frame: one list of points per azimuth, from the scalp down. */
export function drapeHair(lab: Lab, fit: SkullFit, extra: number): Vector3[][] {
  const skin = skinFor(lab);
  lab.set({}, [0, 0, 0]);
  const head = lab.pos('head').sub(lab.pos('spine3')); // head joint in the skin's (spine3) frame
  const n = FALL_POINTS;
  const seg = FALL_LENGTH / (n - 1);
  const g = new Vector3(0, -0.0006, 0);
  return FALL_AZIMUTHS.map((phi) => {
    const theta = hairline(phi, extra) - 10;
    const start = new Vector3(...skullPoint(fit, theta, phi, 0.012)).add(head);
    // Leaves the scalp along its surface, downwards.
    const t = (theta * Math.PI) / 180;
    const p = (phi * Math.PI) / 180;
    const along = new Vector3(Math.cos(t) * Math.sin(p), -Math.sin(t), Math.cos(t) * Math.cos(p)).normalize();
    const out = new Vector3(...skullDirection(theta, phi));
    const pts = Array.from({ length: n }, (_, i) => start.clone().addScaledVector(along, i * seg).addScaledVector(out, i * seg * 0.3));
    const prev = pts.map((q) => q.clone());
    const pinned = [start.clone(), start.clone().addScaledVector(along, seg)];
    const collide = (q: Vector3) => {
      for (let k = 0; k < 3; k++) {
        const s = nearest(skin, q);
        if (!s) return;
        const gap = q.clone().sub(s.p).dot(s.n);
        if (gap < RADIUS) q.addScaledVector(s.n, RADIUS - gap);
        else return;
      }
    };
    for (let step = 0; step < 500; step++) {
      for (let i = 2; i < n; i++) {
        const q = pts[i]!;
        const v = q.clone().sub(prev[i]!).multiplyScalar(0.9);
        prev[i]!.copy(q);
        q.add(v).add(g);
      }
      for (let it = 0; it < 8; it++) {
        pts[0]!.copy(pinned[0]!);
        pts[1]!.copy(pinned[1]!);
        for (let i = 1; i < n - 1; i++) {
          const a = pts[i]!;
          const b = pts[i + 1]!;
          const d = b.clone().sub(a);
          const len = d.length() || 1e-9;
          const corr = d.multiplyScalar((len - seg) / len);
          // The upper point is held more firmly (it hangs from the head).
          if (i > 1) a.addScaledVector(corr, 0.5);
          b.addScaledVector(corr, i > 1 ? -0.5 : -1);
        }
        for (let i = 2; i < n; i++) collide(pts[i]!);
      }
    }
    return pts.map((q) => q.sub(head));
  });
}
