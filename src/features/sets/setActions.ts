import { defaultSceneSet, SET_MAP } from '../../data/sets/sets';
import { useFigureStore } from '../../store/figureStore';
import { markHistoryBoundary } from '../../store/historyStore';
import type { GroundKind, SceneSet, SetDetail, SetHour } from '../../types/set';

/**
 * Changing the set (Phase 15): each a step of the scene's history. Choosing
 * a set starts from its own hour, ground and haze; the rest change the set in place.
 */

const current = () => useFigureStore.getState().set;

function change(patch: Partial<SceneSet>): void {
  const set = current();
  if (!set) return;
  useFigureStore.getState().setSet({ ...set, ...patch });
}

/** Chooses a set, or the studio's grey (null). Unknown ids are ignored. */
export function chooseSet(id: string | null): void {
  markHistoryBoundary();
  if (id === null) {
    useFigureStore.getState().setSet(null);
    return;
  }
  const def = SET_MAP.get(id);
  if (!def || current()?.id === id) return;
  useFigureStore.getState().setSet(defaultSceneSet(def));
}

export function setSetHour(hour: SetHour): void {
  markHistoryBoundary();
  change({ hour });
}

export function setSetGround(ground: GroundKind): void {
  markHistoryBoundary();
  change({ ground });
}

export function setSetDetail(detail: SetDetail): void {
  markHistoryBoundary();
  change({ detail });
}

/** The sun's place round the scene (degrees; a slider drag is one step). */
export function setSetSun(sunFrom: number): void {
  change({ sunFrom: Math.round(((((sunFrom + 180) % 360) + 360) % 360) - 180) });
}

/** How far the backdrop is turned round the scene, degrees (−180…180, whole degrees). */
export function setSetTurn(turn: number): void {
  change({ turn: Math.round(((((turn + 180) % 360) + 360) % 360) - 180) });
}

/** The haze, 0–1 (a slider drag is one step). */
export function setSetHaze(haze: number): void {
  change({ haze: Math.round(Math.min(1, Math.max(0, haze)) * 100) / 100 });
}

/** Another draw of the same set: new ridges, stones and scatter. */
export function varySet(random: () => number = Math.random): void {
  const set = current();
  if (!set) return;
  markHistoryBoundary();
  let seed = set.seed;
  while (seed === set.seed) seed = Math.floor(random() * 1_000_000);
  change({ seed });
}
