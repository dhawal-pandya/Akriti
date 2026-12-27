import { BODY_TYPE_MAP, bodyTypeValues, genderOf } from '../../data/bodies/bodyTypes';
import { ICONOGRAPHIC_MAP } from '../../data/bodies/iconographic';
import { FACE_TYPE_MAP, faceValuesOf, variedFace, withFaceValues } from '../../data/bodies/faceTypes';
import { normaliseShape, normaliseShapeValues, SHAPE_PARAM_MAP } from '../../data/bodies/shapeParams';
import { useFigureStore } from '../../store/figureStore';
import { markHistoryBoundary } from '../../store/historyStore';
import type { BodyShape, ShapeParamId, ShapeValues } from '../../types/bodyShape';
import { carryContactsToShape } from '../posing/contactActions';

/**
 * Sculpting (Phase 5.5). Every change keeps the pose's joint angles, carries
 * the pose's contacts to the reshaped body (re-solved there in the same undo
 * step), and the body's items are re-fitted in the browser. A slider drag is
 * one undo step; types, proportions and resets are each one step.
 */

function setShape(next: BodyShape | null, discrete: boolean): void {
  const store = useFigureStore.getState();
  const normal = normaliseShape(next);
  if (JSON.stringify(normal) === JSON.stringify(store.shape)) return;
  carryContactsToShape(normal);
  if (discrete) markHistoryBoundary();
  store.setShape(normal);
}

/** One slider. */
export function setShapeValue(id: ShapeParamId, value: number): void {
  const shape = useFigureStore.getState().shape;
  setShape({ type: shape?.type ?? null, values: { ...(shape?.values ?? {}), [id]: value } }, false);
}

const isFace = (id: string) => SHAPE_PARAM_MAP.get(id as ShapeParamId)?.group === 'face';
/** A shape's face sliders (Phase 13.7), the muzzle and cuts included. */
const faceOf = (values: ShapeValues | undefined): ShapeValues => Object.fromEntries(Object.entries(values ?? {}).filter(([id]) => isFace(id)));

/**
 * A built-in body type on the current base body: it replaces the body and
 * the face sliders it names (Soft names some), and keeps the rest of the face
 * (Phase 13.7: a face type picked stays when the body changes).
 */
export function applyBodyType(typeId: string): void {
  const type = BODY_TYPE_MAP.get(typeId);
  if (!type) return;
  const s = useFigureStore.getState();
  setShape({ type: type.id, values: { ...faceOf(s.shape?.values), ...bodyTypeValues(type, genderOf(s.bodyModelId)) } }, true);
}

/** A face type (Phase 13.7): every face slider set to the type's (the muzzle and cuts kept); the body unchanged. */
export function applyFaceType(typeId: string): void {
  const type = FACE_TYPE_MAP.get(typeId);
  if (!type) return;
  const shape = useFigureStore.getState().shape;
  setShape({ type: shape?.type ?? null, values: withFaceValues(shape?.values, type.values) }, true);
}

/** The face as modelled (the muzzle and cuts kept); the body unchanged. */
export function resetFace(): void {
  const shape = useFigureStore.getState().shape;
  setShape({ type: shape?.type ?? null, values: withFaceValues(shape?.values, {}) }, true);
}

/** Vary (Phase 13.7): the face's sliders each nudged a little at random (`variedFace`). One undo step. */
export function varyFace(seed = Math.floor(Math.random() * 2 ** 31)): void {
  const shape = useFigureStore.getState().shape;
  setShape({ type: shape?.type ?? null, values: variedFace(shape?.values, seed) }, true);
}

/** The face type whose values the figure's face has exactly, if any ('' for the face as modelled). */
export function matchingFaceType(): string | null {
  const face = JSON.stringify(normaliseShapeValues(faceValuesOf(useFigureStore.getState().shape?.values)));
  if (face === '{}') return '';
  for (const [id, type] of FACE_TYPE_MAP) if (JSON.stringify(normaliseShapeValues(type.values)) === face) return id;
  return null;
}

/** An iconographic proportion, on top of the current shape. */
export function applyIconographic(id: string): void {
  const p = ICONOGRAPHIC_MAP.get(id);
  if (!p) return;
  const shape = useFigureStore.getState().shape;
  setShape({ type: shape?.type ?? null, values: { ...(shape?.values ?? {}), ...p.values } }, true);
}

/** Any saved shape ("My bodies"). */
export function applyShapeValues(values: ShapeValues, type: string | null = null): void {
  setShape({ type, values: normaliseShapeValues(values) }, true);
}

/** Back to the stock body; the face stays as it is (Phase 13.7; Body → Face resets the face). */
export function resetShape(): void {
  const face = faceOf(useFigureStore.getState().shape?.values);
  setShape(Object.keys(face).length ? { type: null, values: face } : null, true);
}

/**
 * The built-in type the figure's body matches exactly, if any: its body
 * sliders, and the face sliders the type names (the rest of the face is
 * the face's own).
 */
export function matchingBodyType(): string | null {
  const s = useFigureStore.getState();
  const values = normaliseShapeValues(s.shape?.values);
  const body = JSON.stringify(Object.fromEntries(Object.entries(values).filter(([id]) => !isFace(id))));
  for (const [id, type] of BODY_TYPE_MAP) {
    if (type.gender && type.gender !== genderOf(s.bodyModelId)) continue;
    const typed = normaliseShapeValues(bodyTypeValues(type, genderOf(s.bodyModelId)));
    if (JSON.stringify(Object.fromEntries(Object.entries(typed).filter(([k]) => !isFace(k)))) !== body) continue;
    if (Object.entries(typed).every(([k, v]) => !isFace(k) || values[k as ShapeParamId] === v)) return id;
  }
  return null;
}
