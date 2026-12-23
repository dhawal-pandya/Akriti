import { useFigureStore } from '../../store/figureStore';
import { markHistoryBoundary } from '../../store/historyStore';
import type { FaceExpression } from '../../types/figure';

/**
 * The face (Roadmap 2, Phase 9). Picking an expression is one undo step and
 * keeps the current strength (full strength the first time); a strength drag
 * is one step. Neutral clears the expression.
 */
export function setFaceExpression(expression: FaceExpression['expression'] | null): void {
  const store = useFigureStore.getState();
  if ((store.face?.expression ?? null) === expression) return;
  markHistoryBoundary();
  store.setFace(expression ? { expression, amount: store.face?.amount ?? 1 } : null);
}

/** The strength of the current expression (0–1). Nothing without an expression. */
export function setFaceAmount(amount: number): void {
  const store = useFigureStore.getState();
  if (!store.face) return;
  store.setFace({ expression: store.face.expression, amount: Math.max(0.05, amount) });
}
