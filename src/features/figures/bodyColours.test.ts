import { beforeEach, describe, expect, it } from 'vitest';
import { BODY_COLOUR_PARTS, DEFAULT_COLOURS, normaliseColours } from '../../data/defaults/bodyColours';
import { ICONIC_SKINS } from '../../data/defaults/skinTones';
import { SCENE_TEMPLATES } from '../../data/scenes/sceneTemplates';
import { parseJsonText, parseProjectDocument } from '../../persistence/migrations';
import { useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep, clearHistory, redo, undo } from '../../store/historyStore';
import { useProjectStore } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { captureProject, loadIntoStores } from '../projects/projectDocument';
import { sceneDocument } from '../scenes/sceneDocument';
import { activateFigure, addFigure, duplicateFigure, figureData } from './compositionActions';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();
const initialComposition = useCompositionStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  useCompositionStore.setState(initialComposition, true);
  clearHistory();
});

const fig = () => useFigureStore.getState();

describe('face and body colours (data)', () => {
  it('offers every part, each with swatches in #rrggbb', () => {
    expect(BODY_COLOUR_PARTS.map((p) => p.id).sort()).toEqual(Object.keys(DEFAULT_COLOURS).sort());
    for (const p of BODY_COLOUR_PARTS) {
      expect(p.swatches.length).toBeGreaterThan(1);
      for (const s of p.swatches) expect(s.hex).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('normalises: lower-case #rrggbb per part, null for anything else, null when nothing is coloured', () => {
    expect(normaliseColours({ lips: 'C4707C', eyes: 'blue' })).toEqual({ ...DEFAULT_COLOURS, lips: '#c4707c' });
    expect(normaliseColours({ lips: null })).toBeNull();
    expect(normaliseColours(null)).toBeNull();
  });

  it('Shyama brings pink lids, lips, palms and soles', () => {
    const shyama = ICONIC_SKINS.find((s) => s.id === 'shyama')!;
    expect(shyama.colours).toMatchObject({ lids: expect.any(String), lips: expect.any(String), hands: expect.any(String), feet: expect.any(String) });
  });
});

describe('face and body colours (figure)', () => {
  it('starts as modelled; parts are set one at a time, undoably; null clears them all', () => {
    expect(fig().colours).toBeNull();
    asHistoryStep(() => fig().setColours({ lips: '#c4707c' }));
    asHistoryStep(() => fig().setColours({ eyes: '#3f6a9c' }));
    expect(fig().colours).toEqual({ ...DEFAULT_COLOURS, lips: '#c4707c', eyes: '#3f6a9c' });
    asHistoryStep(() => fig().setColours({ lips: null }));
    expect(fig().colours).toEqual({ ...DEFAULT_COLOURS, eyes: '#3f6a9c' });
    asHistoryStep(() => fig().setColours(null));
    expect(fig().colours).toBeNull();
    undo();
    undo();
    expect(fig().colours?.lips).toBe('#c4707c');
    redo();
    expect(fig().colours?.lips).toBeNull();
  });

  it('setting the same colour again makes no undo step', () => {
    asHistoryStep(() => fig().setColours({ lips: '#c4707c' }));
    const before = fig().colours;
    asHistoryStep(() => fig().setColours({ lips: '#C4707C' }));
    expect(fig().colours).toBe(before);
    undo();
    expect(fig().colours).toBeNull();
  });

  it('each figure keeps its own colours; a duplicate copies them', () => {
    fig().setColours({ lips: '#c4707c' });
    const first = useCompositionStore.getState().activeId;
    const second = addFigure()!;
    expect(fig().colours).toBeNull();
    fig().setColours({ feet: '#b3242c' });
    activateFigure(first);
    expect(fig().colours?.lips).toBe('#c4707c');
    expect(figureData(second)!.colours).toEqual({ ...DEFAULT_COLOURS, feet: '#b3242c' });
    expect(figureData(duplicateFigure(first)!)!.colours?.lips).toBe('#c4707c');
  });

  it('is saved and restored; bad colours are rejected; older files open as modelled', () => {
    fig().setColours({ lips: '#c4707c', hands: '#c47080' });
    const t = '2026-01-01T00:00:00.000Z';
    useProjectStore.setState({ id: 'p1', name: 'Shyama', createdAt: t, updatedAt: t });
    const doc = captureProject();
    expect(doc.figures[0]!.colours).toEqual({ ...DEFAULT_COLOURS, lips: '#c4707c', hands: '#c47080' });
    const parsed = parseProjectDocument(parseJsonText(JSON.stringify(doc)));
    useFigureStore.setState(initialFigure, true);
    loadIntoStores(parsed, { persisted: true, restoreCamera: false });
    expect(fig().colours?.hands).toBe('#c47080');

    const bad = captureProject() as unknown as { figures: Record<string, unknown>[] };
    bad.figures[0]!.colours = { lips: 'pink' };
    expect(() => parseProjectDocument(parseJsonText(JSON.stringify(bad)))).toThrow(/Body colours/);
    delete bad.figures[0]!.colours;
    expect(parseProjectDocument(parseJsonText(JSON.stringify(bad))).figures[0]!.colours).toBeNull();
  });

  it('scene templates can colour their figures', () => {
    const t = SCENE_TEMPLATES[0]!;
    const doc = sceneDocument({ ...t, figures: t.figures.map((f, i) => (i === 0 ? { ...f, colours: { lips: '#C4707C' } } : f)) });
    expect(doc.figures[0]!.colours).toEqual({ ...DEFAULT_COLOURS, lips: '#c4707c' });
  });
});
