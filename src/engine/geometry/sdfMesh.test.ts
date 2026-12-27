import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { capsule, ellipsoid, meshSdf, smax, smin } from './sdfMesh';

/** Every edge shared by exactly two triangles (a closed surface), and each triangle's normal. */
function audit(geo: ReturnType<typeof meshSdf>) {
  const idx = geo.index!.array;
  const pos = geo.getAttribute('position');
  const edges = new Map<string, number>();
  const outward: number[] = [];
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    const tri = [idx[t]!, idx[t + 1]!, idx[t + 2]!];
    for (let e = 0; e < 3; e++) {
      const [u, v] = [tri[e]!, tri[(e + 1) % 3]!];
      const key = u < v ? `${u}-${v}` : `${v}-${u}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
    a.fromBufferAttribute(pos, tri[0]!);
    b.fromBufferAttribute(pos, tri[1]!);
    c.fromBufferAttribute(pos, tri[2]!);
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    outward.push(n.dot(a.clone().add(b).add(c)));
  }
  return { open: [...edges.values()].filter((k) => k !== 2).length, inward: outward.filter((d) => d < 0).length };
}

describe('meshing shapes given as distances (Phase 13.5)', () => {
  it('meshes a sphere: closed, every triangle facing out, the vertices on the surface', () => {
    const r = 0.1;
    const geo = meshSdf((x, y, z) => Math.hypot(x, y, z) - r, { min: [-0.12, -0.12, -0.12], max: [0.12, 0.12, 0.12], cell: 0.006, project: 2 });
    const pos = geo.getAttribute('position');
    expect(pos.count).toBeGreaterThan(500);
    let worst = 0;
    for (let i = 0; i < pos.count; i++) worst = Math.max(worst, Math.abs(Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i)) - r));
    expect(worst).toBeLessThan(0.0002);
    const { open, inward } = audit(geo);
    expect(open).toBe(0);
    expect(inward).toBe(0);
  });

  it('fills hollows when asked: a shell with a pocket inside meshes only its outside', () => {
    // A ball with a smaller ball taken out of its middle: two surfaces, or one when solid.
    const sdf = (x: number, y: number, z: number) => Math.max(Math.hypot(x, y, z) - 0.08, -(Math.hypot(x, y, z) - 0.04));
    const box = { min: [-0.1, -0.1, -0.1] as [number, number, number], max: [0.1, 0.1, 0.1] as [number, number, number], cell: 0.005 };
    const hollow = meshSdf(sdf, box).getAttribute('position');
    const solid = meshSdf(sdf, { ...box, solid: true }).getAttribute('position');
    let inner = 0;
    for (let i = 0; i < solid.count; i++) if (Math.hypot(solid.getX(i), solid.getY(i), solid.getZ(i)) < 0.06) inner++;
    expect(inner).toBe(0);
    expect(solid.count).toBeLessThan(hollow.count * 0.85);
  });

  it('blends and carves: a smooth union stays closed, a subtraction opens a hollow', () => {
    const sdf = (x: number, y: number, z: number) =>
      smax(smin(ellipsoid(x, y, z, [0, 0, 0], [0.08, 0.06, 0.07]), capsule(x, y, z, [0, 0, 0], [0.1, 0.02, 0], 0.02, 0.012), 0.02), -(Math.hypot(x, y - 0.06, z) - 0.02), 0.004);
    const geo = meshSdf(sdf, { min: [-0.12, -0.1, -0.1], max: [0.14, 0.1, 0.1], cell: 0.004 });
    expect(audit(geo).open).toBe(0);
    // The carved hollow on top: nothing left at the very top of the ellipsoid.
    const pos = geo.getAttribute('position');
    let top = -Infinity;
    for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i)) < 0.004 && Math.abs(pos.getZ(i)) < 0.004) top = Math.max(top, pos.getY(i));
    expect(top).toBeLessThan(0.059);
  });
});
