import { beforeEach, describe, expect, it } from 'vitest';
import { Box3, Euler, Group, Quaternion, Raycaster, Vector3, type Mesh, type Object3D, type PointLight } from 'three';
import { ASSET_MAP, ASSETS, standsAlone } from '../../data/assets/catalogue';
import { DIPA, NAUKA, PADUKA, PINAKA, PROP_SURFACES, VILAKKU } from '../../data/assets/props';
import { SET_MAP } from '../../data/sets/sets';
import { waterEdge } from '../../engine/sets/water';
import { PROP_BUILDERS } from '../../engine/attachments/propBuilders';
import { instantiateAsset } from '../../engine/attachments/proceduralAssets';
import { useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import { RATHA } from '../../data/assets/props';
import { floatOnWater, yokeHorses } from './propActions';
import { allFigures, figureData } from '../figures/compositionActions';
import { blankProject, captureProject, loadIntoStores } from '../projects/projectDocument';
import { parseJsonText, parseProjectDocument } from '../../persistence/migrations';
import { bakeScene } from '../../export/modelExport';
import { clearHistory, redo, undo } from '../../store/historyStore';
import '../../store/selectionGuard';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { placeInScene, propTop, standOnProp } from './attachmentActions';

/**
 * Built props (Roadmap 2, Phase 15.7): each prop's top is where the catalogue
 * says, and a figure is placed on it.
 */

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();
const initialComposition = useCompositionStore.getState();
const fig = () => useFigureStore.getState();

beforeEach(() => {
  useCompositionStore.setState(initialComposition, true);
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  clearHistory();
});

/** The first surface of the prop met going straight down (or up) from (x, y, z). */
function hitFrom(root: Object3D, x: number, y: number, z: number, dir: -1 | 1): number | null {
  root.updateMatrixWorld(true);
  const ray = new Raycaster(new Vector3(x, y, z), new Vector3(0, dir, 0));
  const meshes: Mesh[] = [];
  root.traverse((o) => (o as Mesh).isMesh && meshes.push(o as Mesh));
  const hit = ray.intersectObjects(meshes, false)[0];
  return hit ? hit.point.y : null;
}

describe('built props (Phase 15.7)', () => {
  it('are props standing on their own, each with a builder', () => {
    const props = ASSETS.filter((a) => a.category === 'prop');
    expect(props.map((a) => a.id)).toEqual(expect.arrayContaining(['plinth', 'padmapitha']));
    for (const a of props) {
      expect(standsAlone(a), a.id).toBe(true);
      expect(a.mounts, a.id).toEqual([]);
      expect(PROP_BUILDERS[a.source.replace('procedural:', '')], a.id).toBeDefined();
    }
  });

  it('have their top where the catalogue says, level round where a figure stands, with headroom over it', () => {
    for (const [id, surface] of Object.entries(PROP_SURFACES)) {
      expect(ASSET_MAP.get(id)?.surface, id).toEqual(surface);
      // A bed of arrows has no solid top: its own test follows.
      if (surface.lie) continue;
      const root = instantiateAsset(ASSET_MAP.get(id)!.source).object;
      const [x, z] = surface.at;
      // Under the feet: a figure's stance, 30 cm either way and 15 cm fore and aft.
      for (const [dx, dz] of [[0, 0], [0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]] as const) {
        const y = hitFrom(root, x + dx, surface.height + 0.3, z + dz, -1);
        expect(y, `${id} at ${dx}, ${dz}`).not.toBeNull();
        expect(Math.abs(y! - surface.height), `${id} at ${dx}, ${dz}`).toBeLessThan(0.004);
        // Nothing over the figure's head (a chariot's canopy is higher).
        const over = hitFrom(root, x + dx, surface.height + 0.02, z + dz, 1);
        if (over !== null) expect(over - surface.height, `${id}: headroom at ${dx}, ${dz}`).toBeGreaterThan(1.9);
      }
    }
  });

  it('go under the figure in hand, lifting it onto their top, as one undo step', () => {
    fig().setTransform({ position: [0.5, 0, 0.2], rotation: [0, 30, 0], scale: 1 });
    clearHistory();
    const id = placeInScene('plinth')!;
    const object = fig().sceneObjects.find((o) => o.id === id)!;
    // Turned as the figure faces, its top under the figure's feet.
    expect(object.transform.rotation[1]).toBeCloseTo(30);
    expect(fig().transform.position).toEqual(propTop(object));
    expect(fig().transform.position[1]).toBeCloseTo(PROP_SURFACES.plinth!.height);
    expect(useWorkspaceStore.getState().selection).toEqual({ kind: 'attachment', id });
    undo();
    expect(fig().sceneObjects.some((o) => o.id === id)).toBe(false);
    expect(fig().transform.position).toEqual([0.5, 0, 0.2]);
    redo();
    expect(fig().transform.position[1]).toBeCloseTo(PROP_SURFACES.plinth!.height);
  });

  it('lay a figure on its back along the bed of arrows, its shafts thick where the body lies', () => {
    fig().addSceneObject({ id: 'bed', assetId: 'sharashayya', visible: true, transform: { position: [1, 0, 2], rotation: [0, 90, 0], scale: 1 } });
    expect(standOnProp('bed')).toBe(true);
    const { lie, height } = PROP_SURFACES.sharashayya!;
    const t = fig().transform;
    // The feet where the bed says (turned 90°: its +X is the world's −Z), the root above the top by the back's depth.
    expect(t.position[0]).toBeCloseTo(1 + lie!.feet[1], 2);
    expect(t.position[1]).toBeCloseTo(height + lie!.depth, 3);
    expect(t.position[2]).toBeCloseTo(2 - lie!.feet[0], 2);
    // Face up, the head along the bed towards its −X (the world's +Z here).
    const q = new Quaternion().setFromEuler(new Euler(...(t.rotation.map((d) => (d * Math.PI) / 180) as [number, number, number]), 'XYZ'));
    const head = new Vector3(0, 1, 0).applyQuaternion(q);
    const face = new Vector3(0, 0, 1).applyQuaternion(q);
    expect(head.z).toBeCloseTo(1, 3);
    expect(face.y).toBeCloseTo(1, 3);
    // Shafts and feathers where the body lies, over the whole length.
    const root = instantiateAsset(ASSET_MAP.get('sharashayya')!.source).object;
    root.updateMatrixWorld(true);
    const cells = new Set<number>();
    root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      const p = m.geometry.getAttribute('position');
      const v = new Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
        if (v.y > height && v.y < height + 0.3 && Math.abs(v.z) < 0.2 && v.x > -0.9 && v.x < 0.9) cells.add(Math.floor((v.x + 0.9) / 0.1));
      }
    });
    expect(cells.size).toBe(18);
  });

  it('stack: a pedestal placed on a plinth under the figure lifts it twice', () => {
    placeInScene('plinth');
    placeInScene('padmapitha');
    expect(fig().transform.position[1]).toBeCloseTo(PROP_SURFACES.plinth!.height + PROP_SURFACES.padmapitha!.height);
  });

  it('stand a figure on a prop already placed, turned and sized, facing its front', () => {
    fig().addSceneObject({ id: 'p', assetId: 'padmapitha', visible: true, transform: { position: [2, 0, -1], rotation: [0, -90, 0], scale: 1.5 } });
    clearHistory();
    expect(standOnProp('p')).toBe(true);
    expect(fig().transform.position[0]).toBeCloseTo(2);
    expect(fig().transform.position[1]).toBeCloseTo(PROP_SURFACES.padmapitha!.height * 1.5);
    expect(fig().transform.position[2]).toBeCloseTo(-1);
    expect(fig().transform.rotation[1]).toBeCloseTo(-90);
    undo();
    expect(fig().transform.position).toEqual([0, 0, 0]);
    // Only props with a top; a rider stays on its mount.
    fig().addSceneObject({ id: 'b', assetId: 'bush', visible: true, transform: { position: [0, 0, 1], rotation: [0, 0, 0], scale: 1 } });
    expect(standOnProp('b')).toBe(false);
    fig().setTransform({ rides: 'horse' });
    expect(standOnProp('p')).toBe(false);
  });

  it('place a prop without a top in front of the figure, as scenery', () => {
    const id = placeInScene('bush')!;
    expect(fig().sceneObjects.find((o) => o.id === id)!.transform.position[2]).toBeCloseTo(1.5);
    expect(fig().transform.position).toEqual([0, 0, 0]);
  });

  it('yoke four white horses at a chariot, turned and moved with it, harnessed, as one undo step', () => {
    fig().addSceneObject({ id: 'c', assetId: 'ratha', visible: true, transform: { position: [1, 0, -2], rotation: [0, 90, 0], scale: 1 } });
    clearHistory();
    const keep = useCompositionStore.getState().activeId;
    const ids = yokeHorses('c');
    expect(ids).toHaveLength(4);
    // The figure in hand is still the one being edited.
    expect(useCompositionStore.getState().activeId).toBe(keep);
    ids.forEach((id, i) => {
      const h = figureData(id)!;
      const [x, z] = RATHA.horses[i]!;
      // Turned 90°: the chariot's +Z (forward) is the world's +X.
      expect(h.bodyModelId).toBe('horse');
      expect(h.transform.position[0]).toBeCloseTo(1 + z);
      expect(h.transform.position[2]).toBeCloseTo(-2 - x);
      expect(h.transform.rotation[1]).toBeCloseTo(90);
      expect(h.skin).toEqual({ mode: 'coat', coat: 'white' });
      expect(h.attachments.map((a) => a.assetId)).toEqual(['horse-harness']);
    });
    undo();
    expect(useCompositionStore.getState().figures).toHaveLength(1);
    // Only a chariot is yoked.
    fig().addSceneObject({ id: 'p', assetId: 'plinth', visible: true, transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 } });
    expect(yokeHorses('p')).toEqual([]);
  });

  it('set the chariot’s yoke on the pole horses’ withers, ahead of the box, clear of them', () => {
    // The harness's yoke saddle tops out 1.72 m up, 0.54–0.62 m ahead of the horse's root.
    const [, z] = RATHA.horses[0]!;
    expect(RATHA.yoke.z - z).toBeGreaterThan(0.54);
    expect(RATHA.yoke.z - z).toBeLessThan(0.62);
    expect(RATHA.yoke.y - 1.717).toBeGreaterThan(0.03);
    expect(RATHA.yoke.y - 1.717).toBeLessThan(0.07);
    // The horses' rumps (0.9 m behind their roots) clear of the box's front.
    expect(z - 0.9 - RATHA.box.front).toBeGreaterThan(0.4);
  });

  it('hold Pinaka at its middle, near twice the ordinary bow, its string behind the grip; its chest on eight wheels', () => {
    const pinaka = ASSET_MAP.get('pinaka')!;
    expect(pinaka.mounts).toEqual(['hand']);
    expect(pinaka.defaults.hand).toEqual(ASSET_MAP.get('bow')!.defaults.hand);
    const box = (id: string) => {
      const o = instantiateAsset(ASSET_MAP.get(id)!.source).object;
      o.updateMatrixWorld(true);
      return new Box3().setFromObject(o);
    };
    const bow = box('pinaka');
    expect(bow.max.y - bow.min.y).toBeGreaterThan(2.2);
    expect(bow.max.y + bow.min.y).toBeCloseTo(0, 2);
    expect((bow.max.y - bow.min.y) / (box('bow').max.y - box('bow').min.y)).toBeGreaterThan(1.6);
    expect(bow.min.z).toBeLessThanOrEqual(PINAKA.string);
    // Broken: both halves lying on the ground.
    const broken = box('pinaka-broken');
    expect(broken.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(broken.max.y).toBeLessThan(0.15);
    // The chest: eight wheels standing on the ground under its deck, the pole forward.
    const chest = instantiateAsset(ASSET_MAP.get('pinaka-chest')!.source).object;
    chest.updateMatrixWorld(true);
    const all = new Box3().setFromObject(chest);
    expect(all.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(all.max.z).toBeGreaterThan(PINAKA.chest.length / 2 + 2);
    let wheels = 0;
    for (const x of [-1, 1]) for (let k = 0; k < 4; k++) {
      const z = -PINAKA.chest.length / 2 + 0.3 + (k * (PINAKA.chest.length - 0.6)) / 3;
      const y = hitFrom(chest, x * (PINAKA.chest.width / 2 + 0.22), -0.5, z, 1);
      if (y !== null && y > -0.005 && y < 0.03) wheels++;
    }
    expect(wheels).toBe(8);
  });

  it('float a boat out onto a river at its level, with whoever stands in it, as one undo step', () => {
    expect(placeInScene('nauka')).toBeTruthy();
    const boat = () => fig().sceneObjects.find((o) => o.assetId === 'nauka')!;
    const id = boat().id;
    const before = { boat: boat().transform.position, figure: fig().transform.position };
    expect(before.figure[1]).toBeCloseTo(NAUKA.floor, 3);
    // No water in the studio: nothing moves.
    expect(floatOnWater(id)).toBe(false);
    fig().setSet({ id: 'river-dawn', seed: 7, hour: 'dawn', sunFrom: 0, ground: 'shore', haze: 0.2, detail: 'full', turn: 0 });
    clearHistory();
    expect(floatOnWater(id)).toBe(true);
    const water = SET_MAP.get('river-dawn')!.water!;
    const [x, y, z] = boat().transform.position;
    expect(y).toBeCloseTo(water.level - NAUKA.waterline, 3);
    const place = { water, turn: 0, seed: 7 };
    for (const dz of [-NAUKA.length / 2, 0, NAUKA.length / 2]) for (const dx of [-NAUKA.beam / 2, NAUKA.beam / 2]) expect(waterEdge(x + dx, z + dz, place)).toBeLessThan(-0.9);
    // The figure aboard went with it.
    const f = fig().transform.position;
    expect(f[0] - x).toBeCloseTo(before.figure[0] - before.boat[0], 3);
    expect(f[1] - y).toBeCloseTo(NAUKA.floor, 3);
    expect(f[2] - z).toBeCloseTo(before.figure[2] - before.boat[2], 3);
    undo();
    expect(boat().transform.position).toEqual(before.boat);
    expect(fig().transform.position).toEqual(before.figure);
  });

  it('light the lamps: a flame at each wick, a warm light from them, the flames casting no shadow', () => {
    const lamp = (id: string) => {
      const o = instantiateAsset(ASSET_MAP.get(id)!.source).object;
      o.updateMatrixWorld(true);
      const lights: PointLight[] = [];
      const flames: Mesh[] = [];
      o.traverse((c) => {
        if ((c as PointLight).isPointLight) lights.push(c as PointLight);
        const m = c as Mesh;
        if (m.isMesh && (m.material as { name?: string }).name === 'flame') flames.push(m);
      });
      return { o, lights, flames };
    };
    const diya = lamp('dipa');
    expect(ASSET_MAP.get('dipa')!.mounts).toEqual(['hand']);
    expect(diya.lights).toHaveLength(1);
    expect(diya.lights[0]!.castShadow).toBe(false);
    expect(diya.lights[0]!.intensity).toBe(DIPA.light.intensity);
    // Its flame at the spout, in front (+Z) of the bowl.
    const f = new Box3().setFromObject(diya.flames[0]!);
    expect(f.min.z).toBeGreaterThan(DIPA.radius);
    expect(diya.flames.every((m) => !m.castShadow)).toBe(true);
    const stand = lamp('vilakku');
    expect(standsAlone(ASSET_MAP.get('vilakku')!)).toBe(true);
    expect(stand.lights).toHaveLength(1);
    // Five flames round the bowl's rim.
    const pos = stand.flames[0]!.geometry.getAttribute('position');
    const angles: number[] = [];
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > VILAKKU.bowl + 0.01) angles.push(Math.atan2(pos.getX(i), pos.getZ(i)));
    angles.sort((p, q) => p - q);
    // Count the clusters of angles: the gaps between them, round the circle.
    const gaps = angles.filter((t, i) => (i === 0 ? t + 2 * Math.PI - angles[angles.length - 1]! : t - angles[i - 1]!) > 0.5);
    expect(gaps).toHaveLength(VILAKKU.wicks);
    // Every instance its own light.
    expect(lamp('dipa').lights[0]).not.toBe(diya.lights[0]);
  });

  it('carry the padukas on the palm or the head, a pair side by side, toes forward, knobs up', () => {
    const pad = ASSET_MAP.get('paduka')!;
    expect(pad.mounts).toEqual(['hand', 'head']);
    expect(pad.defaults.head!.position[1]).toBe(PADUKA.onHead);
    const root = instantiateAsset(pad.source).object;
    root.updateMatrixWorld(true);
    const all = new Box3().setFromObject(root);
    expect(all.min.y).toBeGreaterThanOrEqual(-0.001);
    expect(all.max.x - all.min.x).toBeCloseTo(2 * PADUKA.width + PADUKA.gap, 1);
    expect(all.max.z - all.min.z).toBeCloseTo(PADUKA.length, 1);
    // The gold knobs stand at the toes (+Z), towards each sandal's inner side.
    const knobs: Vector3[] = [];
    root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || (m.material as { name?: string }).name !== 'gold') return;
      const p = m.geometry.getAttribute('position');
      const v = new Vector3();
      for (let i = 0; i < p.count; i++) if (v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).y > PADUKA.sole + 0.05) knobs.push(v.clone());
    });
    expect(knobs.some((k) => k.x > 0)).toBe(true);
    expect(knobs.some((k) => k.x < 0)).toBe(true);
    for (const k of knobs) {
      expect(k.z, 'toe end').toBeGreaterThan(PADUKA.length * 0.2);
      expect(Math.abs(k.x), 'inner side').toBeLessThan(PADUKA.width / 2 + PADUKA.gap / 2);
    }
  });

  it('are saved with the project and come back exactly, with the figures stood on them and the horses yoked', () => {
    loadIntoStores(blankProject('Props'), { persisted: false, restoreCamera: false });
    expect(placeInScene('simhasana')).toBeTruthy();
    const throne = fig().sceneObjects.find((o) => o.assetId === 'simhasana')!;
    fig().addSceneObject({ id: 'ratha-1', assetId: 'ratha', visible: true, transform: { position: [4, 0, -2], rotation: [0, 40, 0], scale: 1 } });
    expect(yokeHorses('ratha-1')).toHaveLength(4);
    fig().addSceneObject({ id: 'boat-1', assetId: 'nauka', visible: false, transform: { position: [-5, 0, 3], rotation: [0, -70, 0], scale: 1.2 } });
    const before = { objects: structuredClone(fig().sceneObjects), figure: structuredClone(fig().transform), figures: allFigures().map((f) => structuredClone(f.data.transform)) };
    const doc = parseProjectDocument(parseJsonText(JSON.stringify(captureProject())));
    useCompositionStore.setState(initialComposition, true);
    useFigureStore.setState(initialFigure, true);
    loadIntoStores(doc, { persisted: false, restoreCamera: false });
    expect(fig().sceneObjects).toEqual(before.objects);
    expect(fig().transform).toEqual(before.figure);
    expect(allFigures().map((f) => f.data.transform)).toEqual(before.figures);
    expect(fig().sceneObjects.find((o) => o.id === throne.id)!.assetId).toBe('simhasana');
  });

  it('go into the 3D download as drawn, a lamp’s glow and light left out', () => {
    const scene = new Group();
    const place = (id: string, x: number) => {
      const o = instantiateAsset(ASSET_MAP.get(id)!.source).object;
      o.position.set(x, 0, 0);
      o.name = `scene-object:${id}`;
      scene.add(o);
      return o;
    };
    const meshesOf = (o: Object3D) => {
      let n = 0;
      o.traverse((c) => {
        const m = c as Mesh;
        if (m.isMesh && !(m.material as { isShaderMaterial?: boolean }).isShaderMaterial) n++;
      });
      return n;
    };
    const chariot = place('ratha', 0);
    const lamp = place('vilakku', 3);
    const baked = bakeScene(scene, { viewFrom: new Vector3(0, 1.6, 5) });
    const items = baked.root.children.find((g) => g.name === 'Scene items')!;
    expect(items.children).toHaveLength(meshesOf(chariot) + meshesOf(lamp));
    let lights = 0;
    baked.root.traverse((o) => (lights += (o as PointLight).isPointLight ? 1 : 0));
    expect(lights).toBe(0);
    // In place: the lamp's brass where it stands, its top at its height.
    const box = new Box3();
    for (const m of items.children) {
      const b = new Box3().setFromObject(m);
      if (b.min.x > 2) box.union(b);
    }
    expect(box.max.x).toBeGreaterThan(3);
    // (The swan stands a little over the finial's top.)
    expect(Math.abs(box.max.y - VILAKKU.top)).toBeLessThan(0.1);
  });
});
