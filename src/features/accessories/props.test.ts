import { beforeEach, describe, expect, it } from 'vitest';
import { Raycaster, Vector3, type Mesh, type Object3D } from 'three';
import { ASSET_MAP, ASSETS, standsAlone } from '../../data/assets/catalogue';
import { PROP_SURFACES } from '../../data/assets/props';
import { PROP_BUILDERS } from '../../engine/attachments/propBuilders';
import { instantiateAsset } from '../../engine/attachments/proceduralAssets';
import { useFigureStore } from '../../store/figureStore';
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
const fig = () => useFigureStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  clearHistory();
});

/** The highest point of the prop straight above (x, z), from above. */
function topAt(root: Object3D, x: number, z: number): number | null {
  root.updateMatrixWorld(true);
  const ray = new Raycaster(new Vector3(x, 20, z), new Vector3(0, -1, 0));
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

  it('have their top where the catalogue says, level round where a figure stands', () => {
    for (const [id, surface] of Object.entries(PROP_SURFACES)) {
      expect(ASSET_MAP.get(id)?.surface, id).toEqual(surface);
      const root = instantiateAsset(ASSET_MAP.get(id)!.source).object;
      const [x, z] = surface.at;
      // Under the feet: a figure's stance, 30 cm either way and 15 cm fore and aft.
      for (const [dx, dz] of [[0, 0], [0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]] as const) {
        const y = topAt(root, x + dx, z + dz);
        expect(y, `${id} at ${dx}, ${dz}`).not.toBeNull();
        expect(Math.abs(y! - surface.height), `${id} at ${dx}, ${dz}`).toBeLessThan(0.004);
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
});
