import { Vector3 } from 'three';
import type { Contact } from '../../types/contact';
import type { Pose, Vec3 } from '../../types/pose';

export type { Contact } from '../../types/contact';
import { kneeHeight, soleHeights, type BodyProbe, type BodySide, type ProbeDigit } from '../rigging/bodyProbe';
import { jointAndDescendants } from '../rigging/canonicalRig';
import { getJointFrame, hasJointFrame, type Axis } from '../rigging/jointFrames';
import { minimise } from './minimise';

/**
 * Contacts: what must touch for a pose to read right (ROADMAP Phase 5.3).
 *
 * Presets and mudras declare them as data. Measured on the real skinned mesh
 * of whatever body the figure has, they are re-established by adjusting a few
 * joints near the contact (the arm for a palm, the fingers for a fingertip).
 * So a pose solved for one body keeps its meaning on another, or on a body
 * with different proportions, without per-body hand-tuning.
 *
 * Everything is deterministic: the same pose, contacts and body always give
 * the same result. The result is plain joint values, stored like any edit.
 */

/** How close counts as touching (metres of the contact's error measure). */
/** Lower-leg skin (every 3rd vertex: neighbours near the lowest point differ by millimetres): where a kneeling figure touches the floor. */
const LEG_SKIN = ['shin.L', 'shin.R', 'foot.L', 'foot.R', 'toes.L', 'toes.R'];
const legSkinCache = new WeakMap<BodyProbe, number[]>();
function legSkin(probe: BodyProbe): number[] {
  let list = legSkinCache.get(probe);
  if (!list) {
    list = [...new Set(LEG_SKIN.flatMap((j) => probe.vertexIndices(j, 0.3)))].filter((_, i) => i % 3 === 0);
    legSkinCache.set(probe, list);
  }
  return list;
}

export const CONTACT_TOLERANCE: Record<Contact['kind'], number> = {
  palms: 0.015,
  'palm-on': 0.02,
  'sole-on': 0.025,
  tips: 0.008,
  'foot-flat': 0.015,
  'knee-down': 0.015,
  'forearm-down': 0.015,
};

/** Joints (and axes) a contact may adjust to re-establish itself. */
function movable(c: Contact): { id: string; axes: Axis[] }[] {
  const arm = (s: BodySide) => [
    { id: `upperArm.${s}`, axes: ['x', 'y', 'z'] as Axis[] },
    { id: `forearm.${s}`, axes: ['x', 'y', 'z'] as Axis[] },
    { id: `hand.${s}`, axes: ['x', 'z'] as Axis[] },
  ];
  switch (c.kind) {
    case 'palms':
      return [...arm('L'), ...arm('R')];
    case 'palm-on':
      return arm(c.side);
    case 'sole-on':
      return ['thigh', 'shin', 'foot'].map((b) => ({ id: `${b}.${c.side}`, axes: ['x', 'y', 'z'] as Axis[] }));
    case 'tips':
      return [c.a, c.b].flatMap((d) =>
        [1, 2, 3].map((n) => ({ id: `${d}${n}.${c.side}`, axes: (d === 'thumb' && n === 1 ? ['x', 'y', 'z'] : ['z']) as Axis[] })),
      );
    case 'foot-flat':
      return [{ id: `foot.${c.side}`, axes: ['x', 'z'] }];
    case 'knee-down':
      return [
        { id: `thigh.${c.side}`, axes: ['x'] },
        { id: `shin.${c.side}`, axes: ['x'] },
        { id: `foot.${c.side}`, axes: ['x'] },
        { id: `toes.${c.side}`, axes: ['x'] },
      ];
    case 'forearm-down':
      // The arm swings and lowers at the shoulder and bends at the elbow; the hand keeps its angle.
      return [
        { id: `upperArm.${c.side}`, axes: ['y', 'z'] },
        { id: `forearm.${c.side}`, axes: ['y'] },
      ];
  }
}

/** Joints whose skin a contact touches (for caching skin that the solve does not move). */
function targets(c: Contact): string[] {
  return c.kind === 'palm-on' || c.kind === 'sole-on' ? c.on : [];
}

const nearest = (p: Vector3, pts: readonly Vector3[]) => pts.reduce((m, q) => Math.min(m, q.distanceTo(p)), Infinity);

/**
 * How far a contact is from holding, in metres (0 = touching exactly). Floor
 * contacts are measured relative to the lowest skin point, so they don't
 * depend on the hips height.
 */
export function contactError(probe: BodyProbe, c: Contact, cache?: Map<string, Vector3[]>): number {
  const skin = (joints: string[]) =>
    joints.flatMap((j) => {
      const hit = cache?.get(j);
      if (hit) return hit;
      const v = probe.vertsOf(j, 0.3);
      return v;
    });
  switch (c.kind) {
    case 'palms': {
      const L = probe.palm('L');
      const R = probe.palm('R');
      return L.surface.distanceTo(R.surface) + 0.03 * Math.max(0, 1 + L.normal.dot(R.normal));
    }
    case 'palm-on':
      return nearest(probe.palm(c.side).surface, skin(c.on));
    case 'sole-on': {
      const sole = probe.vertices(probe.soleIndices(c.side));
      const target = skin(c.on);
      return sole.reduce((m, p) => Math.min(m, nearest(p, target)), Infinity);
    }
    case 'tips':
      return probe.tip(c.a, c.side).distanceTo(probe.tip(c.b, c.side));
    case 'foot-flat': {
      // Heel, toes and both edges level (each edge's lowest skin point), as the preset tests define it.
      const h = Object.values(soleHeights(probe, c.side));
      return Math.max(...h) - Math.min(...h);
    }
    case 'knee-down':
      // Kneeling: the lowest skin is a knee, a shin or the toes; only the legs are scanned (fast).
      return Math.max(0, kneeHeight(probe, c.side) - probe.minY(legSkin(probe)));
    case 'forearm-down':
      // Lying on the arms: the forearm is as low as the lowest skin (a sampled scan of the whole body).
      return Math.max(0, probe.minY(probe.forearmIndices(c.side)) - probe.lowestApprox());
  }
}

export function contactHolds(probe: BodyProbe, c: Contact): boolean {
  return contactError(probe, c) <= CONTACT_TOLERANCE[c.kind];
}

export interface SolveOptions {
  /** Keep values within anatomical limits. */
  limits: boolean;
  /** Largest change per axis, degrees (contacts refine a pose; they don't invent one). */
  maxDeviation?: number;
}

export interface SolveResult {
  joints: Pose;
  /** True when any value changed. */
  changed: boolean;
  /** Each contact's error after solving, metres. */
  errors: number[];
}

/** Contacts that share joints are solved together; others independently. */
function groups(contacts: readonly Contact[]): Contact[][] {
  const out: { contacts: Contact[]; joints: Set<string> }[] = [];
  for (const c of contacts) {
    const ids = new Set(movable(c).map((m) => m.id));
    // Knees and elbows are measured against the body's lowest point, which another limb may set: solve them together.
    if (c.kind === 'knee-down' || c.kind === 'forearm-down') ids.add('(floor)');
    const hit = out.filter((g) => [...ids].some((id) => g.joints.has(id)));
    const merged = { contacts: [c], joints: ids };
    for (const g of hit) {
      merged.contacts.unshift(...g.contacts);
      for (const id of g.joints) merged.joints.add(id);
      out.splice(out.indexOf(g), 1);
    }
    out.push(merged);
  }
  return out.map((g) => g.contacts);
}

const round1 = (n: number) => Math.round(n * 10) / 10 + 0;

/**
 * Adjusts joints near each contact until it holds on this body. Groups that
 * already hold are left exactly as they are. Leaves the probe's skeleton in
 * an arbitrary pose: callers restore the displayed pose afterwards.
 */
export function solveContacts(probe: BodyProbe, joints: Pose, hips: Vec3, contacts: readonly Contact[], options: SolveOptions): SolveResult {
  const pose: Pose = structuredClone(joints);
  const maxDev = options.maxDeviation ?? 25;
  let changed = false;

  for (const group of groups(contacts)) {
    probe.set(pose, hips);
    const before = group.map((c) => contactError(probe, c));
    if (group.every((c, i) => before[i]! <= CONTACT_TOLERANCE[c.kind])) continue;

    // Variables: each movable axis, bounded near its current value. Palms move
    // both arms the same way when the pose is symmetric, halving the problem.
    const vars: { id: string; axis: Axis; mirror?: string }[] = [];
    const seen = new Set<string>();
    for (const c of group)
      for (const m of movable(c)) {
        if (!hasJointFrame(m.id)) continue;
        for (const axis of m.axes) {
          const key = `${m.id}:${axis}`;
          if (!seen.has(key)) {
            seen.add(key);
            vars.push({ id: m.id, axis });
          }
        }
      }
    const symmetric = group.some((c) => c.kind === 'palms') && vars.every((v) => !v.id.endsWith('.L') || JSON.stringify(pose[v.id] ?? null) === JSON.stringify(pose[v.id.replace(/\.L$/, '.R')] ?? null));
    const free = symmetric ? vars.filter((v) => !v.id.endsWith('.R')).map((v) => ({ ...v, mirror: v.id.endsWith('.L') ? v.id.replace(/\.L$/, '.R') : undefined })) : vars;
    const start = free.map((v) => pose[v.id]?.[v.axis] ?? 0);
    const bounds = free.map((v, i): [number, number] => {
      let lo = start[i]! - maxDev;
      let hi = start[i]! + maxDev;
      if (options.limits) {
        const f = getJointFrame(v.id)[v.axis];
        lo = Math.max(lo, Math.min(f.min, start[i]!));
        hi = Math.min(hi, Math.max(f.max, start[i]!));
      }
      return [lo, hi];
    });

    // Skin that this solve does not move (a thigh under a resting palm) is measured once.
    const moved = new Set(free.flatMap((v) => [v.id, ...(v.mirror ? [v.mirror] : [])]).flatMap((id) => jointAndDescendants(id)));
    const cache = new Map<string, Vector3[]>();
    for (const c of group) for (const t of targets(c)) if (!moved.has(t) && !cache.has(t)) cache.set(t, probe.vertsOf(t, 0.3));

    const write = (x: number[], into: Pose) => {
      free.forEach((v, i) => {
        for (const id of v.mirror ? [v.id, v.mirror] : [v.id]) into[id] = { ...(into[id] ?? { x: 0, y: 0, z: 0 }), [v.axis]: x[i]! };
      });
    };
    const trial: Pose = structuredClone(pose);
    const cost = (x: number[]) => {
      write(x, trial);
      probe.set(trial, hips);
      let e = 0;
      group.forEach((c) => {
        const err = contactError(probe, c, cache) / CONTACT_TOLERANCE[c.kind];
        e += err * err;
      });
      // Stay close to the authored pose: a small pull towards it.
      x.forEach((v, i) => {
        const d = (v - start[i]!) / maxDev;
        e += 0.05 * d * d;
      });
      return e;
    };
    // Converged when no simplex point is better by more than a hundredth of a tolerance², squared-normalised.
    const best = minimise(cost, start, bounds, Math.min(900, 80 * free.length), 1e-4);
    const bestCost = cost(best);
    const startCost = cost(start);
    if (bestCost < startCost) {
      write(best.map(round1), pose);
      changed = true;
    }
  }

  probe.set(pose, hips);
  return { joints: pose, changed, errors: contacts.map((c) => contactError(probe, c)) };
}

// ---- detection --------------------------------------------------------------

const other = (s: BodySide): BodySide => (s === 'L' ? 'R' : 'L');
const DIGITS_TO_THUMB: ProbeDigit[] = ['index', 'middle', 'ring', 'pinky'];

/** Every contact Akriti knows how to keep, for detecting which ones a pose makes. */
export function candidateContacts(): Contact[] {
  const out: Contact[] = [{ kind: 'palms' }];
  for (const s of ['L', 'R'] as const) {
    const o = other(s);
    for (const on of [[`thigh.${s}`], [`shin.${s}`], [`thigh.${o}`], [`shin.${o}`], ['pelvis', 'spine1'], ['spine2', 'spine3'], ['head', 'neck']]) out.push({ kind: 'palm-on', side: s, on });
    for (const d of DIGITS_TO_THUMB) out.push({ kind: 'tips', side: s, a: 'thumb', b: d });
    for (const on of [[`thigh.${o}`], [`shin.${o}`]]) out.push({ kind: 'sole-on', side: s, on });
    out.push({ kind: 'foot-flat', side: s }, { kind: 'knee-down', side: s }, { kind: 'forearm-down', side: s });
  }
  return out;
}

/**
 * The contacts the probe's current pose makes (measured on its body). A palm
 * on several parts counts once (the first that holds). A foot counts as flat
 * only when it is also on the floor.
 */
export function detectContacts(probe: BodyProbe): Contact[] {
  const found: Contact[] = [];
  const low = probe.lowest();
  const palmTaken = new Set<string>();
  for (const c of candidateContacts()) {
    if (c.kind === 'palm-on') {
      if (palmTaken.has(c.side)) continue;
      // Pressed palms are one contact, not a palm on the other hand's skin.
      if (found.some((f) => f.kind === 'palms')) continue;
    }
    if (c.kind === 'foot-flat' && Math.min(...Object.values(soleHeights(probe, c.side))) - low > 0.015) continue;
    if (c.kind === 'knee-down' && kneeHeight(probe, c.side) - low > CONTACT_TOLERANCE['knee-down']) continue;
    if (!contactHolds(probe, c)) continue;
    found.push(c);
    if (c.kind === 'palm-on') palmTaken.add(c.side);
  }
  return found;
}
