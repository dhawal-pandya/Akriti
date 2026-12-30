import { useShallow } from 'zustand/react/shallow';
import type { Object3D } from 'three';
import { pickFigureData, useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import type { FigureData } from '../../types/figure';

const EMPTY = null;

/** A figure's data: live from the figure store when active, else its parked record. */
export function useFigureData(figureId: string, active: boolean): FigureData | null {
  const live = useFigureStore(useShallow((s) => (active ? pickFigureData(s) : EMPTY)));
  const parked = useCompositionStore((s) => (active ? EMPTY : (s.parked[figureId] ?? EMPTY)));
  return live ?? parked;
}

/** The figure's current data outside render (callbacks, effects): fresh from the stores. */
export function readFigureData(figureId: string, active: boolean, fallback: FigureData): FigureData {
  return active ? pickFigureData(useFigureStore.getState()) : (useCompositionStore.getState().parked[figureId] ?? fallback);
}

export function isInside(o: Object3D | null, ancestor: Object3D | null): boolean {
  for (let p = o; p; p = p.parent) if (p === ancestor) return true;
  return false;
}

/** Shown: it and every parent visible (raycasts ignore visibility). */
export function isShown(o: Object3D | null): boolean {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}
