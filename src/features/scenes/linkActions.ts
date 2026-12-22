import { bodyKeyOf } from '../../data/bodies/shapeParams';
import { LINK_TOLERANCE, linkError, measureGoal, solveLink } from '../../engine/posing/figureLinks';
import { getFigureProbe, onFigureProbe } from '../../engine/scene/figureProbes';
import { pickFigureData, useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import { amendLastStep, asHistoryStep, historyApplying, withoutHistory } from '../../store/historyStore';
import { useProjectStore } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { FigureData } from '../../types/figure';
import type { FigureLink } from '../../types/link';
import type { Pose } from '../../types/pose';

/**
 * Contacts between figures in the app (Phase 6.5). They are kept, not
 * enforced on every edit: a contact is re-made when something it depends on
 * changes deliberately (either figure's body or shape, a figure moved or
 * turned, an item taken into or out of a linked hand), or on request. Posing
 * by hand never fights a contact. A contact that already holds is left
 * exactly as it is.
 */

const DEBOUNCE_MS = 150;

function figureData(id: string): FigureData | null {
  const c = useCompositionStore.getState();
  if (id === c.activeId) return pickFigureData(useFigureStore.getState());
  return c.parked[id] ?? null;
}

/** The figure's probe, if it measures the body the figure has now. */
function readyProbe(id: string) {
  const d = figureData(id);
  const h = getFigureProbe(id);
  return d && h && h.bodyKey === bodyKeyOf(d.bodyModelId, d.shape) ? h : null;
}

function writePose(id: string, joints: Pose): void {
  const c = useCompositionStore.getState();
  if (id === c.activeId) {
    const s = useFigureStore.getState();
    s.setPoseData({ joints, hips: s.hips });
    return;
  }
  const d = c.parked[id];
  if (d) useCompositionStore.setState({ parked: { ...c.parked, [id]: { ...d, pose: joints } } });
}

export type LinkState = { kind: 'holds' } | { kind: 'apart'; distance: number } | { kind: 'missing' } | { kind: 'waiting' };

/** Whether a contact holds now (measured on the figures on screen). */
export function linkState(link: FigureLink): LinkState {
  const a = readyProbe(link.from);
  const b = readyProbe(link.to);
  const A = figureData(link.from);
  const B = figureData(link.to);
  if (!a || !b || !A || !B) return { kind: 'waiting' };
  const goal = b.withProbe((p) => measureGoal(p, B.pose, B.hips, B.attachments, link.goal));
  if (!goal) return { kind: 'missing' };
  const d = a.withProbe((p) => linkError(p, A.pose, A.hips, A.attachments, link.reach, goal, link.gap));
  if (!Number.isFinite(d)) return { kind: 'missing' };
  return d <= LINK_TOLERANCE ? { kind: 'holds' } : { kind: 'apart', distance: d };
}

/**
 * Re-makes contacts that do not hold. Returns false when a figure is still
 * loading (nothing changed). `force`: solve even contacts that hold (Re-make).
 */
function solveNow(links: readonly FigureLink[], force = false): boolean {
  const limits = useWorkspaceStore.getState().limitsEnabled;
  if (links.some((l) => !readyProbe(l.from) || !readyProbe(l.to))) return false;
  for (const link of links) {
    const a = readyProbe(link.from)!;
    const b = readyProbe(link.to)!;
    const A = figureData(link.from);
    const B = figureData(link.to);
    if (!A || !B) continue;
    const goal = b.withProbe((p) => measureGoal(p, B.pose, B.hips, B.attachments, link.goal));
    if (!goal) continue;
    const result = a.withProbe((p) => {
      if (!force && linkError(p, A.pose, A.hips, A.attachments, link.reach, goal, link.gap) <= LINK_TOLERANCE) return null;
      return solveLink(p, A.pose, A.hips, A.attachments, link.reach, goal, { limits, gap: link.gap });
    });
    if (result?.changed) writePose(link.from, result.joints);
  }
  return true;
}

/** Re-makes every contact now, as one undo step (the Re-make button). */
export function remakeLinks(): boolean {
  const links = useCompositionStore.getState().links;
  if (!links.length) return true;
  let ok = true;
  asHistoryStep(() => {
    ok = solveNow(links, true);
  });
  return ok;
}

/** Forgets a contact (the figures stay as they are). */
export function removeLink(id: string): void {
  const c = useCompositionStore.getState();
  if (!c.links.some((l) => l.id === id)) return;
  asHistoryStep(() => useCompositionStore.setState({ links: c.links.filter((l) => l.id !== id) }));
}

// ---- keeping contacts --------------------------------------------------------

/** What a contact depends on, per figure: body, shape, placement, and what the hands hold. */
function signature(): string {
  const links = useCompositionStore.getState().links;
  if (!links.length) return '';
  const ids = [...new Set(links.flatMap((l) => [l.from, l.to]))];
  return JSON.stringify([
    links,
    ids.map((id) => {
      const d = figureData(id);
      if (!d) return null;
      const held = d.attachments.filter((a) => a.target.jointId.startsWith('hand.') && !a.target.limbId).map((a) => [a.target.jointId, a.assetId, a.transform]);
      return [id, d.bodyModelId, d.shape, d.transform, held];
    }),
  ]);
}

let installed = false;
let last = '';
let timer: ReturnType<typeof setTimeout> | undefined;
/** Whether the next solve belongs to the user's last change (else: a project was opened). */
let fromEdit = false;
let waiting = false;

function run(): void {
  timer = undefined;
  const links = useCompositionStore.getState().links;
  if (!links.length) return;
  const write = (fn: () => void) => (fromEdit ? amendLastStep(fn) : withoutHistory(fn));
  let done = true;
  write(() => {
    done = solveNow(links);
  });
  // A figure is still loading: try again once its probe appears.
  waiting = !done;
  if (done) {
    fromEdit = false;
    last = signature();
  }
}

function schedule(edit: boolean): void {
  fromEdit = fromEdit || edit;
  clearTimeout(timer);
  timer = setTimeout(run, DEBOUNCE_MS);
}

function onChange(): void {
  if (historyApplying()) {
    // Undo / redo restores poses together with what they depended on.
    last = signature();
    return;
  }
  const sig = signature();
  if (sig === last) return;
  last = sig;
  if (!sig) return;
  schedule(true);
}

/**
 * A project was opened (or a scene started): its contacts are made once its
 * figures load, outside the undo history. Opening loads the stores without
 * history, so the change listener above never sees it.
 */
function onProjectOpened(): void {
  clearTimeout(timer);
  fromEdit = false;
  last = signature();
  if (!last) return;
  timer = setTimeout(run, DEBOUNCE_MS);
}

/** Starts keeping contacts between figures (once, at start-up). */
export function installLinkKeeper(): void {
  if (installed) return;
  installed = true;
  useProjectStore.subscribe((s, prev) => {
    if (s.id !== prev.id) onProjectOpened();
  });
  useFigureStore.subscribe(onChange);
  useCompositionStore.subscribe(onChange);
  onFigureProbe(() => {
    if (waiting) schedule(false);
  });
}

/** Test seam: forget module state. */
export function __resetLinkKeeperForTests(): void {
  clearTimeout(timer);
  last = '';
  fromEdit = false;
  waiting = false;
}
