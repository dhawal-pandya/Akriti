import { Vector3 } from 'three';
import { pushOut, skinGap, type SkinField } from './skinField';

/**
 * Garland draping: a closed chain of beads settles under gravity onto the
 * body's rest skin (position-based dynamics: fixed segment lengths, collisions
 * along the skin normals). Runs in the pose lab (to generate the stored paths)
 * and in a Web Worker in the browser (for bodies without stored paths).
 */

/** How far out from the midline a garland may rest on the shoulders (metres). */
const SHOULDER_X = 0.12;

export interface DrapeResult {
  points: Vector3[];
  lowestFront: number;
  minGap: number;
}

/**
 * Drapes a closed chain of total `length` with bead radius `radius` round the
 * neck (`neck`: the neck joint relative to spine3), in the spine3 frame.
 * Left-right symmetric by construction: point i mirrors point n − i.
 */
export function drape(skin: SkinField, neck: Vector3, length: number, radius: number, n = 96): DrapeResult {
  const seg = length / n;

  // Start: a loop round the neck, high at the back and sides, falling in front.
  const pts: Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2; // 0 = back, π = front
    const front = (1 - Math.cos(a)) / 2;
    const rx = 0.13;
    const rz = 0.12;
    pts.push(new Vector3(Math.sin(a) * rx * (1 - 0.4 * front * front), neck.y + 0.04 - front * front * (length / 2 - 0.35), neck.z - Math.cos(a) * rz + front * 0.12));
  }
  const prev = pts.map((p) => p.clone());
  const g = new Vector3(0, -0.0006, 0);

  for (let step = 0; step < 600; step++) {
    // Verlet with damping.
    for (let i = 0; i < n; i++) {
      const p = pts[i]!;
      const v = p.clone().sub(prev[i]!).multiplyScalar(0.9);
      prev[i]!.copy(p);
      p.add(v).add(g);
    }
    for (let it = 0; it < 8; it++) {
      for (let i = 0; i < n; i++) {
        const a = pts[i]!;
        const b = pts[(i + 1) % n]!;
        const d = b.clone().sub(a);
        const len = d.length() || 1e-9;
        const corr = d.multiplyScalar((len - seg) / len / 2);
        a.add(corr);
        b.sub(corr);
      }
      for (const p of pts) pushOut(skin, p, radius);
      for (let i = 1; i < n / 2; i++) {
        const a = pts[i]!;
        const b = pts[n - i]!;
        const mx = (a.x - b.x) / 2;
        const my = (a.y + b.y) / 2;
        const mz = (a.z + b.z) / 2;
        a.set(mx, my, mz);
        b.set(-mx, my, mz);
      }
      pts[0]!.x = 0;
      pts[n / 2]!.x = 0;
      // Friction on the back: the chain rests at the base of the neck (C7,
      // ~4 cm below the neck joint) and on the trapezius rising to the sides,
      // instead of being pulled up the back of the neck by the front's weight.
      for (const p of pts) {
        if (p.z > 0) continue;
        const cap = neck.y - 0.04 + 0.8 * Math.abs(p.x);
        if (p.y > cap) p.y = cap;
      }
      pts[0]!.y = neck.y - 0.04;
      // Friction for long garlands: the chain rests on the trapezius close to
      // the neck and hangs over the chest, instead of sliding out along the
      // shoulders and the convex upper chest under the weight of its front.
      if (length > 1.2) for (const p of pts) if (p.y > neck.y - 0.35 && Math.abs(p.x) > SHOULDER_X) p.x = Math.sign(p.x) * SHOULDER_X;
    }
  }
  // Final pass: resolve any contact the last symmetry step reintroduced.
  for (let k = 0; k < 3; k++) for (const p of pts) pushOut(skin, p, radius);
  const front = pts.filter((p) => p.z > 0);
  return {
    points: pts,
    lowestFront: Math.min(...front.map((p) => p.y)),
    minGap: Math.min(...pts.map((p) => skinGap(skin, p))),
  };
}

/** Finds the chain length whose lowest front point is at `bottomY` (bisection). */
export function drapeTo(skin: SkinField, neck: Vector3, bottomY: number, radius: number): DrapeResult & { length: number } {
  let lo = 0.5;
  let hi = 2.4;
  let best: DrapeResult & { length: number } = { ...drape(skin, neck, (lo + hi) / 2, radius), length: (lo + hi) / 2 };
  for (let k = 0; k < 8; k++) {
    const mid = (lo + hi) / 2;
    const r = drape(skin, neck, mid, radius);
    best = { ...r, length: mid };
    if (r.lowestFront > bottomY) lo = mid;
    else hi = mid;
  }
  return best;
}
