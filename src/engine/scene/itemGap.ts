import { Vector3, type BufferGeometry, type Mesh, type Object3D } from 'three';

/**
 * Points on an object's visible surfaces, in world space: every triangle's
 * corners and points along its edges at most `spacing` apart, so long thin
 * parts (shafts, blades) are sampled along their length. For audits, not
 * for drawing.
 */
export function surfaceSamples(root: Object3D, spacing = 0.01): Float32Array {
  root.updateWorldMatrix(true, true);
  const out: number[] = [];
  const v = [new Vector3(), new Vector3(), new Vector3()];
  const p = new Vector3();
  root.traverseVisible((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry as BufferGeometry;
    const pos = g.getAttribute('position');
    if (!pos) return;
    const index = g.getIndex();
    const count = index ? index.count : pos.count;
    for (let t = 0; t + 2 < count; t += 3) {
      for (let k = 0; k < 3; k++) v[k]!.fromBufferAttribute(pos, index ? index.getX(t + k) : t + k).applyMatrix4(mesh.matrixWorld);
      for (let e = 0; e < 3; e++) {
        const a = v[e]!;
        const b = v[(e + 1) % 3]!;
        const n = Math.max(1, Math.ceil(a.distanceTo(b) / spacing));
        for (let s = 0; s < n; s++) {
          p.lerpVectors(a, b, s / n);
          out.push(p.x, p.y, p.z);
        }
      }
    }
  });
  return Float32Array.from(out);
}

/** The smallest distance between two sets of sampled points (metres); 0 means they touch or cross. */
export function minGap(a: Float32Array, b: Float32Array): number {
  // Only the points of each set near the other's bounds can be nearest.
  const bounds = (s: Float32Array) => {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < s.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k]!, s[i + k]!);
        hi[k] = Math.max(hi[k]!, s[i + k]!);
      }
    }
    return { lo, hi };
  };
  const boxGap = (ba: ReturnType<typeof bounds>, bb: ReturnType<typeof bounds>) =>
    Math.hypot(...[0, 1, 2].map((k) => Math.max(0, ba.lo[k]! - bb.hi[k]!, bb.lo[k]! - ba.hi[k]!)));
  if (!a.length || !b.length) return Infinity;
  const ba = bounds(a);
  const bb = bounds(b);
  const near = (s: Float32Array, box: ReturnType<typeof bounds>, reach: number) => {
    const out: number[] = [];
    for (let i = 0; i < s.length; i += 3) {
      let inside = true;
      for (let k = 0; k < 3; k++) if (s[i + k]! < box.lo[k]! - reach || s[i + k]! > box.hi[k]! + reach) inside = false;
      if (inside) out.push(s[i]!, s[i + 1]!, s[i + 2]!);
    }
    return out;
  };
  // The nearest pair is within `reach` of the other set's bounds once the
  // best distance found is no more than `reach`; otherwise widen and repeat.
  let reach = boxGap(ba, bb) + 0.05;
  for (;;) {
    const na = near(a, bb, reach);
    const nb = near(b, ba, reach);
    let best = Infinity;
    for (let i = 0; i < na.length; i += 3) {
      for (let j = 0; j < nb.length; j += 3) {
        const d = (na[i]! - nb[j]!) ** 2 + (na[i + 1]! - nb[j + 1]!) ** 2 + (na[i + 2]! - nb[j + 2]!) ** 2;
        if (d < best) best = d;
      }
    }
    best = Math.sqrt(best);
    if (best <= reach) return best;
    reach = best === Infinity ? Infinity : best + 1e-6;
  }
}
