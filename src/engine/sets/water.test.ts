import { describe, expect, it } from 'vitest';
import { Group, Mesh, MeshStandardMaterial, ShaderLib, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { SET_MAP, SETS } from '../../data/sets/sets';
import type { WaterDef } from '../../data/sets/waters';
import { SET_GROUP } from '../rendering/capture';
import { groundGeometry, groundHeight } from './ground';
import { grovePlan } from './grove';
import { scatterPlan } from './scatter';
import { bakeSet } from './setExport';
import { carve, waterEdge, waterGeometry, waterLifeMeshes, waterMaterial, waterPlan } from './water';
import { columnTheta, panelLayout } from './panels';

/** Phase 15.5: water in a set — where it lies, the bed carved under it, its surface and what grows in it. */

const river = SET_MAP.get('river-dawn')!;
const sea = SET_MAP.get('sea-shore')!;
const pool = SET_MAP.get('kaliya-pool')!;
const ocean = SET_MAP.get('ocean-of-milk')!;
const place = (water: WaterDef, turn = 0, seed = 5) => ({ water, turn, seed });
const DEG = Math.PI / 180;
/** A point `d` metres out from the stage's middle, `angle` degrees round (0 towards the camera). */
const out = (angle: number, d: number): [number, number] => [Math.sin(angle * DEG) * d, Math.cos(angle * DEG) * d];

describe('where the water lies', () => {
  it('is water beyond its shore and land before it, for each kind', () => {
    const w = river.water!;
    expect(waterEdge(0, 0, place(w))).toBeGreaterThan(0);
    // A river's near bank is never nearer than its distance: it bends away, not into the stage.
    for (let across = -60; across <= 60; across += 5) {
      const [x, z] = out(w.at, w.distance - 0.5);
      expect(waterEdge(x + Math.cos(w.at * DEG) * across, z - Math.sin(w.at * DEG) * across, place(w))).toBeGreaterThan(0);
    }
    expect(waterEdge(...out(w.at, w.distance + w.width! * 0.9), place(w))).toBeLessThan(0);
    expect(waterEdge(...out(sea.water!.at, 60), place(sea.water!))).toBeLessThan(0);
    expect(waterEdge(...out(sea.water!.at + 180, 20), place(sea.water!))).toBeGreaterThan(0);
    // The Kaliya pool is all round the figures; the ocean of milk is everywhere.
    expect(waterEdge(0, 0, place(pool.water!))).toBeLessThan(-5);
    expect(waterEdge(0, 0, place(ocean.water!))).toBeLessThan(0);
    expect(waterEdge(150, -200, place(ocean.water!))).toBeLessThan(0);
  });

  it('turns with the backdrop', () => {
    const w = sea.water!;
    const [x, z] = out(w.at + 40, 30);
    expect(waterEdge(x, z, place(w, 40))).toBeCloseTo(waterEdge(...out(w.at, 30), place(w, 0)), 1);
    expect(waterEdge(x, z, place(w, 40))).toBeLessThan(0);
  });
});

describe('the ground under and round the water', () => {
  it('is cut to a bed below the water, deepening from the shore, its banks sloping up to the land', () => {
    const w = river.water!;
    expect(carve(1, -0.01, w)).toBeLessThan(w.level);
    expect(carve(1, -8, w)).toBeLessThan(carve(1, -1, w));
    expect(carve(1, 1, w)).toBeLessThan(carve(1, 2, w));
    expect(carve(0.2, 30, w)).toBe(0.2);
    const [x, z] = out(w.at, w.distance + w.width! / 2);
    expect(groundHeight(x, z, river, river.seed)).toBeLessThan(w.level - 0.5);
  });

  it('keeps every set’s stage level, unless the water covers it', () => {
    for (const def of SETS) {
      for (const [x, z] of [[0, 0], out(30, def.stage * 0.9), out(200, def.stage * 0.9), out(300, def.stage * 0.5)] as [number, number][]) {
        const wet = def.water && waterEdge(x, z, place(def.water, 0, def.seed)) <= 0;
        if (!wet) expect(groundHeight(x, z, def, def.seed), def.id).toBe(0);
        else expect(groundHeight(x, z, def, def.seed), def.id).toBeLessThan(def.water!.level);
      }
    }
  });

  it('is wet along the water’s edge', () => {
    const g = groundGeometry({ ...sea, turn: 0 }, sea.seed, 96);
    const wet = g.getAttribute('wet');
    const pos = g.getAttribute('position');
    let near = 0;
    let far = 0;
    for (let i = 0; i < pos.count; i++) {
      const e = waterEdge(pos.getX(i), pos.getZ(i), place(sea.water!, 0, sea.seed));
      if (e > 0.2 && e < 1) near = Math.max(near, wet.getX(i));
      if (e > 12) far = Math.max(far, wet.getX(i));
    }
    expect(near).toBeGreaterThan(0.5);
    expect(far).toBe(0);
    expect(groundGeometry(SET_MAP.get('lanka-field')!, 17, 96).getAttribute('wet')).toBeUndefined();
  });
});

describe('the water’s surface', () => {
  it('is drawn only over the water, shallow at its edge and deep away from it', () => {
    const p = place(river.water!, 0, river.seed);
    const bed = (x: number, z: number) => groundHeight(x, z, river, river.seed);
    const g = waterGeometry(p, river.stage, bed, false);
    const shore = g.getAttribute('shore');
    const index = g.getIndex()!;
    // No triangle far inland (a quad is kept whole where any corner is wet), and far fewer than a whole disc.
    for (let i = 0; i < index.count; i += 3) {
      expect(Math.min(shore.getX(index.getX(i)), shore.getX(index.getX(i + 1)), shore.getX(index.getX(i + 2)))).toBeLessThan(6);
    }
    expect(index.count / 6).toBeLessThan(shore.count * 0.6);
    const colour = g.getAttribute('color');
    let edge = -1;
    let mid = -1;
    for (let i = 0; i < shore.count; i++) {
      if (edge < 0 && shore.getX(i) < -0.05 && shore.getX(i) > -0.6) edge = i;
      if (mid < 0 && shore.getX(i) < -12) mid = i;
    }
    // Deeper water is darker.
    expect(colour.getY(mid)).toBeLessThan(colour.getY(edge));
    const light = waterGeometry(p, river.stage, bed, true);
    expect(light.getAttribute('position').count).toBeLessThan(g.getAttribute('position').count);
  });

  it('rides in frozen swells on an ocean, calm round the figures', () => {
    const p = place(ocean.water!, 0, ocean.seed);
    const g = waterGeometry(p, ocean.stage, (x, z) => groundHeight(x, z, ocean, ocean.seed), false);
    const pos = g.getAttribute('position');
    let calm = 0;
    let rough = 0;
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getZ(i));
      const dy = Math.abs(pos.getY(i) - ocean.water!.level);
      if (r < ocean.stage * 0.5) calm = Math.max(calm, dy);
      else if (r > 20 && r < 40) rough = Math.max(rough, dy);
    }
    expect(calm).toBeLessThan(1e-6);
    expect(rough).toBeGreaterThan(0.1);
  });

  it('is patched into the material at three’s own places', () => {
    const m = waterMaterial(sea.water!);
    const shader = { vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader, uniforms: {} } as unknown as WebGLProgramParametersWithUniforms;
    m.onBeforeCompile(shader, {} as WebGLRenderer);
    expect(shader.vertexShader).toContain('vShore = shore;');
    expect(shader.fragmentShader).toContain('akritiFoam');
    expect(shader.fragmentShader).toContain('uRipple');
    expect(shader.fragmentShader).toMatch(/fres[\s\S]*#include <opaque_fragment>/);
    expect(shader.uniforms.uReflect).toBeTruthy();
  });
});

describe('what grows in the water and keeps out of it', () => {
  const lake: WaterDef = { kind: 'lake', look: 'lake', at: 180, distance: 10, width: 30, level: -0.3, waves: 0.1, lotus: 140, reeds: 50 };
  const p = place(lake, 0, 9);
  const relief = { stage: 7, relief: 1.5, water: lake };
  const groundAt = (x: number, z: number) => groundHeight(x, z, relief, 9);

  it('floats lotuses in the water and stands reeds along its bank, the same from the same seed, fewer when lighter', () => {
    const plan = waterPlan(p, 7, groundAt, false, []);
    expect(plan.lotus.length).toBeGreaterThan(80);
    expect(plan.lotus.every((l) => waterEdge(l.x, l.z, p) < -0.4 && l.y === lake.level)).toBe(true);
    expect(new Set(plan.lotus.map((l) => l.kind))).toEqual(new Set([0, 1, 2]));
    expect(plan.reeds.length).toBeGreaterThan(30);
    expect(plan.reeds.every((r) => waterEdge(r.x, r.z, p) >= -0.9 && waterEdge(r.x, r.z, p) <= 1.4)).toBe(true);
    expect(waterPlan(p, 7, groundAt, false, [])).toEqual(plan);
    expect(waterPlan(p, 7, groundAt, true, []).lotus.length).toBeLessThan(plan.lotus.length * 0.6);
    const spot = [plan.lotus[0]!.x, plan.lotus[0]!.z] as const;
    expect(waterPlan(p, 7, groundAt, false, [spot]).lotus.some((l) => Math.hypot(l.x - spot[0], l.z - spot[1]) < 1)).toBe(false);
  });

  it('keeps the forest and what lies about on dry ground', () => {
    for (const def of [river, sea]) {
      const w = place(def.water!, 0, def.seed);
      const scatter = scatterPlan(def, def.seed, []);
      for (const kind of ['pebbles', 'grass', 'rocks', 'branches'] as const) for (const s of scatter[kind]) expect(waterEdge(s.x, s.z, w), `${def.id} ${kind}`).toBeGreaterThan(0.25);
      for (const t of grovePlan(def, def.seed, 0, false, []).trees) expect(waterEdge(t.x, t.z, w), def.id).toBeGreaterThan(1.5);
    }
  });

  it('goes into the 3D model: the water, coloured by its depth, and its lotuses and reeds', () => {
    const plan = waterPlan(p, 7, groundAt, false, []);
    const life = waterLifeMeshes(plan);
    const set = new Group();
    set.name = SET_GROUP;
    const mesh = new Mesh(waterGeometry(p, 7, groundAt, false), waterMaterial(lake));
    mesh.name = 'akriti-set-water';
    set.add(mesh, ...life.meshes);
    const baked = bakeSet(new Group().add(set))!.root;
    const names = baked.children.map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(['Water', 'Lotus pads', 'Lotus flowers', 'Lotus buds', 'Reeds']));
    const out = baked.children.find((c) => c.name === 'Water') as Mesh;
    expect(out.geometry.getAttribute('color')).toBeTruthy();
    expect(out.geometry.getAttribute('shore')).toBeUndefined();
    expect((out.material as MeshStandardMaterial).vertexColors).toBe(true);
    life.dispose();
  });
});

describe('the sets by the water', () => {
  it('stand no painted panel in the water', () => {
    for (const def of SETS.filter((d) => d.water)) {
      for (const panel of def.panels) {
        const layout = panelLayout(panel, def, false);
        for (let x = 0; x < layout.width; x += 16) {
          const t = columnTheta(layout, x + 0.5);
          const e = waterEdge(Math.sin(t) * layout.radius, Math.cos(t) * layout.radius, place(def.water!, 0, def.seed));
          expect(e, `${def.id} ${panel.kind} at column ${x}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('give the river and lake sets their water in view behind the figures, the sea’s and the ocean’s beyond the stage', () => {
    for (const id of ['river-dawn', 'chitrakuta', 'panchavati', 'pampa', 'kailasa', 'sea-shore']) {
      const def = SET_MAP.get(id)!;
      const w = def.water!;
      // Some water within 40 m straight behind the figures (the default camera looks that way).
      let nearest = Infinity;
      for (let d = def.stage; d < 60; d += 1) {
        for (const a of [150, 165, 180, 195, 210]) if (waterEdge(...out(a, d), place(w, 0, def.seed)) < 0) nearest = Math.min(nearest, d);
      }
      expect(nearest, id).toBeLessThan(40);
      // The land before it lies low enough to see it over from a standing eye.
      const [x, z] = out(180, def.stage + 3);
      expect(groundHeight(x, z, def, def.seed), id).toBeLessThan(0.6);
    }
    // Over the sea at night the figures are in the air, the sea far below.
    const night = SET_MAP.get('night-sea')!;
    expect(night.water!.level).toBeLessThan(-20);
    expect(groundHeight(0, 0, night, night.seed)).toBeLessThan(night.water!.level);
  });
});
