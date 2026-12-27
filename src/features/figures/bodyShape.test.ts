import { beforeEach, describe, expect, it } from 'vitest';
import { BODY_TYPES, bodyTypeValues } from '../../data/bodies/bodyTypes';
import { ICONOGRAPHIC } from '../../data/bodies/iconographic';
import { bodyKeyOf, FACE_SECTIONS, normaliseShape, normaliseShapeValues, SHAPE_PARAMS, shapeKey } from '../../data/bodies/shapeParams';
import { BODY_FORMAT, parseBodyLibrary } from '../../persistence/bodySchemas';
import { parseJsonText, parseProjectDocument } from '../../persistence/migrations';
import { PROJECT_VERSION } from '../../persistence/schemas';
import { useFigureStore } from '../../store/figureStore';
import { clearHistory, markHistoryBoundary, redo, undo, useHistoryStore } from '../../store/historyStore';
import { useProjectStore } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { captureProject, loadIntoStores } from '../projects/projectDocument';
import { bodyLibraryDocument } from './bodyLibrary';
import { applyBodyType, applyIconographic, applyShapeValues, matchingBodyType, resetShape, setShapeValue } from './shapeActions';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  clearHistory();
  markHistoryBoundary();
});

const fig = () => useFigureStore.getState();
const steps = () => useHistoryStore.getState().past.length;

describe('shape values', () => {
  it('are clamped to each slider’s range, rounded, and dropped at their default', () => {
    expect(normaliseShapeValues({ height: 2, headSize: 1, weight: 0.12345, belly: -1 })).toEqual({ height: 1.15, weight: 0.123 });
    expect(normaliseShape({ type: null, values: { headSize: 1 } })).toBeNull();
    expect(normaliseShape({ type: 'lean', values: {} })).toEqual({ type: 'lean', values: {} });
  });

  it('key the body: the same shape gives the same key, the stock shape none', () => {
    expect(shapeKey({})).toBe('');
    expect(shapeKey({ weight: 0.5, height: 1.1 })).toBe(shapeKey({ height: 1.1, weight: 0.5 }));
    expect(bodyKeyOf('ubc-male', null)).toBe('ubc-male');
    expect(bodyKeyOf('ubc-male', { type: null, values: { weight: 0.5 } })).toMatch(/^ubc-male~/);
  });

  it('every slider has a sensible range round its default', () => {
    for (const p of SHAPE_PARAMS) {
      expect(p.min).toBeLessThanOrEqual(p.default);
      expect(p.max).toBeGreaterThan(p.default);
    }
  });

  it('every face slider sits in one of Body → Face’s sections, and every section has some (Phase 13.7)', () => {
    const face = SHAPE_PARAMS.filter((p) => p.group === 'face');
    for (const p of face) expect(FACE_SECTIONS.map((x) => x.id), p.id).toContain(p.section);
    for (const x of FACE_SECTIONS) expect(face.filter((p) => p.section === x.id).length, x.id).toBeGreaterThan(0);
    expect(SHAPE_PARAMS.filter((p) => p.group !== 'face' && p.section)).toEqual([]);
  });

  it('every body type and iconographic proportion is within the sliders’ ranges and documented', () => {
    for (const t of BODY_TYPES)
      for (const g of ['masculine', 'feminine'] as const) {
        const v = bodyTypeValues(t, g);
        expect(normaliseShapeValues(v), `${t.id} ${g}`).toEqual(Object.fromEntries(Object.entries(v).filter(([id, x]) => x !== SHAPE_PARAMS.find((p) => p.id === id)!.default)));
      }
    for (const p of ICONOGRAPHIC) {
      expect(p.source.length).toBeGreaterThan(20);
      expect(normaliseShapeValues(p.values)).toEqual(p.values);
    }
  });
});

describe('sculpting the figure', () => {
  it('a slider drag is one undo step, separate from the pose edit before it', () => {
    fig().setJointRotation('head', { x: 0, y: 20, z: 0 });
    markHistoryBoundary();
    const before = steps();
    for (const v of [1.02, 1.05, 1.1]) setShapeValue('height', v);
    expect(fig().shape?.values).toEqual({ height: 1.1 });
    expect(steps()).toBe(before + 1);
    undo();
    expect(fig().shape).toBeNull();
    expect(fig().pose.head).toEqual({ x: 0, y: 20, z: 0 });
    redo();
    expect(fig().shape?.values).toEqual({ height: 1.1 });
  });

  it('a pose edit straight after a sculpt is its own step', () => {
    setShapeValue('weight', 0.5);
    fig().setJointRotation('head', { x: 0, y: 10, z: 0 });
    undo();
    expect(fig().shape?.values).toEqual({ weight: 0.5 });
    expect(fig().pose.head ?? { x: 0, y: 0, z: 0 }).toEqual({ x: 0, y: 0, z: 0 });
    undo();
    expect(fig().shape).toBeNull();
  });

  it('body types replace the shape; iconographic proportions add to it; reset returns the stock body', () => {
    applyBodyType('heavy');
    expect(fig().shape?.type).toBe('heavy');
    expect(matchingBodyType()).toBe('heavy');
    applyIconographic('ajanubahu');
    expect(fig().shape?.values.armLength).toBe(1.35);
    expect(fig().shape?.values.weight).toBe(bodyTypeValues(BODY_TYPES.find((t) => t.id === 'heavy')!, 'masculine').weight);
    expect(matchingBodyType()).toBeNull();
    applyBodyType('lean');
    expect(fig().shape?.values.armLength).toBeUndefined();
    resetShape();
    expect(fig().shape).toBeNull();
    expect(matchingBodyType()).toBe('superhero');
    // Each was its own step.
    for (const expected of ['lean', 'heavy', 'heavy', null]) {
      undo();
      expect(fig().shape?.type ?? null).toBe(expected);
    }
  });

  it('body types differ between the masculine and feminine bodies where they should', () => {
    fig().setBodyModel('ubc-female');
    applyBodyType('muscular');
    const female = fig().shape!.values;
    fig().setBodyModel('ubc-male');
    applyBodyType('muscular');
    expect(fig().shape!.values).not.toEqual(female);
  });

  it('setting the same shape again changes nothing (no empty undo step)', () => {
    applyShapeValues({ headSize: 1.2 });
    const n = steps();
    applyShapeValues({ headSize: 1.2 });
    expect(steps()).toBe(n);
  });
});

describe('body shape in the project (format v5)', () => {
  it('is saved and restored on load', () => {
    applyBodyType('athletic');
    setShapeValue('headSize', 1.2);
    const t = '2026-01-01T00:00:00.000Z';
    useProjectStore.setState({ id: 'p1', name: 'Shaped', createdAt: t, updatedAt: t });
    const doc = captureProject();
    expect(doc.version).toBe(PROJECT_VERSION);
    expect(PROJECT_VERSION).toBeGreaterThanOrEqual(5);
    const saved = doc.figures[0]!.shape;
    expect(saved?.type).toBe('athletic');
    expect(saved?.values.headSize).toBe(1.2);
    const parsed = parseProjectDocument(parseJsonText(JSON.stringify(doc)));
    useFigureStore.setState(initialFigure, true);
    loadIntoStores(parsed, { persisted: true, restoreCamera: false });
    expect(fig().shape).toEqual(saved);
  });

  it('opens version-4 files with the stock body, and rejects invalid shapes', () => {
    const doc = captureProject() as unknown as { version: number; figures: Record<string, unknown>[] };
    doc.version = 4;
    delete doc.figures[0]!.shape;
    expect(parseProjectDocument(parseJsonText(JSON.stringify(doc))).figures[0]!.shape).toBeNull();

    const bad = captureProject() as unknown as { figures: Record<string, unknown>[] };
    bad.figures[0]!.shape = { type: null, values: { height: 3 } };
    expect(() => parseProjectDocument(parseJsonText(JSON.stringify(bad)))).toThrow();
    bad.figures[0]!.shape = { type: null, values: { wingspan: 1 } };
    expect(() => parseProjectDocument(parseJsonText(JSON.stringify(bad)))).toThrow();
  });
});

describe('My bodies file', () => {
  const body = { id: 'b1', name: 'Tall sage', shape: { type: null, values: { height: 1.1, weight: -0.3 } }, createdAt: '2026-01-01T00:00:00.000Z' };

  it('round-trips', () => {
    const doc = bodyLibraryDocument([body]);
    expect(doc.format).toBe(BODY_FORMAT);
    expect(parseBodyLibrary(JSON.parse(JSON.stringify(doc))).bodies).toEqual([body]);
  });

  it('rejects other files, newer versions and out-of-range values with a readable message', () => {
    expect(() => parseBodyLibrary({ format: 'akriti.hands', version: 1, hands: [] })).toThrow(/not an Akriti bodies file/);
    expect(() => parseBodyLibrary({ format: BODY_FORMAT, version: 99, bodies: [] })).toThrow(/newer version/);
    expect(() => parseBodyLibrary({ format: BODY_FORMAT, version: 1, bodies: [{ ...body, shape: { type: null, values: { height: 9 } } }] })).toThrow(/invalid/);
  });
});
