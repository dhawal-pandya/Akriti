// @vitest-environment node
import { Mesh, Raycaster, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { ASSET_MAP } from '../../data/assets/catalogue';
import { ROCK_SHAPES, STONE as STONE_SHAPE } from '../../data/assets/rocks';
import { HOLD_SURFACES } from '../../data/presets/handShapes';
import { BATTLE_BUILDERS, STONE, rockGeometry } from './battleBuilders';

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

  it('every builder builds', () => {
    for (const [id, build] of Object.entries(BATTLE_BUILDERS)) {
      const g = build();
      expect(g.children.length, id).toBeGreaterThan(0);
      expect(ASSET_MAP.has(id), `${id} in the catalogue`).toBe(true);
    }
  });
});
