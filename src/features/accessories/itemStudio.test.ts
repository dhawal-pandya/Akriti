import { beforeEach, describe, expect, it } from 'vitest';
import { ASSET_MAP, ASSETS, HAND_POINTS, defaultTransform, searchAssets, spunInHand } from '../../data/assets/catalogue';
import { Box3, DoubleSide, Euler, Quaternion, Vector3, type BufferGeometry, type Group, type Material, type Mesh } from 'three';
import { BODY_MODELS } from '../../data/models/bodyModels';
import { GRIP_SHAPE, GRIP_SHAPES, holdingHand } from '../../data/presets/handShapes';
import { instantiateAsset } from '../../engine/attachments/proceduralAssets';
import { parseJsonText, parseProjectDocument } from '../../persistence/migrations';
import { PROJECT_VERSION } from '../../persistence/schemas';
import { useFigureStore } from '../../store/figureStore';
import { clearHistory, redo, undo } from '../../store/historyStore';
import { useProjectStore } from '../../store/projectStore';
import '../../store/selectionGuard';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { captureProject, loadIntoStores } from '../projects/projectDocument';
import {
  addAttachment,
  attachToJoint,
  deleteAttachment,
  detachToScene,
  duplicateAttachment,
  findItem,
  heldBy,
  holdInHand,
  missingAssetCount,
  placeInScene,
  resetAttachmentTransform,
  setAttachmentTransform,
  setAttachmentVisible,
  switchBodyModel,
} from './attachmentActions';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  clearHistory();
});

const fig = () => useFigureStore.getState();

describe('asset catalogue (Phase 5)', () => {
  it('every asset builds on every body, with metadata, licence and a default per mount', () => {
    for (const asset of ASSETS) {
      expect(asset.licence, asset.id).toBeTruthy();
      expect(asset.description, asset.id).toBeTruthy();
      for (const m of asset.mounts) expect(asset.defaults[m], `${asset.id} ${m}`).toBeDefined();
      // A creature's trappings are built on the creature (engine/creatures/trappings.test.ts).
      if (asset.creature) continue;
      for (const body of BODY_MODELS) expect(instantiateAsset(asset.source, body.id).missing, `${asset.id} on ${body.id}`).toBe(false);
    }
    // The vanara's head is sculpted and furred in code: a couple of seconds a body; the whole catalogue some 25 s alone, more beside other test files.
  }, 60000);

  it('draws the open shells one sees into on both sides: no see-through shield from behind', () => {
    // Edges with a triangle on one side only (corners matched by position): the rim of an open shell.
    const openEdges = (g: BufferGeometry) => {
      const pos = g.getAttribute('position')!;
      const index = g.getIndex();
      const key = (i: number) => [pos.getX(i), pos.getY(i), pos.getZ(i)].map((n) => n.toFixed(4)).join();
      const edges = new Map<string, number>();
      for (let t = 0; t + 2 < (index ? index.count : pos.count); t += 3) {
        const v = [0, 1, 2].map((k) => key(index ? index.getX(t + k) : t + k));
        if (new Set(v).size < 3) continue;
        for (let e = 0; e < 3; e++) {
          const ab = [v[e]!, v[(e + 1) % 3]!].sort().join('|');
          edges.set(ab, (edges.get(ab) ?? 0) + 1);
        }
      }
      return [...edges.values()].filter((n) => n === 1).length;
    };
    // The shield's dome, the quiver's mouth, the conch's opening, the pot's mouth.
    for (const id of ['shield', 'tunira', 'shankha', 'kalasha']) {
      instantiateAsset(ASSET_MAP.get(id)!.source, BODY_MODELS[0]!.id).object.traverse((o) => {
        const mesh = o as Mesh;
        // More open than an uncapped shaft's end or two.
        if (mesh.isMesh && openEdges(mesh.geometry) > 24) expect((mesh.material as Material).side, `${id}: ${(mesh.material as Material).name}`).toBe(DoubleSide);
      });
    }
  });

  it('has the Phase 5 library: weapons, garlands, hair and headwear', () => {
    for (const id of ['bow', 'arrow', 'sword', 'shield', 'gada', 'parashu', 'vajra', 'ankusha', 'pasha', 'spear', 'talwar', 'katar', 'staff', 'shankha', 'pustaka', 'kalasha', 'necklace', 'rudraksha-mala', 'flower-garland', 'mund-mala', 'serpent', 'hair-bun', 'hair-braid', 'karanda-mukuta', 'peacock-feather'])
      expect(ASSET_MAP.has(id), id).toBe(true);
  });

  it('search matches names, Sanskrit tags and deities, ignoring case and accents', () => {
    expect(searchAssets('TRISHUL').map((a) => a.id)).toContain('trishul');
    expect(searchAssets('kali').map((a) => a.id)).toContain('mund-mala');
    expect(searchAssets('vishnu').map((a) => a.id)).toEqual(expect.arrayContaining(['chakra', 'shankha', 'gada', 'lotus']));
    expect(searchAssets('crown').map((a) => a.id)).toEqual(expect.arrayContaining(['crown-mukut', 'karanda-mukuta']));
    expect(searchAssets('zzz')).toEqual([]);
    expect(searchAssets('  ')).toHaveLength(ASSETS.length);
  });

  it('places held items at each body’s grip point, mirrored on the right hand', () => {
    const trishul = ASSET_MAP.get('trishul')!;
    for (const body of BODY_MODELS) {
      const l = defaultTransform(trishul, 'hand.L', body.id);
      const r = defaultTransform(trishul, 'hand.R', body.id);
      expect(l.position).toEqual(HAND_POINTS[body.id]!.grip);
      expect(r.position).toEqual([-l.position[0], l.position[1], l.position[2]]);
    }
    // The two bodies' hands differ, so their grip points do.
    expect(HAND_POINTS['ubc-male']!.grip).not.toEqual(HAND_POINTS['ubc-female']!.grip);
    // Open-hand items sit on the palm; the chakra's hub on the fingertip, the finger its axle.
    expect(defaultTransform(ASSET_MAP.get('kapala')!, 'hand.L', 'ubc-female').position[0]).toBeCloseTo(HAND_POINTS['ubc-female']!.palm[0] + 0.005);
    const hub = defaultTransform(ASSET_MAP.get('chakra')!, 'hand.L', 'ubc-male').position;
    const tip = HAND_POINTS['ubc-male']!.tip;
    expect(hub[0] - tip[0]).toBeGreaterThan(0);
    expect(hub[0] - tip[0]).toBeLessThan(0.016); // the nave is 32 mm deep: the fingertip is in it
    expect(hub[1]).toBeCloseTo(tip[1]);
    expect(hub[2]).toBeCloseTo(tip[2]);
  });
});

describe('scenery (Phase 13.9)', () => {
  it('the bushes stand on the ground at their size, leaves coloured, the same each time they are built', () => {
    const sizes: Record<string, [number, number]> = { bush: [1.6, 1.15], 'bush-low': [1.4, 0.7] };
    for (const [id, [width, height]] of Object.entries(sizes)) {
      const asset = ASSET_MAP.get(id)!;
      // Stands in the scene on its own: worn on no body part.
      expect(asset.category, id).toBe('scenery');
      expect(asset.mounts, id).toEqual([]);
      const a = instantiateAsset(asset.source).object;
      // The leaves keep their colours (light at the tips, dark within) through the merge.
      const meshes: Mesh[] = [];
      a.traverse((o) => (o as Mesh).isMesh && meshes.push(o as Mesh));
      const leaves = meshes.find((m) => m.geometry.getAttribute('color'));
      expect(leaves, `${id} leaf colours`).toBeDefined();
      // The leaves rest on the ground, a blade at the foot dipping into it at most (the dark cores within sink further, out of sight).
      const box = new Box3().setFromObject(leaves!);
      expect(box.min.y, `${id} on the ground`).toBeGreaterThan(-0.04);
      expect(box.min.y, `${id} on the ground`).toBeLessThan(0.06);
      expect(box.max.y, `${id} height`).toBeGreaterThan(height * 0.85);
      expect(box.max.y, `${id} height`).toBeLessThan(height * 1.15);
      expect(box.max.x - box.min.x, `${id} width`).toBeGreaterThan(width * 0.85);
      expect(box.max.x - box.min.x, `${id} width`).toBeLessThan(width * 1.2);
      // Seeded: a bush is the same bush on every load, so a saved scene looks as it did.
      const b = instantiateAsset(asset.source).object;
      const positions = (g: Group) => {
        const out: number[] = [];
        g.traverse((o) => (o as Mesh).isMesh && out.push(...Array.from((o as Mesh).geometry.getAttribute('position')!.array as Float32Array).slice(0, 300)));
        return out;
      };
      expect(positions(b), `${id} deterministic`).toEqual(positions(a));
    }
  });

  it('a bush placed from the library stands on the ground in front of the figure, facing it, as one undo step', () => {
    fig().setTransform({ position: [1, 0, 2], rotation: [0, 90, 0], scale: 1 });
    clearHistory();
    const id = placeInScene('bush')!;
    const object = fig().sceneObjects.find((o) => o.id === id)!;
    expect(object.assetId).toBe('bush');
    // 1.5 m ahead of a figure turned to face +X, turned back to face it.
    expect(object.transform.position[0]).toBeCloseTo(2.5);
    expect(object.transform.position[1]).toBe(0);
    expect(object.transform.position[2]).toBeCloseTo(2);
    expect(object.transform.rotation[1]).toBeCloseTo(270);
    expect(useWorkspaceStore.getState().selection).toEqual({ kind: 'attachment', id });
    expect(fig().attachments.some((a) => a.id === id)).toBe(false);
    undo();
    expect(fig().sceneObjects.some((o) => o.id === id)).toBe(false);
    redo();
    expect(fig().sceneObjects.some((o) => o.id === id)).toBe(true);
    expect(placeInScene('no-such-asset')).toBeNull();
  });
});

describe('item actions (Phase 5)', () => {
  it('the hand picker puts an item in the chosen hand, replacing what it held, as one undo step', () => {
    const swordId = holdInHand('sword', { jointId: 'hand.R' })!;
    holdInHand('shield', { jointId: 'hand.L' });
    expect(heldBy({ jointId: 'hand.R' }).map((a) => a.assetId)).toEqual(['sword']);
    expect(fig().pose['index1.R']).toEqual(holdingHand('R', fig().bodyModelId)['index1.R']);
    // Swapping the sword for a gada in the same hand.
    holdInHand('gada', { jointId: 'hand.R' });
    expect(heldBy({ jointId: 'hand.R' }).map((a) => a.assetId)).toEqual(['gada']);
    expect(fig().attachments.some((a) => a.id === swordId)).toBe(false);
    expect(heldBy({ jointId: 'hand.L' }).map((a) => a.assetId)).toEqual(['shield']);
    // An item held on the open palm re-shapes the hand that gripped.
    const gripped = fig().pose['index2.R'];
    holdInHand('kapala', { jointId: 'hand.R' });
    expect(fig().pose['index2.R']).not.toEqual(gripped);
    undo();
    expect(heldBy({ jointId: 'hand.R' }).map((a) => a.assetId)).toEqual(['gada']);
    expect(fig().pose['index2.R']).toEqual(gripped);
    undo();
    expect(heldBy({ jointId: 'hand.R' }).map((a) => a.assetId)).toEqual(['sword']);
  });

  it('resize, hide, duplicate and remove are undoable', () => {
    const id = addAttachment('sword', { jointId: 'hand.R' })!;
    setAttachmentTransform(id, { scale: 1.6 });
    expect(fig().attachments[0]!.transform.scale).toBe(1.6);
    setAttachmentVisible(id, false);
    expect(fig().attachments[0]!.visible).toBe(false);
    const copy = duplicateAttachment(id)!;
    expect(fig().attachments.map((a) => a.id)).toEqual([id, copy]);
    deleteAttachment(id);
    expect(fig().attachments.map((a) => a.id)).toEqual([copy]);
    undo();
    expect(fig().attachments.map((a) => a.id)).toEqual([id, copy]);
  });

  it('detaches an item into the scene and attaches it back, each one undo step', () => {
    const id = addAttachment('trishul', { jointId: 'hand.L' })!;
    detachToScene(id);
    expect(fig().attachments).toEqual([]);
    expect(fig().sceneObjects).toHaveLength(1);
    expect(findItem(id)?.kind).toBe('scene');
    expect(useWorkspaceStore.getState().selection).toEqual({ kind: 'attachment', id });

    // Free items move, rotate, resize, hide; reset stands them upright where they are.
    setAttachmentTransform(id, { position: [1, 0.5, -0.2], rotation: [10, 20, 30], scale: 2 });
    resetAttachmentTransform(id);
    expect(fig().sceneObjects[0]!.transform).toEqual({ position: [1, 0.5, -0.2], rotation: [0, 0, 0], scale: 1 });

    attachToJoint(id, { jointId: 'hand.R' });
    expect(fig().sceneObjects).toEqual([]);
    expect(fig().attachments[0]).toMatchObject({ id, target: { jointId: 'hand.R' } });
    expect(fig().attachments[0]!.transform).toEqual(defaultTransform(ASSET_MAP.get('trishul')!, 'hand.R', fig().bodyModelId));
    undo();
    expect(findItem(id)?.kind).toBe('scene');
    undo();
    undo();
    undo();
    expect(findItem(id)?.kind).toBe('attached');
    redo();
    expect(findItem(id)?.kind).toBe('scene');
  });

  it('duplicates and removes free items, and counts their missing assets', () => {
    const id = addAttachment('lotus', { jointId: 'hand.L' })!;
    detachToScene(id);
    const copy = duplicateAttachment(id)!;
    expect(fig().sceneObjects.map((o) => o.id)).toEqual([id, copy]);
    useFigureStore.setState({ sceneObjects: fig().sceneObjects.map((o) => (o.id === copy ? { ...o, assetId: 'gone' } : o)) });
    expect(missingAssetCount()).toBe(1);
    deleteAttachment(copy);
    expect(missingAssetCount()).toBe(0);
  });

  it('a gripped item closes the hand in that body’s grip; an open-hand item cups it', () => {
    switchBodyModel('ubc-female');
    addAttachment('gada', { jointId: 'hand.L' });
    expect(fig().pose['middle2.L']).toEqual(holdingHand('L', 'ubc-female')['middle2.L']);
    addAttachment('kalasha', { jointId: 'hand.R' });
    expect(fig().pose['middle1.R']!.z).toBeLessThan(30);
  });

  it('switching body refits held items and grips left at their defaults, but not edited ones; one undo step', () => {
    const held = addAttachment('trishul', { jointId: 'hand.L' })!;
    const moved = addAttachment('sword', { jointId: 'hand.R' })!;
    setAttachmentTransform(moved, { position: [0.2, 0, 0] });
    switchBodyModel('ubc-female');
    const t = (id: string) => fig().attachments.find((a) => a.id === id)!.transform;
    expect(t(held)).toEqual(defaultTransform(ASSET_MAP.get('trishul')!, 'hand.L', 'ubc-female'));
    expect(t(moved).position).toEqual([0.2, 0, 0]);
    expect(fig().pose['ring3.L']).toEqual(holdingHand('L', 'ubc-female')['ring3.L']);
    expect(GRIP_SHAPES['ubc-female']).not.toEqual(GRIP_SHAPE);
    undo();
    expect(fig().bodyModelId).toBe('ubc-male');
    expect(t(held)).toEqual(defaultTransform(ASSET_MAP.get('trishul')!, 'hand.L', 'ubc-male'));
  });
});

describe('project format (scene objects, since v3)', () => {
  it('round-trips free items; loading restores them', () => {
    const id = addAttachment('shield', { jointId: 'hand.L' })!;
    detachToScene(id);
    addAttachment('crown-mukut');
    const t = '2026-01-01T00:00:00.000Z';
    useProjectStore.setState({ id: 'p1', name: 'Studio', createdAt: t, updatedAt: t });
    const doc = captureProject();
    expect(doc.version).toBe(PROJECT_VERSION);
    expect(doc.scene.objects).toHaveLength(1);
    const parsed = parseProjectDocument(parseJsonText(JSON.stringify(doc)));
    expect(parsed).toEqual(doc);
    useFigureStore.setState(initialFigure, true);
    loadIntoStores(parsed, { persisted: true, restoreCamera: false });
    expect(fig().sceneObjects).toEqual(doc.scene.objects);
    expect(fig().attachments).toEqual(doc.figures[0]!.attachments);
  });

  it('rejects an id used by both an attachment and a scene object', () => {
    const id = addAttachment('shield', { jointId: 'hand.L' })!;
    const doc = captureProject();
    doc.scene.objects = [{ id, assetId: 'shield', transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 }, visible: true }];
    expect(() => parseProjectDocument(parseJsonText(JSON.stringify(doc)))).toThrow(/unique|duplicate/i);
  });

  it('upgrades version-2 files (no scene objects)', () => {
    const doc = captureProject() as unknown as { version: number; scene: Record<string, unknown> };
    doc.version = 2;
    delete doc.scene.objects;
    const parsed = parseProjectDocument(parseJsonText(JSON.stringify(doc)));
    expect(parsed.version).toBe(PROJECT_VERSION);
    expect(parsed.scene.objects).toEqual([]);
  });
});

describe('An item turned in the hand', () => {
  const q = (r: readonly number[]) => new Quaternion().setFromEuler(new Euler(r[0]! * (Math.PI / 180), r[1]! * (Math.PI / 180), r[2]! * (Math.PI / 180), 'XYZ'));
  it('is turned half round its own handle: the handle stays, the edge and the flat reverse', () => {
    for (const rotation of [[0, 0, 0], [90, 0, 0], [-12, 140, 33], [70, -89.9, 15], [5, 90, -40]] as const) {
      const before = { position: [0.01, 0.02, 0.03] as [number, number, number], rotation: [...rotation] as [number, number, number], scale: 1.2 };
      const after = spunInHand(before);
      expect(after.position).toEqual(before.position);
      expect(after.scale).toBe(1.2);
      const [a, b] = [q(before.rotation), q(after.rotation)];
      const axis = (r: Quaternion, x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(r);
      expect(axis(b, 0, 1, 0).distanceTo(axis(a, 0, 1, 0))).toBeLessThan(1e-3);
      expect(axis(b, 1, 0, 0).distanceTo(axis(a, -1, 0, 0))).toBeLessThan(1e-3);
      expect(axis(b, 0, 0, 1).distanceTo(axis(a, 0, 0, -1))).toBeLessThan(1e-3);
    }
  });
});
