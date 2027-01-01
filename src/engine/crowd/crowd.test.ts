// @vitest-environment node
/**
 * Crowds of light copies (Roadmap 2, Phase 15.9): where the copies stand,
 * how a figure is baked into a light copy, and the crowd in a 3D download.
 */
import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, InstancedMesh, Mesh, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three';
import type { CrowdGroup } from '../../types/crowd';
import { bakeScene } from '../../export/modelExport';
import { CROWD_CLEAR, CROWD_GAP, CROWD_MAX, crowdSpots } from './crowdSpots';
import { CROWD_NAME, bakeCrowd, inCrowd } from './crowdExport';
import { CROWD_MATTE, clusterSimplify, lightCopy, mirrored } from './lightCopy';

const HOST: CrowdGroup = { id: 'c', name: 'The host', of: ['a', 'b', 'c'], at: [4, -8], width: 12, depth: 6, facing: 90, spread: 20, count: 40, seed: 7, mirror: true };

describe('crowd spots', () => {
  it('the same group gives the same spots; another seed, others', () => {
    expect(crowdSpots(HOST)).toEqual(crowdSpots({ ...HOST }));
    expect(crowdSpots({ ...HOST, seed: 8 })).not.toEqual(crowdSpots(HOST));
  });

  it('as many as asked, at most CROWD_MAX, each at least a gap from the next', () => {
    const spots = crowdSpots(HOST);
    expect(spots).toHaveLength(40);
    for (const [i, s] of spots.entries())
      for (const t of spots.slice(i + 1)) expect(Math.hypot(s.x - t.x, s.z - t.z)).toBeGreaterThanOrEqual(CROWD_GAP - 0.002);
    expect(crowdSpots({ ...HOST, width: 60, depth: 40, count: 500 }).length).toBeLessThanOrEqual(CROWD_MAX);
    expect(crowdSpots({ ...HOST, count: 0 })).toEqual([]);
  });

  it('within the area, turned to face its way, no further than the spread', () => {
    // Facing +X: the area's width runs along z, its depth along x.
    for (const s of crowdSpots(HOST)) {
      expect(Math.abs(s.x - 4)).toBeLessThanOrEqual(3.001);
      expect(Math.abs(s.z + 8)).toBeLessThanOrEqual(6.001);
      expect(Math.abs(s.turn - 90)).toBeLessThanOrEqual(20.01);
      expect(s.source).toBeGreaterThanOrEqual(0);
      expect(s.source).toBeLessThan(3);
    }
  });

  it('keeps clear of the composition\'s figures and of water', () => {
    const avoid = [[4, -8] as const, [4, -5] as const];
    const spots = crowdSpots(HOST, avoid, (x) => x < 6);
    expect(spots.length).toBeGreaterThan(10);
    for (const s of spots) {
      for (const [x, z] of avoid) expect(Math.hypot(s.x - x, s.z - z)).toBeGreaterThanOrEqual(CROWD_CLEAR - 0.002);
      expect(s.x).toBeLessThan(6);
    }
  });

  it('some copies mirrored when asked, none when not; every source used', () => {
    const spots = crowdSpots(HOST);
    expect(spots.some((s) => s.mirrored)).toBe(true);
    expect(spots.some((s) => !s.mirrored)).toBe(true);
    expect(crowdSpots({ ...HOST, mirror: false }).every((s) => !s.mirrored)).toBe(true);
    expect(new Set(spots.map((s) => s.source)).size).toBe(3);
  });
});

/** A unit sphere (or anything) as a piece: positions, normals, white. */
function pieceOf(geometry: BoxGeometry | SphereGeometry) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const P = Float32Array.from(g.getAttribute('position').array);
  const N = Float32Array.from(g.getAttribute('normal').array);
  const C = new Float32Array(P.length).fill(1);
  return { P, N, C, index: Uint32Array.from({ length: P.length / 3 }, (_, i) => i) };
}

const facesOut = (p: { P: Float32Array; index: Uint32Array }) => {
  let inward = 0;
  for (let t = 0; t < p.index.length; t += 3) {
    const [a, b, c] = [p.index[t]!, p.index[t + 1]!, p.index[t + 2]!].map((k) => new Vector3().fromArray(p.P, k * 3));
    const n = b!.clone().sub(a!).cross(c!.clone().sub(a!));
    const mid = a!.clone().add(b!).add(c!);
    if (n.dot(mid) <= 0) inward++;
  }
  return inward;
};

describe('light copies', () => {
  it('clustering shares vertices, drops triangles, and none turn inside out', () => {
    // As dense as a figure's skin (a vertex every centimetre or so).
    const sphere = pieceOf(new SphereGeometry(0.3, 160, 96));
    const simple = clusterSimplify(sphere, 0.04);
    expect(simple.index.length).toBeLessThan(sphere.index.length / 10);
    expect(simple.P.length).toBeLessThan(sphere.P.length / 5);
    expect(facesOut(simple)).toBe(0);
    // No triangle twice.
    const keys = new Set<string>();
    for (let t = 0; t < simple.index.length; t += 3) keys.add([...simple.index.slice(t, t + 3)].sort().join());
    expect(keys.size).toBe(simple.index.length / 3);
  });

  it('a thin sheet keeps both its faces apart (cloth seen from behind)', () => {
    const box = pieceOf(new BoxGeometry(0.6, 0.6, 0.004, 12, 12, 1));
    const simple = clusterSimplify(box, 0.03);
    let front = 0;
    let back = 0;
    for (let v = 0; v < simple.N.length / 3; v++) {
      if (simple.N[v * 3 + 2]! > 0.9) front++;
      if (simple.N[v * 3 + 2]! < -0.9) back++;
    }
    expect(front).toBeGreaterThan(20);
    expect(back).toBeGreaterThan(20);
  });

  it('a figure is baked in its own frame, matte and metal apart, its colours in its vertices', () => {
    const figure = new Group();
    const body = new Mesh(new SphereGeometry(0.3, 24, 16), new MeshStandardMaterial({ color: 0xff0000 }));
    body.position.set(0, 1, 0);
    const sword = new Mesh(new BoxGeometry(0.05, 0.8, 0.01), new MeshStandardMaterial({ color: 0xffffff, metalness: 1 }));
    sword.position.set(0.4, 1.2, 0.2);
    figure.add(body, sword);
    const here = lightCopy(figure);
    figure.position.set(5, 0, -3);
    figure.rotation.y = 1.1;
    const there = lightCopy(figure);
    expect(here.matte).not.toBeNull();
    expect(here.metal).not.toBeNull();
    expect(here.strands).toBe(0);
    expect(here.triangles).toBe((here.matte!.index!.count + here.metal!.index!.count) / 3);
    // Wherever the figure stands, its copy is the same.
    const a = here.metal!.getAttribute('position');
    const b = there.metal!.getAttribute('position');
    expect(b.count).toBe(a.count);
    for (let v = 0; v < a.count; v++) expect(Math.abs(b.getX(v) - a.getX(v)) + Math.abs(b.getY(v) - a.getY(v)) + Math.abs(b.getZ(v) - a.getZ(v))).toBeLessThan(1e-4);
    here.metal!.computeBoundingBox();
    expect(here.metal!.boundingBox!.max.x).toBeGreaterThan(0.41);
    // Red, baked.
    const colour = here.matte!.getAttribute('color');
    expect(colour.getX(0)).toBeGreaterThan(0.9);
    expect(colour.getY(0)).toBeLessThan(0.05);
    expect(CROWD_MATTE.vertexColors).toBe(true);
  });

  it('mirrored: left for right, wound the other way so it still faces out', () => {
    const figure = new Group();
    const m = new Mesh(new SphereGeometry(0.3, 16, 12), new MeshStandardMaterial());
    m.position.set(0.5, 1, 0);
    figure.add(m);
    const copy = lightCopy(figure).matte!;
    const flipped = mirrored(copy);
    const p = copy.getAttribute('position');
    const q = flipped.getAttribute('position');
    for (let v = 0; v < p.count; v += 7) {
      expect(q.getX(v)).toBeCloseTo(-p.getX(v), 5);
      expect(q.getY(v)).toBeCloseTo(p.getY(v), 5);
    }
    const centre = (g: typeof copy) => ({ P: Float32Array.from(g.getAttribute('position').array).map((x, i) => (i % 3 === 1 ? x - 1 : i % 3 === 0 ? x - (g === copy ? 0.5 : -0.5) : x)), index: Uint32Array.from(g.index!.array) });
    expect(facesOut(centre(flipped))).toBe(facesOut(centre(copy)));
  });
});

describe('a crowd in the 3D download', () => {
  it('one mesh a copy, where every copy stands, its shade; nothing of the crowd baked as a plain mesh', () => {
    const scene = new Group();
    const figure = new Mesh(new BoxGeometry(0.4, 1.7, 0.3), new MeshStandardMaterial());
    figure.position.y = 0.85;
    scene.add(figure);
    const root = new Group();
    root.name = CROWD_NAME;
    const copies = new InstancedMesh(new BoxGeometry(0.4, 1.7, 0.3), CROWD_MATTE, 5);
    copies.name = 'crowd:c';
    for (let i = 0; i < 5; i++) {
      copies.matrix.makeTranslation(i * 2, 0.85, -6);
      copies.setMatrixAt(i, copies.matrix);
      copies.setColorAt(i, CROWD_MATTE.color.clone().multiplyScalar(0.8 + i * 0.05));
    }
    copies.matrix.identity();
    root.add(copies);
    root.position.x = 1;
    scene.add(root);
    expect(inCrowd(copies)).toBe(true);
    expect(inCrowd(figure)).toBe(false);

    const crowd = bakeCrowd(scene)!;
    expect(crowd.meshes).toBe(1);
    const out = crowd.root.children[0] as InstancedMesh;
    expect(out.count).toBe(5);
    const m = copies.matrix.clone();
    out.getMatrixAt(3, m);
    // The crowd group's own place is carried into each copy.
    const at = new Vector3().setFromMatrixPosition(m);
    expect(at.distanceTo(new Vector3(7, 0.85, -6))).toBeLessThan(1e-6);
    expect(out.instanceColor!.getX(4)).toBeCloseTo(1, 5);

    const { root: baked } = bakeScene(scene, { viewFrom: new Vector3(0, 1.5, 5) });
    const plain: string[] = [];
    let instanced = 0;
    baked.traverse((o) => {
      if (o instanceof InstancedMesh) instanced++;
      else if (o instanceof Mesh) plain.push(o.name);
    });
    expect(instanced).toBe(1);
    expect(plain).not.toContain('crowd:c');
    expect(baked.getObjectByName('Crowd')).toBeTruthy();

    root.visible = false;
    expect(bakeCrowd(scene)).toBeNull();
  });
});
