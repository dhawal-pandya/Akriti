import { BODY_TYPE_MAP, bodyTypeValues, genderOf } from '../../data/bodies/bodyTypes';
import { ICONOGRAPHIC_MAP } from '../../data/bodies/iconographic';
import { normaliseShape, normaliseShapeValues } from '../../data/bodies/shapeParams';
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

/** A built-in body type on the current base body (replaces the shape). */
export function applyBodyType(typeId: string): void {
  const type = BODY_TYPE_MAP.get(typeId);
  if (!type) return;
  setShape({ type: type.id, values: bodyTypeValues(type, genderOf(useFigureStore.getState().bodyModelId)) }, true);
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

/** Back to the stock body. */
export function resetShape(): void {
  setShape(null, true);
}

/** The built-in type whose values the figure has exactly, if any. */
export function matchingBodyType(): string | null {
  const s = useFigureStore.getState();
  const values = JSON.stringify(normaliseShapeValues(s.shape?.values));
  for (const [id, type] of BODY_TYPE_MAP) if (JSON.stringify(normaliseShapeValues(bodyTypeValues(type, genderOf(s.bodyModelId)))) === values) return id;
  return null;
}
