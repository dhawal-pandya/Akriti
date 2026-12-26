import { beforeEach, describe, expect, it } from 'vitest';
import { defaultHairFor, HAIR_STYLES, hairSettings } from '../../data/assets/hairStyles';
import { ASSET_MAP } from '../../data/assets/catalogue';
import { parseJsonText, parseProjectDocument } from '../../persistence/migrations';
import { PROJECT_VERSION } from '../../persistence/schemas';
import { useFigureStore } from '../../store/figureStore';
import { clearHistory, markHistoryBoundary, undo } from '../../store/historyStore';
import { useProjectStore } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { blankProject, captureProject, loadIntoStores } from '../projects/projectDocument';
import { SOFT_DEFS, softKey } from '../../engine/drape/softParts';
import { resetAttachmentHair, setAttachmentHair, switchBodyModel } from './attachmentActions';

/** Phase 5.8: hair settings and wind are composition data (saved, undoable); new figures have hair. */

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();
const fig = () => useFigureStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  const t = '2026-01-01T00:00:00.000Z';
  useProjectStore.setState({ id: 'p1', name: 'Hair', createdAt: t, updatedAt: t });
  loadIntoStores(blankProject(), { persisted: false, restoreCamera: false });
  clearHistory();
  markHistoryBoundary();
});

describe('default hair', () => {
  it('a new figure starts with hair for its body, which follows a body switch until it is changed', () => {
    expect(fig().attachments.map((a) => a.assetId)).toEqual([defaultHairFor(fig().bodyModelId)]);
    expect(defaultHairFor('ubc-male')).toBe('hair-short');
    expect(defaultHairFor('ubc-female')).toBe('hair-long');
    switchBodyModel('ubc-female');
    expect(fig().attachments.map((a) => a.assetId)).toEqual(['hair-long']);
    // Changed hair stays as it is.
    setAttachmentHair(fig().attachments[0]!.id, { colour: '#a8763e' });
    switchBodyModel('ubc-male');
    expect(fig().attachments.map((a) => a.assetId)).toEqual(['hair-long']);
  });
});

describe('hair settings', () => {
  it('apply over the style defaults, undo, and reset', () => {
    const id = fig().attachments[0]!.id;
    expect(hairSettings('hair-short', undefined)).toEqual(HAIR_STYLES['hair-short']!.defaults);
    setAttachmentHair(id, { length: 1.4, curl: 0.5 });
    expect(fig().attachments[0]!.hair).toEqual({ length: 1.4, curl: 0.5 });
    expect(hairSettings('hair-short', fig().attachments[0]!.hair).length).toBe(1.4);
    markHistoryBoundary();
    resetAttachmentHair(id);
    expect(fig().attachments[0]!.hair).toBeUndefined();
    undo();
    expect(fig().attachments[0]!.hair).toEqual({ length: 1.4, curl: 0.5 });
  });

  it('every hair style and flowing item in the catalogue has a soft definition with a usable plan', () => {
    const soft = [...ASSET_MAP.values()].filter((a) => softKey(a.source) in SOFT_DEFS);
    expect(soft.map((a) => a.id)).toEqual(expect.arrayContaining(['hair-long', 'hair-curly', 'hair-ponytail', 'hair-braids', 'hair-dreads', 'hair-wild', 'hair-jata', 'hair-crew', 'hair-side-part', 'hair-swept', 'hair-tousled', 'hair-shoulder', 'hair-topknot', 'hair-shikha', 'rudraksha-mala', 'mund-mala', 'pasha', 'damaru', 'japa-mala', 'held-garland']));
    for (const a of soft) {
      const plan = SOFT_DEFS[softKey(a.source)]!.plan({ bodyKey: 'ubc-female', underCrown: false, quality: 'low', side: 'L' });
      // Short facial hair is fixed to the face (nothing to drape); only a long beard hangs.
      if (a.category === 'facial-hair' && a.id !== 'beard-long') continue;
      expect(plan.chains.length, a.id).toBeGreaterThan(0);
      for (const c of plan.chains) expect(c.rest.every(Number.isFinite), a.id).toBe(true);
    }
  });
});

describe('wind', () => {
  it('is clamped, undoable, and saved with the project (since format v6)', () => {
    fig().setWind({ direction: 450, strength: 3 });
    expect(fig().wind).toEqual({ direction: 90, strength: 1 });
    markHistoryBoundary();
    fig().setWind({ direction: 10, strength: 0.2 });
    undo();
    expect(fig().wind).toEqual({ direction: 90, strength: 1 });
    fig().setWind({ direction: 200, strength: 0.4 });
    setAttachmentHair(fig().attachments[0]!.id, { colour: '#5a1a2e', parting: 'left' });
    const doc = captureProject();
    expect(doc.version).toBe(PROJECT_VERSION);
    expect(PROJECT_VERSION).toBeGreaterThanOrEqual(6);
    const parsed = parseProjectDocument(parseJsonText(JSON.stringify(doc)));
    useFigureStore.setState(initialFigure, true);
    loadIntoStores(parsed, { persisted: true, restoreCamera: false });
    expect(fig().wind).toEqual({ direction: 200, strength: 0.4 });
    expect(fig().attachments[0]!.hair).toEqual({ colour: '#5a1a2e', parting: 'left' });
  });

  it('opens version-5 files in still air, and rejects invalid hair or wind', () => {
    const doc = captureProject() as unknown as { version: number; scene: Record<string, unknown>; figures: { attachments: Record<string, unknown>[] }[] };
    doc.version = 5;
    delete doc.scene.wind;
    expect(parseProjectDocument(parseJsonText(JSON.stringify(doc))).scene.wind).toEqual({ direction: 90, strength: 0 });

    const bad = captureProject() as unknown as { scene: Record<string, unknown>; figures: { attachments: Record<string, unknown>[] }[] };
    bad.scene.wind = { direction: 90, strength: 4 };
    expect(() => parseProjectDocument(parseJsonText(JSON.stringify(bad)))).toThrow();
    const bad2 = captureProject() as unknown as { figures: { attachments: Record<string, unknown>[] }[] };
    bad2.figures[0]!.attachments[0]!.hair = { colour: 'red' };
    expect(() => parseProjectDocument(parseJsonText(JSON.stringify(bad2)))).toThrow();
    bad2.figures[0]!.attachments[0]!.hair = { length: 9 };
    expect(() => parseProjectDocument(parseJsonText(JSON.stringify(bad2)))).toThrow();
  });
});
