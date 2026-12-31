import { beforeEach, describe, expect, it } from 'vitest';
import { ASSET_MAP, ASSETS, defaultTransform } from '../../data/assets/catalogue';
import { PROCEDURAL_BUILDERS, instantiateAsset } from '../../engine/attachments/proceduralAssets';
import { DocumentError, parseJsonText, parsePoseDocument, parseProjectDocument } from '../../persistence/migrations';
import { CANONICAL_RIG_ID, POSE_VERSION, POSE_FORMAT, PROJECT_FORMAT, PROJECT_VERSION } from '../../persistence/schemas';
import { useFigureStore } from '../../store/figureStore';
import { useProjectStore } from '../../store/projectStore';
import { clearHistory, redo, undo } from '../../store/historyStore';
import '../../store/selectionGuard';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { Attachment, LimbInstance } from '../../types/figure';
import { addAttachment, chooseTarget, duplicateAttachment, retargetAttachment } from '../accessories/attachmentActions';
import { mirrorWholePose, resetWholePose, setJointAxis } from '../posing/poseActions';
import { mirrorFigure } from '../posing/poseOps';
import { blankProject, captureProject, loadIntoStores } from '../projects/projectDocument';
import { addArm, addArmPair, arrangeArms, fanAttach, MAX_EXTRA_ARMS, mirrorArmToOtherSide, removeArm, setArmAttachAxis } from './limbActions';
import { jointRefLabel } from './labels';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  clearHistory();
});

const fig = () => useFigureStore.getState();

describe('additional arms (domain)', () => {
  it('add, pair, arrange and remove keep stable ids and symmetric placement', () => {
    const l = addArm('L')!;
    const [pl, pr] = addArmPair()!;
    expect(fig().limbs.map((x) => x.id)).toEqual([l, pl, pr]);
    // The pair takes the next fan slot on both sides; values are side-symmetric.
    expect(fig().limbs[1]!.attach).toEqual(fig().limbs[2]!.attach);
    expect(fig().limbs[1]!.attach).toEqual(fanAttach(1));

    arrangeArms(8);
    const ids = fig().limbs.map((x) => x.id);
    expect(ids).toHaveLength(6);
    expect(ids.slice(0, 1)).toEqual([l]); // existing arms are kept (with their poses)
    expect(fig().limbs.map((x) => x.side)).toEqual(['L', 'R', 'L', 'R', 'L', 'R']);
    removeArm(ids[0]!);
    expect(fig().limbs).toHaveLength(5);
  });

  it('enforces the runtime cap without touching the figure', () => {
    arrangeArms(2 + MAX_EXTRA_ARMS);
    expect(fig().limbs).toHaveLength(MAX_EXTRA_ARMS);
    expect(addArm('L')).toBeNull();
    expect(fig().limbs).toHaveLength(MAX_EXTRA_ARMS);
  });

  it('extra-arm poses are independent of the base arm and of each other', () => {
    const [a, b] = addArmPair()!;
    setJointAxis('forearm.L', 'y', 80, a);
    setJointAxis('forearm.R', 'y', 30, b);
    expect(fig().pose['forearm.L']).toBeUndefined();
    expect(fig().limbs[0]!.pose['forearm.L']).toEqual({ x: 0, y: 80, z: 0 });
    expect(fig().limbs[1]!.pose['forearm.R']).toEqual({ x: 0, y: 30, z: 0 });
    setJointAxis('forearm.L', 'y', 0, a); // back to rest → sparse
    expect(fig().limbs[0]!.pose).toEqual({});
  });

  it('reset pose clears every arm but keeps the arms and their placement', () => {
    const id = addArm('R')!;
    setArmAttachAxis(id, 'offset', 1, -0.2);
    setJointAxis('hand.R', 'z', 20, id);
    resetWholePose();
    expect(fig().limbs[0]!.pose).toEqual({});
    expect(fig().limbs[0]!.attach.offset[1]).toBe(-0.2);
  });

  it('mirror arm to other side creates a mirrored copy', () => {
    const id = addArm('L')!;
    setJointAxis('forearm.L', 'y', 70, id);
    const copy = mirrorArmToOtherSide(id)!;
    const c = fig().limbs.find((l) => l.id === copy)!;
    expect(c.side).toBe('R');
    expect(c.pose).toEqual({ 'forearm.R': { x: 0, y: 70, z: 0 } });
  });
});

describe('attachments (domain)', () => {
  it('chooses sensible targets: head for headwear, selected arm hand, else a free hand', () => {
    expect(chooseTarget(ASSET_MAP.get('crown-mukut')!)).toEqual({ jointId: 'head' });
    expect(chooseTarget(ASSET_MAP.get('trishul')!)).toEqual({ jointId: 'hand.R' });
    const id = addArm('L')!;
    useWorkspaceStore.getState().select({ kind: 'joint', jointId: 'forearm.L', limbId: id });
    expect(chooseTarget(ASSET_MAP.get('trishul')!)).toEqual({ jointId: 'hand.L', limbId: id });
    useWorkspaceStore.getState().select(null);
    addAttachment('damaru'); // right hand taken
    expect(chooseTarget(ASSET_MAP.get('trishul')!)).toEqual({ jointId: 'hand.L' });
  });

  it('adding a held object curls that hand; hair replaces hair', () => {
    addAttachment('trishul', { jointId: 'hand.L' });
    expect(fig().pose['index1.L']?.z).toBeGreaterThan(50);
    addAttachment('hair-short');
    addAttachment('hair-jata');
    expect(fig().attachments.map((a) => a.assetId)).toEqual(['trishul', 'hair-jata']);
  });

  it('removing an arm removes its items and clears a selection inside it; undo restores', () => {
    const id = addArm('L')!;
    const item = addAttachment('lotus', { jointId: 'hand.L', limbId: id })!;
    expect(useWorkspaceStore.getState().selection).toEqual({ kind: 'attachment', id: item });
    removeArm(id);
    expect(fig().attachments).toEqual([]);
    expect(useWorkspaceStore.getState().selection).toBeNull();
    undo();
    expect(fig().limbs).toHaveLength(1);
    expect(fig().attachments.map((a) => a.id)).toEqual([item]);
    redo();
    expect(fig().attachments).toEqual([]);
  });

  it('retarget re-places at the new joint default (mirrored for the right side); duplicate gets a new id', () => {
    const id = addAttachment('trishul', { jointId: 'hand.L' })!;
    retargetAttachment(id, { jointId: 'hand.R' });
    const a = fig().attachments[0]!;
    expect(a.target).toEqual({ jointId: 'hand.R' });
    expect(a.transform.position[0]).toBeCloseTo(-defaultTransform(ASSET_MAP.get('trishul')!, 'hand.L').position[0]);
    const d = duplicateAttachment(id)!;
    expect(d).not.toBe(id);
    expect(fig().attachments).toHaveLength(2);
  });

  it('every catalogue asset has geometry, metadata and a default for each mount', () => {
    // A creature's trappings are built on the creature (engine/creatures/trappings.test.ts).
    for (const asset of ASSETS.filter((a) => !a.creature)) {
      expect(PROCEDURAL_BUILDERS).toContain(asset.source.replace('procedural:', ''));
      expect(asset.licence).toBeTruthy();
      for (const m of asset.mounts) expect(asset.defaults[m]).toBeDefined();
      expect(instantiateAsset(asset.source).missing).toBe(false);
    }
    expect(instantiateAsset('procedural:nope').missing).toBe(true);
    expect(new Set(ASSETS.map((a) => a.id)).size).toBe(ASSETS.length);
    // Builds every item once, the ape head (about 1.7 s) and the mask traced on it (about 0.9 s) among them.
  }, 20_000);
});

describe('mirroring the whole figure', () => {
  it('flips arms and items to the other side and is an involution', () => {
    const id = addArm('L')!;
    setArmAttachAxis(id, 'offset', 0, 0.03);
    setJointAxis('hand.L', 'z', 25, id);
    addAttachment('trishul', { jointId: 'hand.L', limbId: id });
    addAttachment('crescent-moon');
    const before = structuredClone({ joints: fig().pose, hips: fig().hips, limbs: fig().limbs, attachments: fig().attachments });
    mirrorWholePose();
    expect(fig().limbs[0]!.side).toBe('R');
    expect(fig().limbs[0]!.pose['hand.R']).toEqual({ x: 0, y: 0, z: 25 });
    expect(fig().limbs[0]!.pose['index1.R']?.z).toBeGreaterThan(50); // the grip came along
    expect(Object.keys(fig().limbs[0]!.pose).every((k) => k.endsWith('.R'))).toBe(true);
    expect(fig().limbs[0]!.attach.offset[0]).toBe(0.03); // side-symmetric value
    expect(fig().attachments[0]!.target).toEqual({ jointId: 'hand.R', limbId: id });
    expect(fig().attachments[1]!.transform.position[0]).toBeCloseTo(-0.055);
    expect(mirrorFigure(mirrorFigure(before))).toEqual(before);
  });
});

describe('project format v2', () => {
  const withParts = () => {
    const id = addArm('L')!;
    setJointAxis('forearm.L', 'y', 45, id);
    addAttachment('trishul', { jointId: 'hand.L', limbId: id });
    addAttachment('crown-mukut');
    const t = '2026-01-01T00:00:00.000Z';
    useProjectStore.setState({ id: 'p1', name: 'Deity', createdAt: t, updatedAt: t });
    return captureProject();
  };

  it('round-trips arms and attachments; loading restores them exactly', () => {
    const doc = withParts();
    const parsed = parseProjectDocument(parseJsonText(JSON.stringify(doc)));
    expect(parsed).toEqual(doc);
    useFigureStore.setState(initialFigure, true);
    loadIntoStores(parsed, { persisted: true, restoreCamera: false });
    expect(fig().limbs).toEqual(doc.figures[0]!.limbs);
    expect(fig().attachments).toEqual(doc.figures[0]!.attachments);
  });

  it('upgrades version-1 files (no arms or items) automatically', () => {
    const v1 = blankProject('Old') as unknown as Record<string, unknown> & { figures: Record<string, unknown>[] };
    v1.version = 1;
    delete v1.figures[0]!.limbs;
    delete v1.figures[0]!.attachments;
    delete (v1.scene as Record<string, unknown>).objects;
    delete v1.figures[0]!.skin;
    const doc = parseProjectDocument(v1);
    expect(doc.version).toBe(PROJECT_VERSION);
    expect(doc.figures[0]!.skin).toBeNull();
    expect(doc.scene.objects).toEqual([]);
    expect(doc.figures[0]!.limbs).toEqual([]);
    expect(doc.figures[0]!.attachments).toEqual([]);
  });

  const rejects = (mutate: (f: { limbs: LimbInstance[]; attachments: Attachment[] }) => void) => {
    const doc = withParts();
    mutate(doc.figures[0] as never);
    try {
      parseProjectDocument(JSON.parse(JSON.stringify(doc)));
    } catch (e) {
      expect(e).toBeInstanceOf(DocumentError);
      return (e as Error).message;
    }
    throw new Error('expected rejection');
  };

  it('rejects dangling or inconsistent references with readable messages', () => {
    expect(rejects((f) => (f.attachments[0]!.target.limbId = 'ghost'))).toMatch(/arm or head that does not exist/);
    expect(rejects((f) => (f.attachments[0]!.target.jointId = 'thigh.L'))).toMatch(/not a joint of a left arm/);
    expect(rejects((f) => (f.limbs[0]!.pose = { 'forearm.R': { x: 0, y: 1, z: 0 } }))).toMatch(/not a joint of a left arm/);
    expect(rejects((f) => f.limbs.push(structuredClone(f.limbs[0]!)))).toMatch(/Duplicate limb id/);
    expect(rejects((f) => (f.limbs[0]!.attach.scale = 0))).toMatch(/scale/i);
    expect(rejects((f) => (f.attachments[0]!.transform.position = [Number.NaN, 0, 0]))).toBeTruthy();
  });

  it('keeps items whose asset is unknown (no silent loss)', () => {
    const doc = withParts();
    doc.figures[0]!.attachments[1]!.assetId = 'future-asset';
    expect(parseProjectDocument(JSON.parse(JSON.stringify(doc))).figures[0]!.attachments[1]!.assetId).toBe('future-asset');
  });

  it('pose files carry extra-arm poses; v1 pose files still load', () => {
    const v1 = { format: POSE_FORMAT, version: 1, rig: CANONICAL_RIG_ID, pose: { joints: {}, hips: [0, 0, 0] } };
    expect(parsePoseDocument(v1).version).toBe(POSE_VERSION);
    const v2 = { ...v1, version: 2, limbPoses: { a1: { 'forearm.L': { x: 0, y: 10, z: 0 } } } };
    expect(parsePoseDocument(v2).limbPoses).toEqual(v2.limbPoses);
    expect(parsePoseDocument(v2).contacts).toBeUndefined();
  });

  it('pose files (v3) carry the contacts the pose made, validated', () => {
    const v3 = {
      format: POSE_FORMAT,
      version: 3,
      rig: CANONICAL_RIG_ID,
      pose: { joints: {}, hips: [0, 0, 0] },
      contacts: [{ kind: 'palms' }, { kind: 'sole-on', side: 'L', on: ['thigh.R'] }, { kind: 'tips', side: 'R', a: 'thumb', b: 'index' }],
      grounded: true,
    };
    expect(parsePoseDocument(v3).contacts).toEqual(v3.contacts);
    expect(() => parsePoseDocument({ ...v3, contacts: [{ kind: 'hug' }] })).toThrow();
    expect(() => parsePoseDocument({ ...v3, contacts: [{ kind: 'tips', side: 'X', a: 'thumb', b: 'index' }] })).toThrow();
  });

  it('labels joints of extra arms by arm number', () => {
    const a = addArm('L')!;
    const b = addArm('L')!;
    expect(jointRefLabel({ jointId: 'hand.L', limbId: b }, fig().limbs)).toMatch(/^Left arm 3 · /);
    expect(jointRefLabel({ jointId: 'forearm.L', limbId: a }, fig().limbs)).toMatch(/^Left arm 2 · /);
    expect(PROJECT_FORMAT).toBe('akriti.project');
  });
});
