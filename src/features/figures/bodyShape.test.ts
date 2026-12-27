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
import { FACE_TYPE_MAP, FACE_TYPE_SLIDERS, FACE_TYPES, VARY, variedFace } from '../../data/bodies/faceTypes';
import { applyBodyType, applyFaceType, applyIconographic, applyShapeValues, matchingBodyType, matchingFaceType, resetFace, resetShape, setShapeValue, varyFace } from './shapeActions';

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

  it('a face type sets the face (the rest of the face back to the middle) and leaves the body, the muzzle and the cuts; one step each (Phase 13.7)', () => {
    applyBodyType('heavy');
    setShapeValue('noseCut', 1);
    setShapeValue('lips', 0.9);
    markHistoryBoundary();
    applyFaceType('rugged');
    const v = fig().shape!.values;
    expect(v.jaw).toBe(FACE_TYPE_MAP.get('rugged')!.values.jaw);
    expect(v.lips).toBe(FACE_TYPE_MAP.get('rugged')!.values.lips);
    expect(v.noseCut).toBe(1);
    expect(v.weight).toBe(bodyTypeValues(BODY_TYPES.find((t) => t.id === 'heavy')!, 'masculine').weight);
    expect(fig().shape!.type).toBe('heavy');
    expect(matchingFaceType()).toBe('rugged');
    expect(matchingBodyType()).toBe('heavy');
    // An edit after (its own drag): still the body type, no longer the face type.
    markHistoryBoundary();
    setShapeValue('eyeSize', 0.4);
    expect(matchingFaceType()).toBeNull();
    expect(matchingBodyType()).toBe('heavy');
    resetFace();
    expect(matchingFaceType()).toBe('');
    expect(fig().shape!.values.noseCut).toBe(1);
    expect(fig().shape!.values.eyeSize).toBeUndefined();
    undo();
    expect(fig().shape!.values.eyeSize).toBe(0.4);
    undo();
    undo();
    expect(fig().shape!.values.lips).toBe(0.9);
  });

  it('a body type keeps the face, but for the face sliders it names; Reset body keeps the face (Phase 13.7)', () => {
    applyFaceType('rugged');
    applyBodyType('lean');
    expect(matchingFaceType()).toBe('rugged');
    expect(matchingBodyType()).toBe('lean');
    // Soft names a soft face: those sliders are its, the rest of the face stays.
    applyBodyType('soft');
    expect(fig().shape!.values.softFace).toBe(0.7);
    expect(fig().shape!.values.chinWidth).toBe(FACE_TYPE_MAP.get('rugged')!.values.chinWidth);
    expect(matchingBodyType()).toBe('soft');
    resetShape();
    expect(fig().shape!.values.chinWidth).toBe(FACE_TYPE_MAP.get('rugged')!.values.chinWidth);
    expect(fig().shape!.values.muscleArms).toBeUndefined();
    expect(matchingBodyType()).toBe('superhero');
  });

  it('Vary nudges every face slider a little, the same for the same seed, within range; not the muzzle or cuts (Phase 13.7)', () => {
    const base = { ...FACE_TYPE_MAP.get('noble')!.values, muzzle: 0.5, weight: 0.3 };
    const a = variedFace(base, 7);
    expect(variedFace(base, 7)).toEqual(a);
    expect(variedFace(base, 8)).not.toEqual(a);
    expect(a.muzzle).toBe(0.5);
    expect(a.weight).toBe(0.3);
    let moved = 0;
    for (const id of FACE_TYPE_SLIDERS) {
      const p = SHAPE_PARAMS.find((x) => x.id === id)!;
      const was = base[id as keyof typeof base] ?? p.default;
      const now = a[id]!;
      expect(now).toBeGreaterThanOrEqual(p.min);
      expect(now).toBeLessThanOrEqual(p.max);
      expect(Math.abs(now - was), id).toBeLessThanOrEqual((id === 'age' ? VARY.age : VARY.share * ((p.max - p.min) / 2)) + 1e-9);
      if (Math.abs(now - was) > 0.005) moved++;
    }
    expect(moved).toBeGreaterThan(FACE_TYPE_SLIDERS.length * 0.7);
    applyFaceType('noble');
    const before = steps();
    varyFace(3);
    expect(steps()).toBe(before + 1);
    expect(matchingFaceType()).toBeNull();
  });

  it('every face type is within the sliders’ ranges, touches only face sliders, and has women’s and men’s kinds (Phase 13.7)', () => {
    for (const t of FACE_TYPES) {
      expect(normaliseShapeValues(t.values), t.id).toEqual(t.values);
      for (const id of Object.keys(t.values)) expect(FACE_TYPE_SLIDERS, `${t.id}: ${id}`).toContain(id);
      expect(t.description.length).toBeGreaterThan(20);
    }
    expect(FACE_TYPES.filter((t) => t.gender === 'feminine').map((t) => t.id)).toEqual(['cute', 'girlish', 'motherly', 'sultry', 'regal', 'elder-woman']);
    expect(FACE_TYPES.filter((t) => t.gender === 'masculine').map((t) => t.id)).toEqual(['boyish', 'rugged', 'noble', 'broad', 'soft-round', 'ascetic', 'sage']);
    expect(new Set(FACE_TYPES.map((t) => JSON.stringify(t.values))).size).toBe(FACE_TYPES.length);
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
