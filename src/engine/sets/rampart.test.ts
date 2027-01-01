import { describe, expect, it } from 'vitest';
import { Box3, Group, InstancedMesh, type Mesh, type MeshStandardMaterial, type Object3D } from 'three';
import { SET_MAP } from '../../data/sets/sets';
import { rampartGround, rampartMeshes, rampartPlan } from './rampart';
import { waterEdge } from './water';
import { bakeSet } from './setExport';
import { SET_GROUP } from '../rendering/capture';

const GATES = SET_MAP.get('lanka-gates')!;
const R = GATES.rampart!;

const triangles = (objects: Object3D[]) =>
  objects.reduce((n, o) => {
    const g = (o as Mesh).geometry;
    const t = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    return n + t * ((o as InstancedMesh).count ?? 1);
  }, 0);

describe('Lanka’s rampart and gate (Phase 15.9)', () => {
  it('stands well behind the stage, its moat before it, the bridge crossing the moat to the gate', () => {
    const plan = rampartPlan(R);
    expect(R.back - GATES.stage).toBeGreaterThan(25);
    // The wall's runs meet the gate tower either side, and reach the wall's ends.
    expect(plan.runs[0]![0]).toBe(-R.half);
    expect(plan.runs[1]![1]).toBe(R.half);
    expect(plan.runs[0]![1]).toBeCloseTo(plan.tower.x - plan.tower.half, 6);
    expect(plan.runs[1]![0]).toBeCloseTo(plan.tower.x + plan.tower.half, 6);
    // Bastions along the wall, never inside the gate tower, one at each end.
    for (const b of plan.bastions) expect(Math.abs(b.x - plan.tower.x) - b.r).toBeGreaterThan(plan.tower.half);
    expect(plan.bastions.filter((b) => Math.abs(b.x) === R.half)).toHaveLength(2);
    // The gate tower far taller than the wall; the gateway within it.
    expect(plan.tower.top).toBeGreaterThan(R.height * 2);
    expect(plan.gateway.half).toBeLessThan(plan.tower.half - 2);
    expect(plan.gateway.crown).toBeLessThan(plan.tower.portal - 2);
    // The moat runs before the wall, between it and the stage; the bridge spans it, the stage clear of it.
    const water = GATES.water!;
    const place = { water, turn: 0, seed: GATES.seed };
    expect(waterEdge(0, 0, place)).toBeGreaterThan(20);
    expect(waterEdge(plan.tower.x, -water.distance - 3, place)).toBeLessThan(0);
    expect(waterEdge(plan.tower.x, -R.back + 0.5, place)).toBeGreaterThan(0);
    expect(plan.bridge!.from).toBeLessThan(-(water.distance + water.width!));
    expect(plan.bridge!.to).toBeGreaterThan(-water.distance);
    expect(plan.bridge!.to).toBeLessThan(-GATES.stage);
  });

  it('keeps a crowd out of the wall and the moat, but lets it through the gateway and over the bridge', () => {
    const plan = rampartPlan(R);
    const g = rampartGround(R, 0);
    expect(g.clear(0, -10)).toBe(true);
    expect(g.clear(-20, -R.back - 2)).toBe(false);
    expect(g.clear(plan.bastions[0]!.x, plan.bastions[0]!.z + 1)).toBe(false);
    expect(g.clear(plan.tower.x + plan.tower.half - 1, -R.back + 1)).toBe(false);
    // In the gateway and on the bridge: standing on the deck, not in the water under it.
    expect(g.clear(plan.tower.x, -R.back - 2)).toBe(true);
    expect(g.floor(plan.tower.x, -R.back - 2)).toBeGreaterThan(0);
    const mid = (plan.bridge!.from + plan.bridge!.to) / 2;
    expect(g.floor(plan.tower.x + 1, mid)).toBeGreaterThan(0);
    expect(g.floor(plan.tower.x + plan.bridge!.half + 2, mid)).toBeNull();
    expect(g.floor(0, -10)).toBeNull();
    // Turned with the backdrop: the gate a quarter round is where the wall was.
    const turned = rampartGround(R, 90);
    expect(turned.clear(-R.back - 2, -20)).toBe(false);
    expect(turned.clear(-R.back - 2, -plan.tower.x)).toBe(true);
  });

  it('is built in a few meshes, its details instanced, taking no taps and casting no shadow; lighter drawn, lighter built', () => {
    const full = rampartMeshes(R, false);
    const light = rampartMeshes(R, true);
    const labels = new Set(full.meshes.map((m) => m.userData.label as string));
    for (const l of ['Rampart', 'Rampart: merlons', 'Rampart: gems', 'Gate tower: pavilions', 'Rampart: pennants']) expect(labels.has(l), l).toBe(true);
    expect(full.meshes.length).toBeLessThan(20);
    const all = new Box3();
    for (const m of full.meshes) {
      m.updateMatrixWorld(true);
      all.union(new Box3().setFromObject(m));
      expect((m as Mesh).castShadow).toBe(false);
      expect((m as Mesh).name).toBe('akriti-set-hall');
    }
    // Behind the stage, the gate tower at its height.
    expect(all.max.z).toBeLessThan(-GATES.stage);
    expect(all.max.y).toBeGreaterThan(R.gate.tower - 0.5);
    const fullTris = triangles(full.meshes);
    expect(fullTris).toBeLessThan(400_000);
    expect(triangles(light.meshes)).toBeLessThan(fullTris * 0.8);
    expect(light.meshes.some((m) => m.userData.label === 'Rampart: gems')).toBe(false);
    // The gold, stone and white weathered in their vertex colours.
    const gold = full.meshes.find((m) => (m as Mesh).material && ((m as Mesh).material as MeshStandardMaterial).vertexColors) as Mesh;
    expect(gold.geometry.getAttribute('color')).toBeTruthy();
    full.dispose();
    light.dispose();
  });

  it('goes into a model export as drawn, its weathering kept', () => {
    const built = rampartMeshes(R, true);
    const set = new Group();
    set.name = SET_GROUP;
    set.add(...built.meshes);
    const scene = new Group().add(set);
    const out = bakeSet(scene)!;
    const names = out.root.children.map((m) => m.name);
    expect(names).toContain('Rampart');
    expect(names).toContain('Rampart: merlons');
    const weathered = out.root.children.filter((m) => m.name === 'Rampart' && ((m as Mesh).material as MeshStandardMaterial).vertexColors);
    expect(weathered.length).toBeGreaterThan(0);
    built.dispose();
  });
});
