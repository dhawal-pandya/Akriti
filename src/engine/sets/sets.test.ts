import { beforeEach, describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { airHorizon, DUST_COLOUR, HOURS, hourPreset, sunDirection, SUN_DISTANCE } from '../../data/sets/hours';
import { Color } from 'three';
import { defaultSceneSet, SET_MAP, SETS } from '../../data/sets/sets';
import { GROUND_LOOKS } from '../../data/sets/grounds';
import { blankProject, captureProject, loadIntoStores } from '../../features/projects/projectDocument';
import { parseJsonText, parseProjectDocument } from '../../persistence/migrations';
import { useFigureStore } from '../../store/figureStore';
import { clearHistory, markHistoryBoundary, redo, undo } from '../../store/historyStore';
import { useProjectStore } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { GROUND_KINDS, SET_HOURS, type SceneSet } from '../../types/set';
import { groundGeometry, groundHeight, groundRings, GROUND_RADIUS } from './ground';
import { fbm2, ringNoise, rng } from './noise';
import { columnTheta, panelBase, panelLayout, panelRidge } from './panels';
import { scatterPlan } from './scatter';
import { figureSpots, fogFar, panelHaze, panelsToDraw } from './SetScene';
import { chooseSet, setSetGround, setSetHaze, setSetHour, setSetSun, setSetTurn, varySet } from '../../features/sets/setActions';
import { SCENE_TEMPLATE_MAP } from '../../data/scenes/sceneTemplates';
import { bakeScene } from '../../export/modelExport';
import { Group, InstancedMesh, Mesh, MeshStandardMaterial, BoxGeometry } from 'three';
import { SET_GROUP } from '../rendering/capture';
import { scatterMeshes } from './scatter';
import { bakeSet, inSet } from './setExport';

/** Phase 15: a set is scene data — saved, undone, exported — and drawn the same for the same seed. */

const field = SET_MAP.get('lanka-field')!;
const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();
const fig = () => useFigureStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  const t = '2027-01-01T00:00:00.000Z';
  useProjectStore.setState({ id: 'p1', name: 'Sets', createdAt: t, updatedAt: t });
  loadIntoStores(blankProject(), { persisted: false, restoreCamera: false });
  clearHistory();
  markHistoryBoundary();
});

const roundTrip = () => parseProjectDocument(parseJsonText(JSON.stringify(captureProject())));

describe('the set as data', () => {
  it('starts as the studio grey (no set) in a new project', () => {
    expect(fig().set).toBeNull();
    expect(captureProject().scene.set).toBeNull();
  });

  it('is saved with the project and comes back exactly', () => {
    const set: SceneSet = { ...defaultSceneSet(field), hour: 'dusk', sunFrom: 120, haze: 0.7, seed: 4242 };
    fig().setSet(set);
    const back = roundTrip();
    expect(back.scene.set).toEqual(set);
    useFigureStore.setState(initialFigure, true);
    loadIntoStores(back, { persisted: true, restoreCamera: false });
    expect(fig().set).toEqual(set);
  });

  it('is undone and redone with the rest of the scene', () => {
    fig().setSet(defaultSceneSet(field));
    markHistoryBoundary();
    fig().setSet({ ...defaultSceneSet(field), hour: 'night' });
    undo();
    expect(fig().set?.hour).toBe(field.hour);
    undo();
    expect(fig().set).toBeNull();
    redo();
    expect(fig().set?.id).toBe('lanka-field');
  });

  it('opens files saved before sets in the studio, and refuses a broken set', () => {
    const doc = JSON.parse(JSON.stringify(captureProject()));
    delete doc.scene.set;
    expect(parseProjectDocument(parseJsonText(JSON.stringify(doc))).scene.set).toBeNull();
    for (const bad of [{ hour: 'teatime' }, { haze: 2 }, { ground: 'lava' }, { seed: -1 }, { detail: 'max' }, { turn: 400 }, { extra: 1 }]) {
      const broken = JSON.parse(JSON.stringify(doc));
      broken.scene.set = { ...defaultSceneSet(field), ...bad };
      expect(() => parseProjectDocument(parseJsonText(JSON.stringify(broken)))).toThrow();
    }
  });

  it('gives every set a note of its sources', () => {
    for (const def of SETS) expect(def.note, def.id).toMatch(/Valmiki|Bhagavata|Mahabharata|Purana/);
  });

  it('has sets with their own ids, each valid as saved data', () => {
    expect(new Set(SETS.map((s) => s.id)).size).toBe(SETS.length);
    for (const def of SETS) {
      fig().setSet(defaultSceneSet(def));
      expect(roundTrip().scene.set?.id).toBe(def.id);
    }
    expect(Object.keys(HOURS).sort()).toEqual([...SET_HOURS].sort());
    expect(Object.keys(GROUND_LOOKS).sort()).toEqual([...GROUND_KINDS].sort());
  });
});

describe('seeded noise', () => {
  it('is the same for the same seed and different for another', () => {
    const a = rng(7);
    const b = rng(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(fbm2(1.3, 2.7, 5)).toBe(fbm2(1.3, 2.7, 5));
    expect(fbm2(1.3, 2.7, 5)).not.toBe(fbm2(1.3, 2.7, 6));
  });

  it('comes back to where it started round a ring (no seam)', () => {
    expect(ringNoise(0, 9, 3)).toBeCloseTo(ringNoise(1, 9, 3), 10);
    expect(ringNoise(0.001, 9, 3)).toBeCloseTo(ringNoise(0, 9, 3), 2);
  });
});

describe('the ground', () => {
  it('is level on the stage, so poses stand exactly as on the studio floor', () => {
    for (const [x, z] of [
      [0, 0],
      [3, -4],
      [-field.stage + 0.01, 0],
    ] as const) {
      expect(groundHeight(x, z, field, 17)).toBe(0);
    }
  });

  it('rolls beyond the stage, never below the floor, within its relief', () => {
    let highest = 0;
    for (let a = 0; a < 360; a += 7) {
      const t = (a * Math.PI) / 180;
      for (const r of [field.stage + 12, 40, 70]) {
        const h = groundHeight(Math.sin(t) * r, Math.cos(t) * r, field, 17);
        expect(h).toBeGreaterThanOrEqual(0);
        expect(h).toBeLessThanOrEqual(field.relief * 1.41);
        highest = Math.max(highest, h);
      }
    }
    expect(highest).toBeGreaterThan(field.relief * 0.5);
    expect(groundHeight(30, 20, field, 17)).not.toBe(groundHeight(30, 20, field, 18));
  });

  it('is a grid facing up, reaching past the backdrop', () => {
    const g = groundGeometry(field, 17, 48);
    const n = g.getAttribute('normal');
    for (let i = 0; i < n.count; i++) expect(n.getY(i)).toBeGreaterThan(0.5);
    const rings = groundRings(field.stage);
    expect(rings.at(-1)).toBe(GROUND_RADIUS);
    expect(Math.max(...field.panels.map((p) => p.radius))).toBeLessThan(GROUND_RADIUS);
    // Facing up: each triangle's winding turns anticlockwise seen from above.
    const p = g.getAttribute('position');
    const idx = g.getIndex()!;
    const v = [new Vector3(), new Vector3(), new Vector3()];
    for (let t = 0; t < idx.count; t += 3 * 97) {
      for (let k = 0; k < 3; k++) v[k]!.fromBufferAttribute(p, idx.getX(t + k));
      const normal = new Vector3().subVectors(v[1]!, v[0]!).cross(new Vector3().subVectors(v[2]!, v[0]!));
      expect(normal.y).toBeGreaterThan(0);
    }
  });
});

describe('the painted backdrop', () => {
  const city = field.panels.find((p) => p.kind === 'city')!;
  const layout = panelLayout(city, field, false);

  it('stands where its arc says, its canvas within the GPU’s limits', () => {
    expect(columnTheta(layout, layout.width)).toBeCloseTo(((city.arc!.at - city.arc!.width / 2) * Math.PI) / 180);
    expect(columnTheta(layout, 0)).toBeCloseTo(((city.arc!.at + city.arc!.width / 2) * Math.PI) / 180);
    for (const p of field.panels) {
      const l = panelLayout(p, field, false);
      expect(l.width).toBeLessThanOrEqual(4096);
      expect(l.height).toBeLessThanOrEqual(1024);
      expect(l.yBottom).toBeLessThan(0);
      const light = panelLayout(p, field, true);
      expect(light.width).toBeLessThanOrEqual(l.width / 2 + 64);
    }
  });

  it('stands on the ground: its foot under each column is the ground’s height there', () => {
    const base = panelBase(layout, field, 17);
    const x = Math.floor(layout.width / 3);
    const t = columnTheta(layout, x + 0.5);
    expect(base[x]).toBeCloseTo(groundHeight(Math.sin(t) * layout.radius, Math.cos(t) * layout.radius, field, 17), 5);
  });

  it('turned, still stands on the ground: the foot under each column is the ground’s height where it now stands', () => {
    const base = panelBase(layout, field, 17, -42);
    const x = Math.floor(layout.width / 3);
    const t = columnTheta(layout, x + 0.5) - (42 * Math.PI) / 180;
    expect(base[x]).toBeCloseTo(groundHeight(Math.sin(t) * layout.radius, Math.cos(t) * layout.radius, field, 17), 5);
    expect(panelBase(layout, field, 17, 0)).toEqual(panelBase(layout, field, 17));
  });

  it('stands Lanka straight behind Ravana as the Rama and Ravana piece is seen (your note, 1 Jan)', () => {
    const piece = SCENE_TEMPLATE_MAP.get('deity.rama-ravana')!;
    expect(piece.set?.id).toBe('lanka-field');
    const [cx, , cz] = piece.camera!.position;
    const [rx, , rz] = piece.figures.find((f) => f.name === 'Ravana')!.at!;
    // Where the line from the camera through Ravana meets the city's panel.
    const dx = rx - cx;
    const dz = rz - cz;
    const len = Math.hypot(dx, dz);
    const [ux, uz] = [dx / len, dz / len];
    const b = cx * ux + cz * uz;
    const d = -b + Math.sqrt(b * b - (cx * cx + cz * cz - layout.radius ** 2));
    const seen = (Math.atan2(cx + ux * d, cz + uz * d) * 180) / Math.PI;
    const heart = city.arc!.at + (piece.set!.turn ?? 0);
    expect(Math.abs(((seen - heart + 540) % 360) - 180)).toBeLessThan(3);
  });

  it('stands Kishkindha’s highest boulder hill behind the wrestlers as Rama shoots Vali is seen (your note, 1 Jan)', () => {
    const forest = SET_MAP.get('kishkindha-forest')!;
    const hills = forest.panels.find((p) => p.kind === 'boulders')!;
    const hillLayout = panelLayout(hills, forest, false);
    const piece = SCENE_TEMPLATE_MAP.get('deity.rama-vali')!;
    expect(piece.set?.id).toBe('kishkindha-forest');
    const [cx, , cz] = piece.camera!.position;
    const at = (name: string) => piece.figures.find((f) => f.name === name)!.at!;
    const [wx, wz] = [(at('Vali')[0] + at('Sugriva')[0]) / 2, (at('Vali')[2] + at('Sugriva')[2]) / 2];
    const len = Math.hypot(wx - cx, wz - cz);
    const [ux, uz] = [(wx - cx) / len, (wz - cz) / len];
    const b = cx * ux + cz * uz;
    const d = -b + Math.sqrt(b * b - (cx * cx + cz * cz - hillLayout.radius ** 2));
    const seen = (Math.atan2(cx + ux * d, cz + uz * d) * 180) / Math.PI;
    const top = hills.peaks!.reduce((m, p) => (p.height > m.height ? p : m));
    const peak = (columnTheta(hillLayout, top.at * hillLayout.width) * 180) / Math.PI + (piece.set!.turn ?? 0);
    // Within half the peak's width of the line through the wrestlers.
    expect(Math.abs(((seen - peak + 540) % 360) - 180)).toBeLessThan((top.width * hills.arc!.width) / 2);
    // A phone keeps the hills, not the painted forest.
    expect(panelsToDraw(forest, true).map((i) => forest.panels[i]!.kind).sort()).toEqual(['boulders', 'hills']);
    expect(forest.note).toMatch(/Kishkindha Kanda 14/);
  });

  it('draws Trikuta: three peaks, the middle one highest, coming down to the ground at the arc’s ends', () => {
    const ridge = panelRidge(city, layout, 99);
    const at = (u: number) => ridge[Math.floor(u * (layout.width - 1))]!;
    expect(at(0)).toBeLessThan(0.05);
    expect(at(1)).toBeLessThan(0.05);
    const peaks = city.peaks!.map((p) => at(p.at));
    expect(peaks[1]).toBeGreaterThan(peaks[0]!);
    expect(peaks[1]).toBeGreaterThan(peaks[2]!);
    // The saddles between the peaks lie well below them.
    expect(at((city.peaks![0]!.at + 0.38) / 2 + 0.02)).toBeLessThan(peaks[0]! * 0.85);
    // The city's summit is level for its walls.
    const summit = [0.42, 0.46, 0.5, 0.54, 0.58].map(at);
    expect(Math.max(...summit) - Math.min(...summit)).toBeLessThan(city.height * 0.05);
    expect(panelRidge(city, layout, 99)).toEqual(ridge);
  });

  it('keeps the two farthest panels in a lighter set, and hazes the far more than the near', () => {
    expect(panelsToDraw(field, false)).toHaveLength(field.panels.length);
    const light = panelsToDraw(field, true);
    expect(light).toHaveLength(2);
    expect(light.every((i) => field.panels[i]!.kind !== 'trees')).toBe(true);
    expect(panelHaze(0.6, 0.5)).toBeGreaterThan(panelHaze(0.2, 0.5));
    expect(panelHaze(0.4, 1)).toBeGreaterThan(panelHaze(0.4, 0));
    expect(fogFar(1)).toBeLessThan(fogFar(0));
  });
});

describe('the light by the hour', () => {
  it('puts the key light where the sun stands in the sky', () => {
    for (const hour of SET_HOURS) {
      const p = hourPreset({ hour, sunFrom: 70 });
      const dir = new Vector3(...p.key.position).normalize();
      const sun = new Vector3(...sunDirection(hour, 70));
      expect(dir.distanceTo(sun)).toBeLessThan(1e-9);
      expect(new Vector3(...p.key.position).length()).toBeCloseTo(SUN_DISTANCE);
      expect(Math.asin(sun.y) * (180 / Math.PI)).toBeCloseTo(HOURS[hour].elevation, 6);
      // The fill comes from the other side.
      expect(p.fill!.position[0] * sun.x + p.fill!.position[2] * sun.z).toBeLessThan(0);
    }
  });

  it('is brightest at noon and dimmest at night, low and long at dawn and dusk', () => {
    expect(hourPreset({ hour: 'noon', sunFrom: 0 }).key.intensity).toBeGreaterThan(hourPreset({ hour: 'night', sunFrom: 0 }).key.intensity * 2);
    expect(HOURS.dawn.elevation).toBeLessThan(10);
    expect(HOURS.dusk.elevation).toBeLessThan(10);
    expect(sunDirection('noon', 90)[0]).toBeGreaterThan(0);
    expect(sunDirection('noon', 0)[2]).toBeGreaterThan(0);
  });
});

describe('the scatter', () => {
  it('is the same for the same seed, keeps clear of where figures stand, and rests on the ground', () => {
    const avoid = [
      [0, 0],
      [2, -1],
    ] as const;
    const a = scatterPlan(field, 17, avoid);
    expect(scatterPlan(field, 17, avoid)).toEqual(a);
    expect(scatterPlan(field, 18, avoid)).not.toEqual(a);
    expect(a.pebbles.length).toBeGreaterThan(field.scatter.pebbles * 0.8);
    expect(a.arrows.length).toBeGreaterThan(0);
    for (const arrow of a.arrows) for (const [x, z] of avoid) expect(Math.hypot(arrow.x - x, arrow.z - z)).toBeGreaterThan(0.9);
    // After a battle: rocks and broken boughs, well clear of the figures' feet.
    expect(a.rocks.length).toBeGreaterThan(field.scatter.rocks * 0.6);
    expect(a.branches.length).toBeGreaterThan(field.scatter.branches * 0.5);
    for (const thing of [...a.rocks, ...a.branches]) for (const [x, z] of avoid) expect(Math.hypot(thing.x - x, thing.z - z)).toBeGreaterThan(1.1);
    for (const stone of a.pebbles) {
      expect(Math.abs(stone.y - groundHeight(stone.x, stone.z, field, 17))).toBeLessThan(0.05);
    }
  });
});

describe('changing the set', () => {
  it('chooses a set at its own hour, changes it in place, and undoes each step', () => {
    chooseSet('lanka-field');
    expect(fig().set).toEqual(defaultSceneSet(field));
    setSetHour('dawn');
    setSetGround('sand');
    setSetSun(200);
    expect(fig().set).toMatchObject({ hour: 'dawn', ground: 'sand', sunFrom: -160 });
    setSetHaze(1.7);
    expect(fig().set?.haze).toBe(1);
    expect(fig().set?.turn).toBe(0);
    setSetTurn(200.4);
    expect(fig().set?.turn).toBe(-160);
    undo();
    expect(fig().set?.turn).toBe(0);
    const before = fig().set!.seed;
    varySet(() => 0.5);
    expect(fig().set!.seed).not.toBe(before);
    undo();
    expect(fig().set!.seed).toBe(before);
    chooseSet(null);
    expect(fig().set).toBeNull();
    undo();
    expect(fig().set?.id).toBe('lanka-field');
    chooseSet('no-such-set');
    expect(fig().set?.id).toBe('lanka-field');
  });

  it('does nothing to a scene without a set', () => {
    setSetHour('night');
    varySet();
    expect(fig().set).toBeNull();
  });
});

describe('the set in the 3D model', () => {
  const sceneWithSet = () => {
    const scene = new Group();
    const set = new Group();
    set.name = SET_GROUP;
    set.userData.setName = field.name;
    const ground = new Mesh(groundGeometry(field, 17, 48), new MeshStandardMaterial());
    ground.name = 'akriti-set-ground';
    ground.userData = { ground: 'trampled', seed: 17 };
    set.add(ground);
    const scatter = scatterMeshes(scatterPlan(field, 17, []), 'trampled');
    for (const m of scatter.meshes) set.add(m);
    scene.add(set);
    const figure = new Group();
    figure.name = 'figure:f1';
    figure.userData.figureId = 'f1';
    figure.add(new Mesh(new BoxGeometry(0.3, 1.8, 0.2), new MeshStandardMaterial()));
    scene.add(figure);
    return { scene, set, scatter };
  };

  it('comes as its own group: the ground coloured in its vertices, stones, grass and arrows', () => {
    const { scene, scatter } = sceneWithSet();
    const baked = bakeSet(scene)!;
    expect(baked.root.name).toBe(`Set: ${field.name}`);
    const names = baked.root.children.map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(['Ground', 'Stones', 'Grass', 'Spent arrows', 'Rocks', 'Broken branches']));
    const ground = baked.root.getObjectByName('Ground') as Mesh;
    expect(ground.geometry.getAttribute('color').count).toBe(ground.geometry.getAttribute('position').count);
    // Only the bigger stones are kept.
    const stones = baked.root.getObjectByName('Stones') as Mesh;
    const pebbles = scatter.meshes.find((m) => m.name === 'akriti-set-pebbles') as InstancedMesh;
    expect(stones.geometry.getAttribute('position').count).toBeLessThan(pebbles.count * 60);
    expect(stones.geometry.getAttribute('position').count).toBeGreaterThan(0);
    scatter.dispose();
  });

  it('is left out of the figures, and out of the model when hidden', () => {
    const { scene, set } = sceneWithSet();
    const baked = bakeScene(scene, { viewFrom: new Vector3(0, 1.6, 4) });
    const groups = baked.root.children.map((c) => c.name);
    expect(groups.filter((n) => n.startsWith('Set'))).toHaveLength(1);
    const figureGroup = baked.root.children.find((c) => !c.name.startsWith('Set'))!;
    figureGroup.traverse((o) => expect(inSet(o)).toBe(false));
    expect(figureGroup.children).toHaveLength(1);
    set.visible = false;
    expect(bakeSet(scene)).toBeNull();
    expect(bakeScene(scene, { viewFrom: new Vector3(0, 1.6, 4) }).root.children.some((c) => c.name.startsWith('Set'))).toBe(false);
  });
});

describe('the air', () => {
  it('thickens the horizon towards dust with the dust and the haze, the same colour for sky, fog and panels', () => {
    const clear = airHorizon('noon', 0, 0.5);
    expect(clear.getHexString()).toBe(new Color(HOURS.noon.horizon).getHexString());
    const dusty = airHorizon('noon', 0.6, 0.5);
    const hazier = airHorizon('noon', 0.6, 1);
    const dust = new Color(DUST_COLOUR);
    const towards = (c: Color) => Math.hypot(c.r - dust.r, c.g - dust.g, c.b - dust.b);
    expect(towards(dusty)).toBeLessThan(towards(clear));
    expect(towards(hazier)).toBeLessThan(towards(dusty));
  });

  it('keeps the scatter clear of the figures standing, not of riders (their animal stands for them)', () => {
    const at = (x: number, z: number, rides?: string) => ({ position: [x, 0, z] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], scale: 1, ...(rides ? { rides } : {}) });
    expect(figureSpots([at(0.2, -1.3), at(2.74, 0.1), at(2, 2, 'horse')])).toEqual([
      [0, -1.5],
      [2.5, 0],
    ]);
  });
});
