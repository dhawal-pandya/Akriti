// @vitest-environment node
import { Box3, Mesh, Raycaster, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { ASSET_MAP, ASSETS, searchAssets } from '../../data/assets/catalogue';
import { ROCK_SHAPES, STONE as STONE_SHAPE } from '../../data/assets/rocks';
import { HOLD_SURFACES } from '../../data/presets/handShapes';
import { BATTLE_BUILDERS, STONE, TREE_GRIP, limb, rockGeometry } from './battleBuilders';
import { WEAPON_BUILDERS } from './weaponBuilders';

const verts = (g: BufferGeometry) => {
  const p = g.getAttribute('position');
  return Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(p, i));
};

describe('the vanaras’ rocks (Phase 15.3)', () => {
  for (const [name, shape] of Object.entries(ROCK_SHAPES))
    it(`${name}: built the same every time, coloured, and quick`, () => {
      const t = performance.now();
      const a = rockGeometry(shape);
      const ms = performance.now() - t;
      const b = rockGeometry(shape);
      expect(Array.from(a.getAttribute('position').array)).toEqual(Array.from(b.getAttribute('position').array));
      expect(a.getAttribute('color').count).toBe(a.getAttribute('position').count);
      expect(ms, 'ms to build').toBeLessThan(400);
    });

  for (const [name, shape] of Object.entries(ROCK_SHAPES))
    for (const [which, face] of Object.entries(shape.faces))
      it(`${name}: the ${which} hand's face is flat where the catalogue says, a palm wide, nothing standing out past it`, () => {
        const mesh = new Mesh(rockGeometry(shape), STONE);
        const at = new Vector3(...face!.at);
        const n = new Vector3(...face!.normal).normalize();
        // Nothing of the rock beyond the face's plane.
        for (const p of verts(mesh.geometry)) expect(p.clone().sub(at).dot(n)).toBeLessThan(1e-4);
        // The face is there under the palm and round it: a ray in from just outside meets it on the plane, with the face's own normal.
        const across = new Vector3(n.y, -n.x, 0).lengthSq() > 0.1 ? new Vector3(n.y, -n.x, 0).normalize() : new Vector3(1, 0, 0);
        const side = n.clone().cross(across).normalize();
        for (const [du, dv] of [[0, 0], [0.045, 0], [-0.045, 0], [0, 0.045], [0, -0.045]] as const) {
          const from = at.clone().addScaledVector(across, du).addScaledVector(side, dv).addScaledVector(n, 0.02);
          const hit = new Raycaster(from, n.clone().negate(), 0, 0.1).intersectObject(mesh)[0];
          expect(hit, `face at ${du},${dv}`).toBeDefined();
          expect(Math.abs(hit!.distance - 0.02), `flat at ${du},${dv}`).toBeLessThan(0.001);
        }
      });

  it('the catalogue’s brace points are the rocks’ faces', () => {
    expect(ASSET_MAP.get('boulder')!.points!.brace!.at).toEqual(ROCK_SHAPES.boulder.faces.brace!.at);
    expect(ASSET_MAP.get('slab')!.points!.brace!.at).toEqual(ROCK_SHAPES.slab.faces.brace!.at);
    expect(ASSET_MAP.get('mountain-peak')!.points!.brace!.at).toEqual(ROCK_SHAPES.peak.faces.brace!.at);
  });

  it('the hand stone fits the fist: within the Clasp’s ball except on its free side', () => {
    const r = HOLD_SURFACES.clasp.radius;
    expect(STONE_SHAPE.within!.radius).toBe(r);
    for (const p of verts(rockGeometry(STONE_SHAPE))) if (p.y < STONE_SHAPE.within!.free) expect(p.length()).toBeLessThanOrEqual(r + 1e-6);
  });

  it('the tree’s bark and its limbs face outwards (not wound inside out)', () => {
    const [trunk] = BATTLE_BUILDERS['uprooted-tree']!().children as Mesh[];
    const bough = limb([new Vector3(0, 0, 0), new Vector3(0, 0.5, 0), new Vector3(0, 1, 0)], 0.05, 0.01);
    for (const [name, geometry] of [['trunk', trunk!.geometry], ['a limb', bough]] as const) {
      const p = verts(geometry.index ? geometry.toNonIndexed() : geometry);
      let out = 0;
      let all = 0;
      for (let i = 0; i + 2 < p.length; i += 3) {
        const [a, b, c] = [p[i]!, p[i + 1]!, p[i + 2]!];
        const n = b.clone().sub(a).cross(c.clone().sub(a));
        if (n.lengthSq() < 1e-14) continue;
        // Outward: away from the axis (both run up Y, near it).
        const centre = a.clone().add(b).add(c).divideScalar(3);
        all++;
        if (n.dot(new Vector3(centre.x, 0, centre.z)) > 0) out++;
      }
      expect(out / all, `${name}: faces turned out`).toBeGreaterThan(0.97);
    }
  });

  it('the trunk under the hands is the Log hold’s: its ridges within the hold’s circle, and there round it', () => {
    const [trunk] = BATTLE_BUILDERS['uprooted-tree']!().children as Mesh[];
    const R = HOLD_SURFACES.log.radius;
    let max = 0;
    for (const p of verts(trunk!.geometry)) if (p.y > TREE_GRIP[0] + 0.05 && p.y < TREE_GRIP[1] - 0.05) max = Math.max(max, Math.hypot(p.x, p.z));
    expect(max).toBeLessThanOrEqual(R);
    expect(max).toBeGreaterThan(R - 0.005);
  });

  it('every builder builds', () => {
    for (const [id, build] of Object.entries(BATTLE_BUILDERS)) {
      const g = build();
      expect(g.children.length, id).toBeGreaterThan(0);
      expect(ASSET_MAP.has(id), `${id} in the catalogue`).toBe(true);
    }
  });
});

describe('the rakshasas’ harpoon (Phase 15.9)', () => {
  const build = () => {
    const g = WEAPON_BUILDERS.bhindipala!();
    g.updateMatrixWorld(true);
    return g;
  };

  it('is short and heavy-headed: its tip where the catalogue says, its iron ahead of the hand', () => {
    const g = build();
    const box = new Box3().setFromObject(g);
    const tip = ASSET_MAP.get('bhindipala')!.points!.tip!.at;
    expect(box.max.y).toBeCloseTo(tip[1], 2);
    // A short javelin: about a metre and a fifth, held near its balance.
    expect(box.max.y - box.min.y).toBeGreaterThan(1.05);
    expect(box.max.y - box.min.y).toBeLessThan(1.3);
    // The iron (head, weight, socket and bands) mostly ahead of the fist, as the Nitiprakasika has it.
    let ahead = 0;
    let behind = 0;
    g.traverse((o) => {
      if (!(o instanceof Mesh) || (o.material as { name?: string }).name !== 'iron') return;
      const b = new Box3().setFromObject(o);
      const size = b.getSize(new Vector3());
      const volume = size.x * size.y * size.z;
      if (b.getCenter(new Vector3()).y > 0) ahead += volume;
      else behind += volume;
    });
    expect(ahead).toBeGreaterThan(behind * 4);
  });

  it('has a broad head, barbed: two barbs swept back either side, wider than the socket', () => {
    const g = build();
    const head = new Box3();
    g.traverse((o) => {
      if (o instanceof Mesh && new Box3().setFromObject(o).min.y > 0.54) head.union(new Box3().setFromObject(o));
    });
    expect(head.max.x - head.min.x).toBeGreaterThan(0.1);
    // Mirrored about the shaft.
    expect(head.max.x + head.min.x).toBeCloseTo(0, 3);
  });

  it('is found by what it is called', () => {
    for (const q of ['harpoon', 'bhindipala', 'javelin']) expect(searchAssets(q, ASSETS).map((a) => a.id), q).toContain('bhindipala');
  });
});
