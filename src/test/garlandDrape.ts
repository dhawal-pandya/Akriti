import { Vector3 } from 'three';
import type { Lab } from './rigLab';

/**
 * Offline garland draping (Phase 5): a closed chain of beads settles under
 * gravity onto a body's rest mesh (position-based dynamics: fixed segment
 * lengths, collisions against the skin along vertex normals). Used to
 * generate the per-body garland paths in `src/data/assets/garlandFits.ts`.
 * Not shipped to the browser.
 */

/** How far out from the midline a garland may rest on the shoulders (metres). */
const SHOULDER_X = 0.12;

export const DRAPE_JOINTS = ['pelvis', 'spine1', 'spine2', 'spine3', 'neck', 'head', 'clavicle.L', 'clavicle.R', 'upperArm.L', 'upperArm.R', 'thigh.L', 'thigh.R'];

/**
 * Nearest-skin lookup on a 1 cm voxel grid around the torso: each voxel stores
 * the nearest skin vertex and its normal, so a collision test is one lookup.
 */
interface Skin {
  min: Vector3;
  size: number;
  dims: [number, number, number];
  near: Int32Array;
  ps: Vector3[];
  ns: Vector3[];
}

function buildSkin(lab: Lab, origin: Vector3, size = 0.01): Skin {
  const ps: Vector3[] = [];
  const ns: Vector3[] = [];
  for (const j of DRAPE_JOINTS) {
    for (const s of lab.restSurfaceOf(j, 0.2)) {
      ps.push(s.p.clone().sub(origin));
      ns.push(s.n.clone());
    }
  }
  const min = new Vector3(-0.32, -0.75, -0.3);
  const dims: [number, number, number] = [64, 115, 66];
  // Bucket vertices coarsely (4 cm), then each voxel scans nearby buckets.
  const B = 0.04;
  const buckets = new Map<number, number[]>();
  const bk = (x: number, y: number, z: number) => (x + 64) * 1e6 + (y + 64) * 1e3 + (z + 64);
  ps.forEach((p, i) => {
    const k = bk(Math.floor(p.x / B), Math.floor(p.y / B), Math.floor(p.z / B));
    let list = buckets.get(k);
    if (!list) buckets.set(k, (list = []));
    list.push(i);
  });
  const near = new Int32Array(dims[0] * dims[1] * dims[2]).fill(-1);
  const q = new Vector3();
  for (let ix = 0; ix < dims[0]; ix++)
    for (let iy = 0; iy < dims[1]; iy++)
      for (let iz = 0; iz < dims[2]; iz++) {
        q.set(min.x + (ix + 0.5) * size, min.y + (iy + 0.5) * size, min.z + (iz + 0.5) * size);
        const [bx, by, bz] = [Math.floor(q.x / B), Math.floor(q.y / B), Math.floor(q.z / B)];
        let best = -1;
        let d = Infinity;
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++)
            for (let dz = -1; dz <= 1; dz++) {
              const list = buckets.get(bk(bx + dx, by + dy, bz + dz));
              if (!list) continue;
              for (const i of list) {
                const e = ps[i]!.distanceToSquared(q);
                if (e < d) {
                  d = e;
                  best = i;
                }
              }
            }
        near[(ix * dims[1] + iy) * dims[2] + iz] = best;
      }
  return { min, size, dims, near, ps, ns };
}

export function nearest(skin: Skin, q: Vector3): { p: Vector3; n: Vector3 } | null {
  const ix = Math.floor((q.x - skin.min.x) / skin.size);
  const iy = Math.floor((q.y - skin.min.y) / skin.size);
  const iz = Math.floor((q.z - skin.min.z) / skin.size);
  const [X, Y, Z] = skin.dims;
  if (ix < 0 || iy < 0 || iz < 0 || ix >= X || iy >= Y || iz >= Z) return null;
  const i = skin.near[(ix * Y + iy) * Z + iz]!;
  return i < 0 ? null : { p: skin.ps[i]!, n: skin.ns[i]! };
}

/** Signed distance of `q` from the skin along the nearest vertex normal (+ = outside). */
export function skinGap(skin: Skin, q: Vector3): number {
  const s = nearest(skin, q);
  return s ? q.clone().sub(s.p).dot(s.n) : Infinity;
}

const skinCache = new Map<string, Skin>();
export function skinFor(lab: Lab): Skin {
  let s = skinCache.get(lab.bodyId);
  if (!s) {
    lab.set({}, [0, 0, 0]);
    s = buildSkin(lab, lab.pos('spine3'));
    skinCache.set(lab.bodyId, s);
  }
  return s;
}

export interface DrapeResult {
  points: Vector3[];
  lowestFront: number;
  minGap: number;
}

/**
 * Drapes a closed chain of total `length` with bead radius `radius` round the
 * neck, in the `spine3` frame. Returns the settled points (left-right
 * symmetric by construction: the chain is solved on the left half and mirrored
 * each step).
 */
export function drape(lab: Lab, length: number, radius: number, n = 96): DrapeResult {
  const skin = skinFor(lab);
  lab.set({}, [0, 0, 0]);
  const neck = lab.pos('neck').sub(lab.pos('spine3'));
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

  const collide = (p: Vector3) => {
    for (let k = 0; k < 3; k++) {
      const s = nearest(skin, p);
      if (!s) return;
      const gap = p.clone().sub(s.p).dot(s.n);
      if (gap < radius) p.addScaledVector(s.n, radius - gap);
      else return;
    }
  };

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
      for (const p of pts) collide(p);
      // Keep it symmetric: point i mirrors point n − i.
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
  for (let k = 0; k < 3; k++) for (const p of pts) collide(p);
  const front = pts.filter((p) => p.z > 0);
  return {
    points: pts,
    lowestFront: Math.min(...front.map((p) => p.y)),
    minGap: Math.min(...pts.map((p) => skinGap(skin, p))),
  };
}

/** Finds the chain length whose lowest front point is at `bottomY` (bisection). */
export function drapeTo(lab: Lab, bottomY: number, radius: number): DrapeResult & { length: number } {
  let lo = 0.5;
  let hi = 2.4;
  let best: DrapeResult & { length: number } = { ...drape(lab, (lo + hi) / 2, radius), length: (lo + hi) / 2 };
  for (let k = 0; k < 8; k++) {
    const mid = (lo + hi) / 2;
    const r = drape(lab, mid, radius);
    best = { ...r, length: mid };
    if (r.lowestFront > bottomY) lo = mid;
    else hi = mid;
  }
  return best;
}
