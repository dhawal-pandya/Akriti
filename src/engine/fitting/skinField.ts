import { Vector3 } from 'three';

/**
 * Nearest-skin lookup on a 1 cm voxel grid around the torso (origin: spine3):
 * each voxel stores the nearest skin point and its normal, so a collision test
 * is one lookup. Built from `FitInput.surface`.
 */
export interface SkinField {
  min: Vector3;
  size: number;
  dims: [number, number, number];
  near: Int32Array;
  ps: Vector3[];
  ns: Vector3[];
}

export function buildSkinField(surface: Float64Array, size = 0.01): SkinField {
  const ps: Vector3[] = [];
  const ns: Vector3[] = [];
  for (let i = 0; i < surface.length; i += 6) {
    ps.push(new Vector3(surface[i], surface[i + 1], surface[i + 2]));
    ns.push(new Vector3(surface[i + 3], surface[i + 4], surface[i + 5]));
  }
  const min = new Vector3(-0.32, -0.75, -0.3);
  const dims: [number, number, number] = [64, 115, 66];
  // Bucket points coarsely (4 cm), then each voxel scans nearby buckets.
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
        const bx = Math.floor(q.x / B);
        const by = Math.floor(q.y / B);
        const bz = Math.floor(q.z / B);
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

export function nearest(skin: SkinField, q: Vector3): { p: Vector3; n: Vector3 } | null {
  const ix = Math.floor((q.x - skin.min.x) / skin.size);
  const iy = Math.floor((q.y - skin.min.y) / skin.size);
  const iz = Math.floor((q.z - skin.min.z) / skin.size);
  const [X, Y, Z] = skin.dims;
  if (ix < 0 || iy < 0 || iz < 0 || ix >= X || iy >= Y || iz >= Z) return null;
  const i = skin.near[(ix * Y + iy) * Z + iz]!;
  return i < 0 ? null : { p: skin.ps[i]!, n: skin.ns[i]! };
}

/** Signed distance of `q` from the skin along the nearest point's normal (+ = outside). */
export function skinGap(skin: SkinField, q: Vector3): number {
  const s = nearest(skin, q);
  return s ? q.clone().sub(s.p).dot(s.n) : Infinity;
}

/** Pushes `p` out along the skin normal until it is `radius` clear (up to 3 lookups). */
export function pushOut(skin: SkinField, p: Vector3, radius: number): void {
  for (let k = 0; k < 3; k++) {
    const s = nearest(skin, p);
    if (!s) return;
    const gap = p.clone().sub(s.p).dot(s.n);
    if (gap < radius) p.addScaledVector(s.n, radius - gap);
    else return;
  }
}
