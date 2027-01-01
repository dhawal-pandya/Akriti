import { describe, expect, it } from 'vitest';
import { Box3, Color, Group, InstancedMesh, Mesh, Raycaster, Vector3, type MeshStandardMaterial, type Object3D } from 'three';
import { SETS } from '../../data/sets/sets';
import { GROUND_LOOKS } from '../../data/sets/grounds';
import { hallMeshes, hallPlan, interiorMeshes, interiorPlan } from './hall';
import { bakeSet } from './setExport';
import { SET_GROUP } from '../rendering/capture';

const courts = SETS.filter((s) => s.hall);

const count = (objects: Object3D[]) => objects.reduce((n, o) => n + ((o as Mesh).geometry?.getAttribute('position').count ?? 0) * ((o as InstancedMesh).count ?? 1), 0);

describe('a pillared hall round a court (Phase 15.7)', () => {
  it('stands in the courts, on paving', () => {
    expect(courts.map((s) => s.id).sort()).toEqual(['mithila-court']);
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
    const h = SETS.find((s) => s.id === 'mithila-court')!.hall!;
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
    built.dispose();
    // Ayodhya's gilding keeps its metal; its flames' glow is left out.
    const inside = interiorMeshes(SETS.find((s) => s.id === 'ayodhya-court')!.interior!, false);
    const indoors = new Group();
    indoors.name = SET_GROUP;
    indoors.add(...inside.meshes);
    const bakedIn = bakeSet(new Group().add(indoors))!;
    expect(bakedIn.root.children.some((m) => m.name === 'Hall: pillars' && ((m as Mesh).material as MeshStandardMaterial).metalness === 1)).toBe(true);
    expect(bakedIn.root.children.every((m) => ((m as Mesh).material as { isShaderMaterial?: boolean }).isShaderMaterial !== true)).toBe(true);
    inside.dispose();
  });
});

describe('a hall indoors: Ayodhya’s durbar (your note, 1 Jan)', () => {
  const def = SETS.find((s) => s.id === 'ayodhya-court')!;
  const d = def.interior!;

  it('is indoors, not a court: roofed and walled, on marble', () => {
    expect(def.hall).toBeUndefined();
    expect(GROUND_LOOKS[def.ground].slabs).toBe(true);
    const plan = interiorPlan(d);
    expect(plan.ceiling).toBeGreaterThan(d.height);
    // Pillars in their rows either side of the nave, inside the walls, mirrored.
    for (const p of plan.pillars) {
      expect(Math.abs(p.x)).toBeGreaterThanOrEqual(d.rows[0]! - 1e-6);
      expect(Math.abs(p.x)).toBeLessThan(d.width - 0.5);
      expect(p.z).toBeGreaterThan(-d.back);
      expect(p.z).toBeLessThan(d.front);
    }
    const key = (x: number, z: number) => `${x.toFixed(2)},${z.toFixed(2)}`;
    const spots = new Set(plan.pillars.map((p) => key(p.x, p.z)));
    for (const p of plan.pillars) expect(spots.has(key(-p.x + 0, p.z))).toBe(true);
  });

  it('faces its walls and ceiling inward, so a camera drawn back through a wall still sees in', () => {
    const built = interiorMeshes(d, false);
    const plan = interiorPlan(d);
    let walls = 0;
    let ceiling = 0;
    const v = [new Vector3(), new Vector3(), new Vector3()];
    for (const m of built.meshes as Mesh[]) {
      const name = (m.material as MeshStandardMaterial).color?.getHexString();
      const g = m.geometry;
      const pos = g.getAttribute('position');
      // The walls' and the ceiling's own surfaces (those lit by the light bounced indoors), not the beams and frames on them.
      if (!(m.material as MeshStandardMaterial).isMeshStandardMaterial || m instanceof InstancedMesh || !(m.material as MeshStandardMaterial).emissive?.getHex()) continue;
      for (let t = 0; t + 2 < pos.count; t += 3) {
        for (let k = 0; k < 3; k++) v[k]!.fromBufferAttribute(pos, t + k);
        const n = new Vector3().subVectors(v[1]!, v[0]!).cross(new Vector3().subVectors(v[2]!, v[0]!));
        if (n.lengthSq() < 1e-12) continue;
        n.normalize();
        const c = v[0]!.clone().add(v[1]!).add(v[2]!).divideScalar(3);
        // A triangle on a wall's plane or the ceiling's.
        const onSide = Math.abs(Math.abs(c.x) - d.width) < 1e-3 && Math.abs(n.x) > 0.99;
        const onEnd = (Math.abs(c.z + d.back) < 1e-3 || Math.abs(c.z - d.front) < 1e-3) && Math.abs(n.z) > 0.99;
        const onTop = Math.abs(c.y - plan.ceiling) < 1e-3 && Math.abs(n.y) > 0.99;
        if (onSide) expect(n.x * c.x, `wall ${name}`).toBeLessThan(0);
        if (onEnd) expect(n.z * (c.z - (d.front - d.back) / 2), `wall ${name}`).toBeLessThan(0);
        if (onTop) expect(n.y, 'ceiling').toBeLessThan(0);
        walls += onSide || onEnd ? 1 : 0;
        ceiling += onTop ? 1 : 0;
      }
    }
    expect(walls).toBeGreaterThan(20);
    expect(ceiling).toBeGreaterThan(1);
    built.dispose();
  });

  it('keeps the nave clear before the throne: its lamps hang in the aisles; drawn lighter, no lamps or garlands', () => {
    const built = interiorMeshes(d, false);
    const glows = (built.meshes as Mesh[]).filter((m) => (m.material as { isShaderMaterial?: boolean }).isShaderMaterial);
    expect(glows.length).toBe(1);
    const pos = glows[0]!.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i += 7) expect(Math.abs(pos.getX(i))).toBeGreaterThan(d.rows[0]!);
    const light = interiorMeshes(d, true);
    expect((light.meshes as Mesh[]).some((m) => (m.material as { isShaderMaterial?: boolean }).isShaderMaterial)).toBe(false);
    expect(light.meshes.some((m) => m.userData.label === 'Hall: garlands')).toBe(false);
    built.dispose();
    light.dispose();
  });
});
