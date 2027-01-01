import { describe, expect, it } from 'vitest';
import { Box3, Color, Group, InstancedMesh, Mesh, Raycaster, Vector3, type MeshStandardMaterial, type Object3D } from 'three';
import { SETS } from '../../data/sets/sets';
import { GROUND_LOOKS } from '../../data/sets/grounds';
import { hallMeshes, hallPlan } from './hall';
import { bakeSet } from './setExport';
import { SET_GROUP } from '../rendering/capture';

const courts = SETS.filter((s) => s.hall);

const count = (objects: Object3D[]) => objects.reduce((n, o) => n + ((o as Mesh).geometry?.getAttribute('position').count ?? 0) * ((o as InstancedMesh).count ?? 1), 0);

describe('a pillared hall round a court (Phase 15.7)', () => {
  it('stands in the courts, on paving', () => {
    expect(courts.map((s) => s.id).sort()).toEqual(['ayodhya-court', 'mithila-court']);
    for (const s of courts) {
      expect(GROUND_LOOKS[s.ground].slabs, s.id).toBe(true);
      expect(s.relief, s.id).toBe(0);
      // Its walls well inside the nearest painted panel.
      const h = s.hall!;
      const reach = Math.hypot(h.width + h.depth, h.back + h.depth);
      for (const p of s.panels) expect(p.radius - reach, `${s.id}: ${p.kind}`).toBeGreaterThan(10);
    }
  });

  it('keeps its pillars clear of the stage, two rows deep on three sides, the front open', () => {
    for (const s of courts) {
      const h = s.hall!;
      const plan = hallPlan(h);
      for (const p of plan.pillars) {
        // Round the court: behind it or to either side, never in it.
        expect(p.z <= -h.back + 1e-6 || Math.abs(p.x) >= h.width - 1e-6, `${s.id} ${p.x},${p.z}`).toBe(true);
        expect(p.z, `${s.id}: nothing in front`).toBeLessThanOrEqual(h.front + 1e-6);
        expect(Math.hypot(p.x, p.z), `${s.id} ${p.x},${p.z}`).toBeGreaterThanOrEqual(s.stage);
      }
      // Mirror-symmetric about the middle.
      const key = (x: number, z: number) => `${x.toFixed(2)},${z.toFixed(2)}`;
      const spots = new Set(plan.pillars.map((p) => key(p.x, p.z)));
      for (const p of plan.pillars) expect(spots.has(key(-p.x + 0, p.z)), `${s.id} mirror of ${p.x},${p.z}`).toBe(true);
      // The rows inside are shaded, the front ones in the open; the spacing near what is asked.
      const front = plan.pillars.filter((p) => p.shade === 1);
      expect(front.length * 2).toBe(plan.pillars.length);
      const back = front.filter((p) => p.along === 'x').sort((a, b) => a.x - b.x);
      expect(Math.abs(back[1]!.x - back[0]!.x - h.spacing)).toBeLessThan(0.4);
    }
  });

  it('is built once for every pillar, standing on its floor, taking no taps and casting no shadow', () => {
    for (const s of courts) {
      const h = s.hall!;
      const plan = hallPlan(h);
      const built = hallMeshes(h, false);
      const instanced = built.meshes.filter((m): m is InstancedMesh => m instanceof InstancedMesh && m.userData.label === 'Hall: pillars');
      expect(instanced.length).toBeGreaterThan(1);
      for (const m of instanced) expect(m.count).toBe(plan.pillars.length);
      const all = new Box3();
      for (const m of built.meshes) {
        m.updateMatrixWorld(true);
        all.union(new Box3().setFromObject(m));
        expect((m as Mesh).castShadow, s.id).toBe(false);
        const hits: unknown[] = [];
        (m as Mesh).raycast(new Raycaster(new Vector3(0, 2, 20), new Vector3(0, 0, -1)), hits as never);
        expect(hits).toHaveLength(0);
      }
      expect(all.min.y).toBeGreaterThanOrEqual(-0.01);
      expect(all.max.y).toBeCloseTo(plan.roof + 1.2, 0);
      expect(all.max.x).toBeLessThan(h.width + h.depth + 1.2);
      expect(all.min.z).toBeGreaterThan(-(h.back + h.depth + 1.2));
      // Garlands on the front rows.
      expect(built.meshes.some((m) => m.userData.label === 'Hall: garlands')).toBe(true);
      // Drawn lighter: no garlands, no pavilions on the parapet.
      const light = hallMeshes(h, true);
      expect(light.meshes.some((m) => m.userData.label === 'Hall: garlands')).toBe(false);
      expect(count(light.meshes)).toBeLessThan(count(built.meshes));
      built.dispose();
      light.dispose();
    }
  });

  it('goes into a model export as drawn: its stone’s colour, its gilding’s shine', () => {
    const h = SETS.find((s) => s.id === 'ayodhya-court')!.hall!;
    const built = hallMeshes(h, false);
    const set = new Group();
    set.name = SET_GROUP;
    set.add(...built.meshes);
    const baked = bakeSet(new Group().add(set))!;
    const names = baked.root.children.map((m) => m.name);
    expect(names).toContain('Hall');
    expect(names.filter((n) => n === 'Hall: pillars').length).toBeGreaterThan(1);
    // A pillar's stone keeps its colour, those inside shaded; the gilt parts keep their metal.
    const pillars = baked.root.children.filter((m) => m.name === 'Hall: pillars') as Mesh[];
    const stone = new Color(h.stone);
    const colours = pillars.flatMap((m) => {
      const c = m.geometry.getAttribute('color');
      return c ? [new Color(c.getX(0), c.getY(0), c.getZ(0))] : [];
    });
    expect(colours.some((c) => Math.abs(c.r - stone.r) < 0.02 && Math.abs(c.b - stone.b) < 0.02)).toBe(true);
    expect(pillars.some((m) => (m.material as MeshStandardMaterial).metalness === 1)).toBe(true);
    built.dispose();
  });
});
