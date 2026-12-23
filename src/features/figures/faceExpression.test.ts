import { beforeEach, describe, expect, it } from 'vitest';
import { FACE_EXPRESSION_INFO, normaliseFace } from '../../data/defaults/faceExpressions';
import { SCENE_TEMPLATES } from '../../data/scenes/sceneTemplates';
import { FACE_EXPRESSIONS } from '../../engine/rigging/faceExpressions';
import { parseJsonText, parseProjectDocument } from '../../persistence/migrations';
import { useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep, clearHistory, redo, undo } from '../../store/historyStore';
import { useProjectStore } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { FaceExpression } from '../../types/figure';
import { captureProject, loadIntoStores } from '../projects/projectDocument';
import { sceneDocument } from '../scenes/sceneDocument';
import { activateFigure, addFigure, duplicateFigure, figureData } from './compositionActions';
import { setFaceAmount, setFaceExpression } from './faceActions';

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

describe('face expressions (data)', () => {
  it('offers exactly the expressions the engine builds, each with a note', () => {
    expect(FACE_EXPRESSION_INFO.map((e) => e.id)).toEqual([...FACE_EXPRESSIONS]);
    for (const e of FACE_EXPRESSION_INFO) expect(e.note.length).toBeGreaterThan(20);
  });

  it('normalises: strength 0–1 to two decimals, none at 0 or for an unknown expression', () => {
    expect(normaliseFace({ expression: 'smile', amount: 0.456 })).toEqual({ expression: 'smile', amount: 0.46 });
    expect(normaliseFace({ expression: 'smile', amount: 7 })).toEqual({ expression: 'smile', amount: 1 });
    expect(normaliseFace({ expression: 'smile', amount: 0 })).toBeNull();
    expect(normaliseFace({ expression: 'smile', amount: Number.NaN })).toBeNull();
    expect(normaliseFace({ expression: 'grin', amount: 1 } as unknown as FaceExpression)).toBeNull();
    expect(normaliseFace(null)).toBeNull();
  });
});

describe('face expressions (figure)', () => {
  it('starts neutral; an expression starts at 50% (the usual look); picking and strength are undoable, Neutral clears', () => {
    expect(fig().face).toBeNull();
    setFaceExpression('serene');
    expect(fig().face).toEqual({ expression: 'serene', amount: 0.5 });
    // A slider drag is its own step (a gesture in the app).
    asHistoryStep(() => setFaceAmount(0.4));
    expect(fig().face).toEqual({ expression: 'serene', amount: 0.4 });
    // A new expression keeps the strength.
    setFaceExpression('fierce');
    expect(fig().face).toEqual({ expression: 'fierce', amount: 0.4 });
    setFaceExpression(null);
    expect(fig().face).toBeNull();
    undo();
    expect(fig().face).toEqual({ expression: 'fierce', amount: 0.4 });
    undo();
    expect(fig().face).toEqual({ expression: 'serene', amount: 0.4 });
    undo();
    expect(fig().face).toEqual({ expression: 'serene', amount: 0.5 });
    undo();
    expect(fig().face).toBeNull();
    redo();
    expect(fig().face).toEqual({ expression: 'serene', amount: 0.5 });
  });

  it('the strength never reaches 0 from the slider, and does nothing without an expression', () => {
    setFaceAmount(0.5);
    expect(fig().face).toBeNull();
    setFaceExpression('smile');
    setFaceAmount(0);
    expect(fig().face).toEqual({ expression: 'smile', amount: 0.05 });
  });

  it('picking the current expression again makes no undo step', () => {
    setFaceExpression('smile');
    setFaceExpression('smile');
    undo();
    expect(fig().face).toBeNull();
  });

  it('each figure keeps its own face, and a duplicate copies it', () => {
    setFaceExpression('fierce');
    const first = useCompositionStore.getState().activeId;
    const second = addFigure()!;
    expect(fig().face).toBeNull();
    setFaceExpression('serene');
    activateFigure(first);
    expect(fig().face).toEqual({ expression: 'fierce', amount: 0.5 });
    expect(figureData(second)!.face).toEqual({ expression: 'serene', amount: 0.5 });
    const copy = duplicateFigure(first)!;
    expect(figureData(copy)!.face).toEqual({ expression: 'fierce', amount: 0.5 });
  });

  it('is saved in the project and restored on load; invalid strengths are rejected', () => {
    setFaceExpression('smile');
    setFaceAmount(0.7);
    const t = '2026-01-01T00:00:00.000Z';
    useProjectStore.setState({ id: 'p1', name: 'Smile', createdAt: t, updatedAt: t });
    const doc = captureProject();
    expect(doc.figures[0]!.face).toEqual({ expression: 'smile', amount: 0.7 });
    const parsed = parseProjectDocument(parseJsonText(JSON.stringify(doc)));
    useFigureStore.setState(initialFigure, true);
    loadIntoStores(parsed, { persisted: true, restoreCamera: false });
    expect(fig().face).toEqual({ expression: 'smile', amount: 0.7 });

    const bad = captureProject() as unknown as { figures: Record<string, unknown>[] };
    bad.figures[0]!.face = { expression: 'smile', amount: 2 };
    expect(() => parseProjectDocument(parseJsonText(JSON.stringify(bad)))).toThrow(/Expression strength/);
    bad.figures[0]!.face = { expression: 'grin', amount: 1 };
    expect(() => parseProjectDocument(parseJsonText(JSON.stringify(bad)))).toThrow();
    delete bad.figures[0]!.face;
    expect(parseProjectDocument(parseJsonText(JSON.stringify(bad))).figures[0]!.face).toBeNull();
  });

  it('scene templates carry a face (and skin) to their figures', () => {
    const t = SCENE_TEMPLATES[0]!;
    const doc = sceneDocument({ ...t, figures: t.figures.map((f, i) => (i === 0 ? { ...f, face: { expression: 'serene', amount: 0.8 } } : f)) });
    expect(doc.figures[0]!.face).toEqual({ expression: 'serene', amount: 0.8 });
    expect(sceneDocument({ ...t, figures: t.figures.map(({ face: _face, ...f }) => f) }).figures.every((f) => f.face === null)).toBe(true);
  });
});
