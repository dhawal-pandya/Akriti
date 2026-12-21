import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { MUDRA_MAP, mudraVariant } from '../../data/mudras/mudras';
import { FLAT_SHAPE, GRIP_SHAPE } from '../../data/presets/handShapes';
import { closeDatabase } from '../../persistence/database';
import { HAND_FORMAT } from '../../persistence/handSchemas';
import { useFigureStore } from '../../store/figureStore';
import { useHistoryStore, undo } from '../../store/historyStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { LimbInstance } from '../../types/figure';
import { deleteHand, handLibraryDocument, importHands, refreshHands, saveHand, useHandLibrary } from '../mudras/handLibrary';
import {
  allHands,
  applyHandShape,
  applyMudra,
  copyHand,
  fingerCurl,
  handOfJoint,
  readHand,
  resetHand,
  setFingerCurl,
  setFingerSpread,
} from './handActions';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();

const extraArm = (id: string, side: 'L' | 'R'): LimbInstance => ({
  id,
  template: 'arm',
  side,
  attach: { parentJoint: 'spine3', offset: [0.02, -0.08, 0], rotation: [0, 0, 0], scale: 1 },
  visible: true,
  pose: {},
});

beforeEach(async () => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  useHistoryStore.setState({ past: [], future: [] });
  await closeDatabase();
  globalThis.indexedDB = new IDBFactory();
  useHandLibrary.setState({ hands: [], loaded: false, error: null });
});

describe('hand selection', () => {
  it('recognises wrists and finger joints of the base rig and of additional arms', () => {
    expect(handOfJoint({ jointId: 'hand.L' })).toEqual({ side: 'L', limbId: undefined });
    expect(handOfJoint({ jointId: 'index2.R' })).toEqual({ side: 'R', limbId: undefined });
    expect(handOfJoint({ jointId: 'thumb1.L', limbId: 'a1' })).toEqual({ side: 'L', limbId: 'a1' });
    expect(handOfJoint({ jointId: 'forearm.L' })).toBeNull();
    expect(handOfJoint({ jointId: 'head' })).toBeNull();
  });

  it('lists the natural hands and every additional arm', () => {
    expect(allHands([extraArm('a1', 'L'), extraArm('a2', 'R')])).toEqual([{ side: 'L' }, { side: 'R' }, { side: 'L', limbId: 'a1' }, { side: 'R', limbId: 'a2' }]);
  });
});

describe('applyMudra', () => {
  it('replaces the fingers and places the arm, as one undo step', () => {
    applyHandShape({ side: 'R' }, GRIP_SHAPE);
    const before = useFigureStore.getState().pose;
    applyMudra({ side: 'R' }, 'abhaya');
    const v = mudraVariant(MUDRA_MAP.get('abhaya')!, useFigureStore.getState().bodyModelId);
    const pose = useFigureStore.getState().pose;
    expect(pose['upperArm.R']).toEqual(v.arm!.upperArm);
    expect(pose['hand.R']).toEqual(v.arm!.hand);
    // Exactly the flat shape: joints the grip curled but the shape leaves at rest are cleared.
    expect(readHand({ side: 'R' }, Object.keys(GRIP_SHAPE))).toEqual(Object.fromEntries(Object.entries(FLAT_SHAPE).filter(([k]) => k in GRIP_SHAPE)));
    expect(pose['index2.R']).toBeUndefined();
    // The other hand is untouched.
    expect(pose['upperArm.L']).toBeUndefined();
    undo();
    expect(useFigureStore.getState().pose).toBe(before);
  });

  it('with placeArm off, changes only the fingers', () => {
    useFigureStore.getState().setJointRotation('hand.L', { x: 10, y: 0, z: 0 });
    applyMudra({ side: 'L' }, 'vitarka', { placeArm: false });
    const pose = useFigureStore.getState().pose;
    expect(pose['hand.L']).toEqual({ x: 10, y: 0, z: 0 });
    expect(pose['upperArm.L']).toBeUndefined();
    expect(pose['index1.L']?.z).toBeGreaterThan(40);
  });

  it('uses the per-body values of the current body', () => {
    useFigureStore.getState().setBodyModel('ubc-female');
    applyMudra({ side: 'R' }, 'chin');
    const v = mudraVariant(MUDRA_MAP.get('chin')!, 'ubc-female');
    expect(useFigureStore.getState().pose['index1.R']).toEqual(v.shape.index1);
    expect(v.shape.index1).not.toEqual(MUDRA_MAP.get('chin')!.shape.index1);
  });

  it('two-handed mudras set both natural hands from either one', () => {
    applyMudra({ side: 'L' }, 'dhyana');
    const v = mudraVariant(MUDRA_MAP.get('dhyana')!, useFigureStore.getState().bodyModelId);
    const pose = useFigureStore.getState().pose;
    expect(pose['upperArm.L']).toEqual(v.arm!.upperArm);
    expect(pose['upperArm.R']).toEqual(v.armRight!.upperArm);
  });

  it('applies to the hand of an additional arm without touching the base hands', () => {
    useFigureStore.getState().setLimbs([extraArm('a1', 'R')]);
    applyMudra({ side: 'R', limbId: 'a1' }, 'anjali');
    const { pose, limbs } = useFigureStore.getState();
    expect(limbs[0]!.pose['index1.R']).toEqual(FLAT_SHAPE.index1);
    expect(limbs[0]!.pose['upperArm.R']).toBeDefined();
    expect(pose['upperArm.R']).toBeUndefined();
    expect(pose['upperArm.L']).toBeUndefined();
  });

  it('ignores unknown mudras', () => {
    expect(applyMudra({ side: 'L' }, 'nope')).toBe(false);
  });
});

describe('copy and reset', () => {
  it('copies a hand to the other side with the same anatomical values (a mirror image)', () => {
    applyMudra({ side: 'R' }, 'vitarka');
    copyHand({ side: 'R' }, { side: 'L' });
    expect(readHand({ side: 'L' })).toEqual(readHand({ side: 'R' }));
    expect(useFigureStore.getState().pose['upperArm.L']).toBeUndefined(); // the hand only, not the arm
  });

  it('copies between base hands and additional arms, optionally without the wrist', () => {
    useFigureStore.getState().setLimbs([extraArm('a1', 'L')]);
    applyMudra({ side: 'R' }, 'abhaya');
    copyHand({ side: 'R' }, { side: 'L', limbId: 'a1' }, { wrist: false });
    const limb = useFigureStore.getState().limbs[0]!;
    expect(limb.pose['thumb1.L']).toEqual(FLAT_SHAPE.thumb1);
    expect(limb.pose['hand.L']).toBeUndefined();
  });

  it('resets the fingers, and the wrist only when asked', () => {
    applyMudra({ side: 'L' }, 'abhaya');
    resetHand({ side: 'L' }, { wrist: false });
    expect(readHand({ side: 'L' })).toEqual({ hand: useFigureStore.getState().pose['hand.L'] });
    resetHand({ side: 'L' }, { wrist: true });
    expect(readHand({ side: 'L' })).toEqual({});
    expect(useFigureStore.getState().pose['upperArm.L']).toBeDefined();
  });
});

describe('finger shortcuts', () => {
  it('curls a finger proportionally across its joints and reads the curl back', () => {
    setFingerCurl({ side: 'L' }, 'index', 50);
    const pose = useFigureStore.getState().pose;
    expect(pose['index1.L']?.z).toBe(43);
    expect(pose['index2.L']?.z).toBe(50);
    expect(fingerCurl({ side: 'L' }, 'index')).toBe(50);
    expect(fingerCurl({ side: 'L' }, 'middle')).toBe(0);
  });

  it('keeps a finger joint’s other axes when curling', () => {
    useFigureStore.getState().setJointRotation('pinky1.R', { x: 3, y: 10, z: 0 });
    setFingerCurl({ side: 'R' }, 'pinky', 100);
    expect(useFigureStore.getState().pose['pinky1.R']).toEqual({ x: 3, y: 10, z: 85 });
  });

  it('spreads the fingers in a fan, index towards the thumb', () => {
    setFingerSpread({ side: 'L' }, 20);
    const pose = useFigureStore.getState().pose;
    expect(pose['index1.L']?.y).toBe(-20);
    expect(pose['pinky1.L']?.y).toBe(20);
  });

  it('respects anatomical limits when they are on', () => {
    useFigureStore.getState().setJointRotation('index1.L', { x: 0, y: 0, z: 0 });
    applyHandShape({ side: 'L' }, { index1: { x: 0, y: 0, z: 170 } });
    expect(useFigureStore.getState().pose['index1.L']?.z).toBe(90);
  });
});

describe('my hands (IndexedDB)', () => {
  it('saves, lists, applies and deletes a custom hand', async () => {
    applyMudra({ side: 'R' }, 'vitarka');
    setFingerCurl({ side: 'R' }, 'pinky', 80);
    const saved = await saveHand({ side: 'R' }, '  Teaching hand  ');
    expect(saved.name).toBe('Teaching hand');
    expect(useHandLibrary.getState().hands.map((h) => h.name)).toEqual(['Teaching hand']);

    applyHandShape({ side: 'L' }, saved.shape, { wrist: true });
    expect(readHand({ side: 'L' })).toEqual(readHand({ side: 'R' }));

    await deleteHand(saved.id);
    expect(useHandLibrary.getState().hands).toEqual([]);
  });

  it('survives a fresh connection (a page reload)', async () => {
    applyMudra({ side: 'L' }, 'chin');
    await saveHand({ side: 'L' }, 'Chin');
    await closeDatabase();
    useHandLibrary.setState({ hands: [], loaded: false, error: null });
    await refreshHands();
    expect(useHandLibrary.getState().hands.map((h) => h.name)).toEqual(['Chin']);
  });

  it('exports and imports a hand library file without duplicating hands', async () => {
    applyMudra({ side: 'L' }, 'jnana');
    await saveHand({ side: 'L' }, 'Jnana mine');
    const file = JSON.stringify(handLibraryDocument(useHandLibrary.getState().hands));
    expect(JSON.parse(file).format).toBe(HAND_FORMAT);
    expect(await importHands(file)).toBe(0); // already present

    await closeDatabase();
    globalThis.indexedDB = new IDBFactory(); // a fresh browser
    expect(await importHands(file)).toBe(1);
    expect(useHandLibrary.getState().hands[0]!.shape).toEqual(readHand({ side: 'L' }));
  });

  it('rejects invalid hand files with a readable message', async () => {
    await expect(importHands('{oops')).rejects.toThrow(/not valid JSON/);
    await expect(importHands(JSON.stringify({ format: 'akriti.project' }))).rejects.toThrow(/not an Akriti hands file/);
    await expect(importHands(JSON.stringify({ format: HAND_FORMAT, version: 99, hands: [] }))).rejects.toThrow(/newer version/);
    const bad = { format: HAND_FORMAT, version: 1, hands: [{ id: 'x', name: 'Bad', createdAt: '', shape: { 'upperArm': { x: 0, y: 0, z: 0 } } }] };
    await expect(importHands(JSON.stringify(bad))).rejects.toThrow(/not a finger, thumb or wrist/);
  });
});

