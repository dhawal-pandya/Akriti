import { CROWD_MAX } from '../../engine/crowd/crowdSpots';
import { useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep } from '../../store/historyStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { CrowdGroup } from '../../types/crowd';
import { createId } from '../projects/projectDocument';

/**
 * Crowds (Roadmap 2, Phase 15.9), as the Crowd panel makes and changes them:
 * each one step of the scene's history (a slider's drag is one step).
 */

/** The most crowds a scene may have (as a file may hold). */
export const MAX_CROWDS = 8;

/** The limits of a crowd's area and turn, as the panel's sliders offer them. */
export const CROWD_LIMITS = {
  at: 60,
  width: [2, 60],
  depth: [1, 40],
  spread: [0, 90],
} as const;

const crowds = () => useCompositionStore.getState().crowd;
const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
const angle = (deg: number) => Math.round(((((deg + 180) % 360) + 360) % 360) - 180);
const tenth = (v: number) => Math.round(v * 10) / 10;

/** Where a figure of the composition stands, and which way it faces (degrees). */
function placeOf(id: string): { x: number; z: number; turn: number } | null {
  const c = useCompositionStore.getState();
  const t = id === c.activeId ? useFigureStore.getState().transform : c.parked[id]?.transform;
  if (!t) return null;
  return { x: t.position[0], z: t.position[2], turn: t.rotation[1] };
}

/**
 * Adds a crowd copying the figures chosen in the outline (several, or the one
 * in hand), set back behind the composition and facing as its first figure
 * does, so the copies look as it does. Returns its id, or null at the limit.
 */
export function addCrowd(of?: readonly string[], random: () => number = Math.random): string | null {
  const c = useCompositionStore.getState();
  if (c.crowd.length >= MAX_CROWDS) return null;
  const known = new Set(c.figures.map((f) => f.id));
  const group = useWorkspaceStore.getState().figureGroup.filter((id) => known.has(id));
  const chosen = (of ?? (group.length ? group : [c.activeId])).filter((id) => known.has(id));
  if (!chosen.length) return null;
  const places = c.figures.map((f) => placeOf(f.id)).filter((p) => p !== null);
  const first = placeOf(chosen[0]!)!;
  const middle = places.reduce((x, p) => x + p.x, 0) / places.length;
  const back = Math.min(...places.map((p) => p.z));
  const name = chosen.length === 1 ? `Crowd of ${c.figures.find((f) => f.id === chosen[0])?.name ?? 'a figure'}` : `Crowd ${c.crowd.length + 1}`;
  const crowd: CrowdGroup = {
    id: createId(),
    name,
    of: [...chosen],
    at: [tenth(middle), tenth(back - 6)],
    width: 12,
    depth: 6,
    facing: angle(first.turn),
    spread: 20,
    count: 24,
    seed: Math.floor(random() * 1_000_000),
    mirror: true,
  };
  asHistoryStep(() => useCompositionStore.setState({ crowd: [...c.crowd, crowd] }));
  return crowd.id;
}

/** Changes a crowd in place, its values kept to the panel's limits. */
export function updateCrowd(id: string, patch: Partial<Omit<CrowdGroup, 'id' | 'of' | 'seed'>>): void {
  const all = crowds();
  const g = all.find((x) => x.id === id);
  if (!g) return;
  const next: CrowdGroup = { ...g, ...patch };
  next.name = (next.name.trim() || g.name).slice(0, 60);
  next.at = [tenth(clamp(next.at[0], [-CROWD_LIMITS.at, CROWD_LIMITS.at])), tenth(clamp(next.at[1], [-CROWD_LIMITS.at, CROWD_LIMITS.at]))];
  next.width = tenth(clamp(next.width, CROWD_LIMITS.width));
  next.depth = tenth(clamp(next.depth, CROWD_LIMITS.depth));
  next.facing = angle(next.facing);
  next.spread = Math.round(clamp(next.spread, CROWD_LIMITS.spread));
  next.count = Math.round(clamp(next.count, [0, CROWD_MAX]));
  useCompositionStore.setState({ crowd: all.map((x) => (x.id === id ? next : x)) });
}

/** Copies a figure in the crowd too, or no longer (a crowd keeps at least one). */
export function toggleCrowdFigure(id: string, figureId: string): void {
  const all = crowds();
  const g = all.find((x) => x.id === id);
  if (!g || !useCompositionStore.getState().figures.some((f) => f.id === figureId)) return;
  const of = g.of.includes(figureId) ? g.of.filter((f) => f !== figureId) : [...g.of, figureId];
  if (!of.length) return;
  asHistoryStep(() => useCompositionStore.setState({ crowd: all.map((x) => (x.id === id ? { ...x, of } : x)) }));
}

/** Half the copies mirrored, or none. */
export function setCrowdMirror(id: string, mirror: boolean): void {
  asHistoryStep(() => updateCrowd(id, { mirror }));
}

/** The same crowd drawn again: other places, turns, sizes, shades and copies. */
export function varyCrowd(id: string, random: () => number = Math.random): void {
  const all = crowds();
  const g = all.find((x) => x.id === id);
  if (!g) return;
  let seed = g.seed;
  while (seed === g.seed) seed = Math.floor(random() * 1_000_000);
  asHistoryStep(() => useCompositionStore.setState({ crowd: all.map((x) => (x.id === id ? { ...x, seed } : x)) }));
}

export function removeCrowd(id: string): void {
  const all = crowds();
  if (!all.some((x) => x.id === id)) return;
  asHistoryStep(() => useCompositionStore.setState({ crowd: all.filter((x) => x.id !== id) }));
}
