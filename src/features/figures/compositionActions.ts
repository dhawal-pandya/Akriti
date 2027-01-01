import { DEFAULT_SKIN } from '../../data/defaults/skinTones';
import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { DEFAULT_BODY_MODEL_ID } from '../../data/models/bodyModels';
import { getCreatureBody } from '../../engine/creatures/creatureJoints';
import { CREATURE_COATS } from '../../engine/creatures/creatureModel';
import { startingPose } from '../../data/presets/startingPose';
import { creatureStartPose } from '../../data/presets/creaturePoses';
import { figureLimit, figureSwap, pickFigureData, useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep, withoutHistory } from '../../store/historyStore';
import { showNotice } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { FIGURE_SCALE_RANGE, IDENTITY_TRANSFORM, type FigureData, type FigureEntry, type FigureTransform } from '../../types/figure';
import type { CrowdGroup } from '../../types/crowd';
import { createId, defaultHair } from '../projects/projectDocument';
import { cancelPendingContacts } from '../posing/contactActions';

/**
 * Figures of a composition (Phase 6, ADR 0014): add, duplicate, remove, rename,
 * select and arrange. Each change of the composition is one undo step;
 * choosing which figure to edit is not a step (it changes nothing in the work).
 */

/** The data of any figure, the active one read live from the figure store. */
export function figureData(id: string): FigureData | null {
  const c = useCompositionStore.getState();
  if (id === c.activeId) return pickFigureData(useFigureStore.getState());
  return c.parked[id] ?? null;
}

/** Every figure with its data, in display order. */
export function allFigures(): (FigureEntry & { data: FigureData })[] {
  return useCompositionStore
    .getState()
    .figures.map((f) => ({ ...f, data: figureData(f.id) }))
    .filter((f): f is FigureEntry & { data: FigureData } => f.data !== null);
}

function writeLive(d: FigureData): void {
  const f = useFigureStore.getState();
  if (f.bodyModelId !== d.bodyModelId) f.setBodyModel(d.bodyModelId);
  useFigureStore.setState({ pose: d.pose, hips: d.hips, transform: d.transform, limbs: d.limbs, attachments: d.attachments, skin: d.skin, shape: d.shape, face: d.face ?? null, colours: d.colours ?? null, garments: d.garments ?? [] });
}

/**
 * Makes `id` the figure being edited. Its data moves into the figure store and the
 * previous one is parked. Nothing is re-created: every figure stays on screen.
 */
export function activateFigure(id: string): boolean {
  const c = useCompositionStore.getState();
  if (id === c.activeId) return true;
  const target = c.parked[id];
  if (!target) return false;
  cancelPendingContacts();
  const live = pickFigureData(useFigureStore.getState());
  figureSwap.active = true;
  try {
    withoutHistory(() => {
      const parked = { ...c.parked, [c.activeId]: live };
      delete parked[id];
      useCompositionStore.setState({ activeId: id, parked });
      writeLive(target);
    });
  } finally {
    figureSwap.active = false;
  }
  const w = useWorkspaceStore.getState();
  if (w.selection) w.select(null);
  w.setFigureGroup([]);
  return true;
}

/** Plain-data copy of a figure with fresh ids for its arms and items (references remapped). */
export function cloneFigureData(d: FigureData): FigureData {
  const copy = structuredClone(d);
  const limbIds = new Map<string, string>();
  for (const l of copy.limbs) {
    const next = createId();
    limbIds.set(l.id, next);
    l.id = next;
  }
  for (const a of copy.attachments) {
    a.id = createId();
    if (a.target.limbId) a.target.limbId = limbIds.get(a.target.limbId) ?? a.target.limbId;
  }
  return copy;
}

/** A place on the floor beside the other figures, not overlapping any. */
export function freeSpot(figures: readonly FigureData[], near: readonly [number, number, number] = [0, 0, 0], bodyModelId = DEFAULT_BODY_MODEL_ID): [number, number, number] {
  // Riders sit on their creatures: they take no room on the floor of their own.
  const taken = figures.filter((f) => !f.transform.rides).map((f) => ({ at: f.transform.position, w: halfWidth(f.bodyModelId) }));
  const w = halfWidth(bodyModelId);
  for (let k = 2; k < 40; k++) {
    for (const dir of [1, -1]) {
      const x = near[0] + dir * 0.55 * k;
      const clear = taken.every((t) => Math.hypot(t.at[0] - x, t.at[2] - near[2]) > w + t.w);
      if (clear) return [Math.round(x * 1000) / 1000, 0, near[2]];
    }
  }
  return [near[0], 0, near[2] + 1.1];
}

/** Half a body's width across (m): a person's shoulders, or an animal's ears and tusks. */
function halfWidth(bodyModelId: string): number {
  return getCreatureBody(bodyModelId)?.halfWidthM ?? 0.45;
}

function nextName(entries: readonly FigureEntry[], word = 'Figure'): string {
  const used = new Set(entries.map((e) => e.name));
  for (let n = entries.length + 1; ; n++) if (!used.has(`${word} ${n}`)) return `${word} ${n}`;
}

function canAdd(): boolean {
  const limit = figureLimit();
  if (useCompositionStore.getState().figures.length < limit) return true;
  showNotice('info', limit === 1 ? 'Phones edit one figure at a time. Open this project on a laptop to add figures.' : `A composition holds up to ${limit} figures.`);
  return false;
}

/** Adds a figure beside the others and makes it the one being edited. */
function insert(data: FigureData, name: string): string {
  const id = createId();
  const c = useCompositionStore.getState();
  const live = pickFigureData(useFigureStore.getState());
  cancelPendingContacts();
  asHistoryStep(() => {
    useCompositionStore.setState({
      figures: [...c.figures, { id, name }],
      activeId: id,
      parked: { ...c.parked, [c.activeId]: live },
    });
    writeLive(data);
  });
  const w = useWorkspaceStore.getState();
  w.setFigureGroup([]);
  // Adding never changes the mode (Edit shows the figure's controls).
  w.pick({ kind: 'figure' });
  return id;
}

/** A new figure: the default body (with its default hair) standing relaxed, beside the others. */
export function addFigure(bodyModelId = DEFAULT_BODY_MODEL_ID): string | null {
  if (!canAdd()) return null;
  const all = allFigures();
  const active = figureData(useCompositionStore.getState().activeId);
  const place = { ...structuredClone(IDENTITY_TRANSFORM), position: freeSpot(all.map((f) => f.data), active?.transform.position, bodyModelId) } as FigureTransform;
  // A creature (Phase 14) stands at rest (or in its species' starting pose) in its default coat, with nothing on it.
  const creature = getCreatureBody(bodyModelId);
  if (creature) {
    const start = creatureStartPose(bodyModelId);
    const animal: FigureData = { bodyModelId, pose: start.joints, hips: start.hips, transform: place, limbs: [], attachments: [], skin: { mode: 'coat', coat: CREATURE_COATS[bodyModelId]?.default ?? 'bay' }, shape: null, face: null, colours: null, garments: [] };
    return insert(animal, nextName(useCompositionStore.getState().figures, creature.name));
  }
  const start = startingPose(bodyModelId);
  const data: FigureData = {
    bodyModelId,
    pose: start.joints,
    hips: start.hips,
    transform: place,
    limbs: [],
    attachments: [defaultHair(bodyModelId)],
    skin: { ...DEFAULT_SKIN },
    shape: null,
    face: null,
    colours: null,
    garments: [],
  };
  return insert(data, nextName(useCompositionStore.getState().figures));
}

/** A copy of a figure (pose, body, arms, items) placed beside it. */
export function duplicateFigure(id: string): string | null {
  const source = figureData(id);
  const entry = useCompositionStore.getState().figures.find((f) => f.id === id);
  if (!source || !entry || !canAdd()) return null;
  const copy = cloneFigureData(source);
  // A rider's copy stands beside the creature its original rides.
  const near = source.transform.rides ? (figureData(source.transform.rides)?.transform.position ?? [0, 0, 0]) : source.transform.position;
  const { rides: _rides, ...placement } = copy.transform;
  copy.transform = { ...placement, position: freeSpot(allFigures().map((f) => f.data), near, source.bodyModelId) };
  return insert(copy, `${entry.name} copy`.slice(0, 60));
}

/** Removes a figure (never the last one). Its items go with it. */
/** The crowds without a removed figure: it is no longer copied, and a crowd left copying no one goes (Phase 15.9). */
export function crowdWithout(crowd: readonly CrowdGroup[], id: string): CrowdGroup[] {
  return crowd.flatMap((g) => {
    if (!g.of.includes(id)) return [g];
    const of = g.of.filter((f) => f !== id);
    return of.length ? [{ ...g, of }] : [];
  });
}

export function removeFigure(id: string): boolean {
  const c = useCompositionStore.getState();
  if (c.figures.length <= 1 || !c.figures.some((f) => f.id === id)) return false;
  cancelPendingContacts();
  asHistoryStep(() => {
    // Its riders get down first and stand beside where it stood.
    dismountRidersOf(id);
    const figures = c.figures.filter((f) => f.id !== id);
    if (id === c.activeId) {
      const index = c.figures.findIndex((f) => f.id === id);
      const next = figures[Math.min(index, figures.length - 1)]!;
      const parked = { ...c.parked };
      const data = parked[next.id]!;
      delete parked[next.id];
      useCompositionStore.setState({ figures, activeId: next.id, parked, links: c.links.filter((l) => l.from !== id && l.to !== id), crowd: crowdWithout(c.crowd, id) });
      writeLive(data);
    } else {
      const parked = { ...c.parked };
      delete parked[id];
      // Its contacts with other figures go with it.
      useCompositionStore.setState({ figures, parked, links: c.links.filter((l) => l.from !== id && l.to !== id), crowd: crowdWithout(c.crowd, id) });
    }
  });
  const w = useWorkspaceStore.getState();
  w.setFigureGroup(w.figureGroup.filter((g) => g !== id));
  if (id === c.activeId) w.select(null);
  return true;
}

export function renameFigure(id: string, name: string): void {
  const clean = name.trim().slice(0, 60);
  if (!clean) return;
  const c = useCompositionStore.getState();
  if (c.figures.find((f) => f.id === id)?.name === clean) return;
  asHistoryStep(() => useCompositionStore.setState({ figures: c.figures.map((f) => (f.id === id ? { ...f, name: clean } : f)) }));
}

/**
 * Every rider of a creature gets down: it stands on the floor beside the creature, a pace to its
 * left, facing the way it faces (its pose is kept). Part of the caller's undo step.
 */
export function dismountRidersOf(creatureId: string): void {
  const creature = figureData(creatureId);
  if (!creature) return;
  allFigures()
    .filter((f) => f.data.transform.rides === creatureId)
    .forEach((f, k) => {
      const t = creature.transform;
      const yaw = MathUtils.degToRad(t.rotation[1]);
      const out = 0.9 * (t.scale ?? 1) + 0.5 * k;
      const transform: FigureTransform = {
        position: [r3(t.position[0] + Math.cos(yaw) * out), r3(t.position[1]), r3(t.position[2] - Math.sin(yaw) * out)],
        rotation: [0, t.rotation[1], 0],
        ...(f.data.transform.scale !== undefined ? { scale: f.data.transform.scale } : {}),
      };
      if (f.id === useCompositionStore.getState().activeId) useFigureStore.setState({ transform });
      else updateParked(f.id, (d) => ({ ...d, transform }));
    });
}

/** Places any figure of the composition, the one in hand or a parked one. */
export function placeFigure(id: string, transform: FigureTransform): void {
  if (id === useCompositionStore.getState().activeId) useFigureStore.setState({ transform });
  else updateParked(id, (d) => ({ ...d, transform }));
}

/** Changes a parked figure's data (whole-figure placement of a group, mainly). */
function updateParked(id: string, fn: (d: FigureData) => FigureData): void {
  const c = useCompositionStore.getState();
  const d = c.parked[id];
  if (!d) return;
  useCompositionStore.setState({ parked: { ...c.parked, [id]: fn(d) } });
}

const _q = new Quaternion();
const _e = new Euler();
const _v = new Vector3();
const _s = new Vector3();

export function transformMatrix(t: FigureTransform): Matrix4 {
  _e.set(MathUtils.degToRad(t.rotation[0]), MathUtils.degToRad(t.rotation[1]), MathUtils.degToRad(t.rotation[2]), 'XYZ');
  const s = t.scale ?? 1;
  return new Matrix4().compose(new Vector3(...t.position), _q.setFromEuler(_e), _s.set(s, s, s));
}

const r3 = (n: number) => Math.round(n * 1000) / 1000 + 0;
const r1 = (n: number) => Math.round(n * 10) / 10 + 0;

export function matrixTransform(m: Matrix4): FigureTransform {
  m.decompose(_v, _q, _s);
  _e.setFromQuaternion(_q, 'XYZ');
  let [x, y, z] = [MathUtils.radToDeg(_e.x), MathUtils.radToDeg(_e.y), MathUtils.radToDeg(_e.z)];
  // The same orientation reads (x ± 180, 180 − y, z ± 180): prefer small tilts, so a half turn
  // about the vertical reads as Y = 180 rather than X = 180, Z = 180.
  if (Math.abs(x) > 90) {
    x -= Math.sign(x) * 180;
    y = Math.sign(y || 1) * 180 - y;
    z -= Math.sign(z || 1) * 180;
  }
  const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
  const s = r3(_s.x);
  return {
    position: [r3(_v.x), r3(_v.y), r3(_v.z)],
    rotation: [r1(wrap(x)), r1(wrap(y)), r1(wrap(z))],
    ...(Math.abs(s - 1) > 1e-6 ? { scale: s } : {}),
  };
}

export function clampScale(s: number): number {
  return Math.min(FIGURE_SCALE_RANGE[1], Math.max(FIGURE_SCALE_RANGE[0], Math.round(s * 1000) / 1000));
}

/**
 * Whole-figure placement of the active figure. Figures selected together with it
 * move with it: they get the same change (a rigid move about the active figure).
 */
export function setFigureTransform(patch: Partial<FigureTransform>): void {
  const before = useFigureStore.getState().transform;
  const next: FigureTransform = { ...before, ...patch };
  if (next.scale !== undefined) {
    next.scale = clampScale(next.scale);
    if (next.scale === 1) delete next.scale;
  }
  const group = useWorkspaceStore.getState().figureGroup;
  if (group.length) {
    // Moves and turns carry the group; a size change applies to each figure in place.
    const placement = (t: FigureTransform) => ({ position: t.position, rotation: t.rotation });
    const delta = transformMatrix(placement(next)).multiply(transformMatrix(placement(before)).invert());
    for (const id of group) {
      // A rider follows its creature's seat, wherever it is moved.
      if (figureData(id)?.transform.rides) continue;
      updateParked(id, (d) => {
        const moved = matrixTransform(delta.clone().multiply(transformMatrix(placement(d.transform))));
        const scale = patch.scale !== undefined ? next.scale : d.transform.scale;
        return { ...d, transform: { ...moved, ...(scale !== undefined ? { scale } : {}) } };
      });
    }
  }
  useFigureStore.setState({ transform: next });
}

/** Adds or removes a figure from the set moved together with the active one. */
export function toggleInGroup(id: string): void {
  const c = useCompositionStore.getState();
  if (id === c.activeId || !c.parked[id]) return;
  const w = useWorkspaceStore.getState();
  const group = w.figureGroup.includes(id) ? w.figureGroup.filter((g) => g !== id) : [...w.figureGroup, id];
  w.setFigureGroup(group);
  if (w.selection?.kind !== 'figure') w.select({ kind: 'figure' });
}

/** Selects every figure (the active one plus all others) for moving together. */
export function selectAllFigures(): void {
  const c = useCompositionStore.getState();
  const w = useWorkspaceStore.getState();
  w.setFigureGroup(c.figures.map((f) => f.id).filter((id) => id !== c.activeId));
  w.select({ kind: 'figure' });
}
