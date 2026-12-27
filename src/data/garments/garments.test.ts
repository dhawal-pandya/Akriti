import { beforeEach, describe, expect, it } from 'vitest';
import { GARMENTS, GARMENT_MAP } from './garments';
import { SCENE_TEMPLATES } from '../scenes/sceneTemplates';
import { isCanonicalJointId } from '../../engine/rigging/canonicalRig';
import { parseJsonText, parseProjectDocument } from '../../persistence/migrations';
import { PROJECT_VERSION } from '../../persistence/schemas';
import { useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep, clearHistory, redo, undo } from '../../store/historyStore';
import { useProjectStore } from '../../store/projectStore';
import { captureProject, loadIntoStores } from '../../features/projects/projectDocument';
import { sceneDocument } from '../../features/scenes/sceneDocument';
import { addFigure, activateFigure, figureData } from '../../features/figures/compositionActions';

const initialFigure = useFigureStore.getState();
const initialComposition = useCompositionStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useCompositionStore.setState(initialComposition, true);
  clearHistory();
});

const fig = () => useFigureStore.getState();
const DHOTI = { id: 'g1', garmentId: 'dhoti-kaccha', colours: null, weave: null };

describe('the garment catalogue (Phase 10)', () => {
  it('is data the engine can build: known joints, cuts top above bottom, ease along the garment', () => {
    expect(GARMENTS.length).toBeGreaterThan(0);
    for (const g of GARMENTS) {
      expect(GARMENT_MAP.get(g.id)).toBe(g);
      expect(g.note.length).toBeGreaterThan(30);
      const levels = [g.fitted.top, g.fitted.bottom, ...g.hanging.map((h) => (h.kind === 'pleats' ? h.bottom : undefined))].filter((l) => l !== undefined);
      const spots = [g.fitted.band?.from, g.fitted.band?.to, ...g.hanging.flatMap((h) => (h.kind === 'strip' ? [h.from, h.to, { joint: h.bone ?? 'pelvis' }] : []))].filter((x) => x !== undefined);
      for (const p of spots) expect(isCanonicalJointId(p.joint), p.joint).toBe(true);
      for (const j of g.fitted.region ?? []) expect(isCanonicalJointId(j), j).toBe(true);
      for (const l of levels) {
        expect(isCanonicalJointId(l.from), l.from).toBe(true);
        expect(isCanonicalJointId(l.to), l.to).toBe(true);
        expect(l.t).toBeGreaterThanOrEqual(0);
        expect(l.t).toBeLessThanOrEqual(1);
      }
      const ease = g.fitted.ease;
      expect(ease[0]![0]).toBe(0);
      expect(ease[ease.length - 1]![0]).toBe(1);
      for (const [, d] of ease) expect(d).toBeGreaterThanOrEqual(g.fitted.minEase);
      for (const c of [g.look.base, g.look.border, g.look.line]) expect(c).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});

describe('garments on a figure', () => {
  it('starts with none; putting one on is one undo step', () => {
    expect(fig().garments).toEqual([]);
    asHistoryStep(() => fig().setGarments([DHOTI]));
    expect(fig().garments).toEqual([DHOTI]);
    undo();
    expect(fig().garments).toEqual([]);
    redo();
    expect(fig().garments).toEqual([DHOTI]);
  });

  it('is kept per figure: another figure has its own', () => {
    fig().setGarments([DHOTI]);
    const first = useCompositionStore.getState().activeId;
    const second = addFigure()!;
    expect(fig().garments).toEqual([]);
    activateFigure(first);
    expect(fig().garments).toEqual([DHOTI]);
    expect(figureData(second)!.garments).toEqual([]);
  });

  it('is saved with the project and restored; an older file without garments opens bare', () => {
    fig().setGarments([{ ...DHOTI, colours: { base: '#d4a017', border: null, motif: '#f0c45a' } }]);
    const t = '2026-01-01T00:00:00.000Z';
    useProjectStore.setState({ id: 'p1', name: 'Dhoti', createdAt: t, updatedAt: t });
    const doc = captureProject();
    const parsed = parseProjectDocument(parseJsonText(JSON.stringify(doc)));
    useFigureStore.setState(initialFigure, true);
    loadIntoStores(parsed, { persisted: true, restoreCamera: false });
    expect(fig().garments).toEqual([{ ...DHOTI, colours: { base: '#d4a017', border: null, motif: '#f0c45a' } }]);

    const bad = captureProject() as unknown as { figures: Record<string, unknown>[] };
    bad.figures[0]!.garments = [{ id: 'g1', garmentId: 'dhoti-kaccha', colours: { base: 'orange', border: null } }];
    expect(() => parseProjectDocument(parseJsonText(JSON.stringify(bad)))).toThrow();
    delete bad.figures[0]!.garments;
    expect(parseProjectDocument(parseJsonText(JSON.stringify(bad))).figures[0]!.garments).toEqual([]);
  });

  it('keeps its weave through a save; a file without one opens in the garment’s own pattern; an unknown one is kept', () => {
    fig().setGarments([{ ...DHOTI, garmentId: 'saree-nivi', weave: 'kanjeevaram' }]);
    const t = '2026-01-01T00:00:00.000Z';
    useProjectStore.setState({ id: 'p1', name: 'Saree', createdAt: t, updatedAt: t });
    const doc = captureProject();
    useFigureStore.setState(initialFigure, true);
    loadIntoStores(parseProjectDocument(parseJsonText(JSON.stringify(doc))), { persisted: true, restoreCamera: false });
    expect(fig().garments[0]!.weave).toBe('kanjeevaram');

    const old = JSON.parse(JSON.stringify(doc)) as { figures: { garments: Record<string, unknown>[] }[] };
    delete old.figures[0]!.garments[0]!.weave;
    expect(parseProjectDocument(old).figures[0]!.garments[0]!.weave).toBeNull();
    old.figures[0]!.garments[0]!.weave = 'a-weave-from-a-later-version';
    expect(parseProjectDocument(old).figures[0]!.garments[0]!.weave).toBe('a-weave-from-a-later-version');
  });

  it('is a version step in the project format: version 8 saves garments; a version 7 file opens, its figures bare', () => {
    const doc = captureProject();
    expect(doc.version).toBe(PROJECT_VERSION);
    const v7 = JSON.parse(JSON.stringify(doc)) as { version: number; figures: Record<string, unknown>[] };
    v7.version = 7;
    delete v7.figures[0]!.garments;
    const opened = parseProjectDocument(v7);
    expect(opened.version).toBe(PROJECT_VERSION);
    expect(opened.figures[0]!.garments).toEqual([]);
  });

  it('scenes dress their figures; an unknown garment is refused', () => {
    const study = SCENE_TEMPLATES.find((t) => t.id === 'study.rama-dhoti')!;
    const doc = sceneDocument(study);
    expect(doc.figures[0]!.garments.map((g) => g.garmentId)).toEqual(['dhoti-kaccha', 'uttariya']);
    expect(parseProjectDocument(parseJsonText(JSON.stringify(doc))).figures[0]!.garments).toHaveLength(2);
    expect(() => sceneDocument({ ...study, figures: [{ ...study.figures[0]!, garments: ['no-such-cloth'] }] })).toThrow(/no-such-cloth/);
  });
});
