import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { ASSET_MAP } from '../../data/assets/catalogue';
import type { Attachment } from '../../types/figure';
import type { LinkGoal, LinkReach } from '../../types/link';
import type { Pose, Vec3 } from '../../types/pose';
import { anchorMatrix } from '../drape/drapeFrames';
import type { BodyProbe } from '../rigging/bodyProbe';
import { getJointFrame, hasJointFrame, type Axis } from '../rigging/jointFrames';
import { minimise } from './minimise';

/**
 * Contacts between figures (Phase 6.5, `types/link.ts`), measured on the real
 * skinned meshes.
 *
 * A goal is measured once on the reached figure and turned into world space;
 * then the reaching figure's limb is solved until its palm, sole or held
 * item's point touches it. Two figures need two probes in the app (each
 * figure has its own); in the lab one probe can measure both in turn.
 */

/** How close counts as touching (m). */
export const LINK_TOLERANCE = 0.015;

const DEG = Math.PI / 180;

/** A goal in world space: where to touch and, for surfaces, which way they face (out of the surface). */
export interface GoalPoint {
  point: Vector3;
  normal: Vector3 | null;
  /** Extra distance to keep (a gada's head touches with its surface, not its centre). */
  radius: number;
}

/** The figure-space matrix of an attached item, as the renderer places it (`figureParts.ts`). */
export function itemMatrix(probe: BodyProbe, item: Attachment): Matrix4 | null {
  if (item.target.limbId) return null;
  const rest = probe.binding.restInRoot.get(item.target.jointId);
  if (!rest || !probe.binding.bones.has(item.target.jointId)) return null;
  const anchor = anchorMatrix(probe.boneMatrix(item.target.jointId), rest);
  // The renderer divides the item's scale by the joint's size, so held items keep their real size.
  const size = new Vector3().setFromMatrixScale(anchor).x || 1;
  const { position, rotation, scale } = item.transform;
  const local = new Matrix4().compose(
    new Vector3(...position),
    new Quaternion().setFromEuler(new Euler(rotation[0] * DEG, rotation[1] * DEG, rotation[2] * DEG, 'XYZ')),
    new Vector3().setScalar(scale / size),
  );
  return anchor.multiply(local);
}

/** The item a base hand holds (the first item on that hand with the named point). */
export function heldItem(attachments: readonly Attachment[], side: 'L' | 'R', point: string): Attachment | null {
  return attachments.find((a) => a.target.jointId === `hand.${side}` && !a.target.limbId && ASSET_MAP.get(a.assetId)?.points?.[point]) ?? null;
}

/** A named point of an item held in a hand, in figure space (with its radius); null if the hand holds no such item. */
export function itemPoint(probe: BodyProbe, attachments: readonly Attachment[], side: 'L' | 'R', point: string): { at: Vector3; radius: number } | null {
  const item = heldItem(attachments, side, point);
  if (!item) return null;
  const def = ASSET_MAP.get(item.assetId)!.points![point]!;
  const m = itemMatrix(probe, item);
  return m ? { at: new Vector3(...def.at).applyMatrix4(m), radius: (def.radius ?? 0) * item.transform.scale } : null;
}

/** A direction in a joint's carried rest axes, in figure space now. */
function carriedDirection(probe: BodyProbe, joint: string, dir: Vec3): Vector3 {
  const rest = probe.binding.restInRoot.get(joint);
  const m = rest ? anchorMatrix(probe.boneMatrix(joint), rest) : probe.boneMatrix(joint);
  const q = new Quaternion();
  m.decompose(new Vector3(), q, new Vector3());
  return new Vector3(...dir).normalize().applyQuaternion(q);
}

/**
 * The skin over a joint in a direction: of the joint's skin, the point
 * furthest out along the ray from the joint, close to the ray itself.
 */
export function skinPoint(probe: BodyProbe, joint: string, dir: Vec3): { point: Vector3; normal: Vector3 } {
  const origin = probe.pos(joint);
  const d = carriedDirection(probe, joint, dir);
  const verts = probe.vertices(probe.vertexIndices(joint, 0.4));
  let best: Vector3 | null = null;
  let bestScore = -Infinity;
  const v = new Vector3();
  for (const p of verts) {
    v.copy(p).sub(origin);
    const along = v.dot(d);
    if (along <= 0) continue;
    const perp = v.sub(d.clone().multiplyScalar(along)).length();
    const score = along - 3 * perp;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return { point: (best ?? origin).clone(), normal: d };
}

/**
 * Measures a goal on the reached figure (posed with `joints`, `hips`) and
 * returns it in world space. Null when it cannot be measured (no such item).
 */
export function measureGoal(probe: BodyProbe, joints: Pose, hips: Vec3, attachments: readonly Attachment[], goal: LinkGoal): GoalPoint | null {
  probe.set(joints, hips);
  const toWorld = probe.figureToWorld();
  const normalToWorld = (n: Vector3) => n.clone().transformDirection(toWorld);
  switch (goal.kind) {
    case 'skin': {
      if (!probe.binding.bones.has(goal.joint)) return null;
      const { point, normal } = skinPoint(probe, goal.joint, goal.dir);
      return { point: point.applyMatrix4(toWorld), normal: normalToWorld(normal), radius: 0 };
    }
    case 'palm': {
      const p = probe.palm(goal.side);
      return { point: p.surface.clone().applyMatrix4(toWorld), normal: normalToWorld(p.normal), radius: 0 };
    }
    case 'item': {
      const p = itemPoint(probe, attachments, goal.side, goal.point);
      return p ? { point: p.at.applyMatrix4(toWorld), normal: null, radius: p.radius } : null;
    }
  }
}

/** Where the reaching part is now, in figure space (and which way a palm faces). */
function reachPoint(probe: BodyProbe, attachments: readonly Attachment[], reach: LinkReach): { at: Vector3; normal: Vector3 | null; radius: number } | null {
  switch (reach.kind) {
    case 'palm': {
      const p = probe.palm(reach.side);
      return { at: p.surface, normal: p.normal, radius: 0 };
    }
    case 'item': {
      const p = itemPoint(probe, attachments, reach.side, reach.point);
      return p ? { at: p.at, normal: null, radius: p.radius } : null;
    }
    case 'sole': {
      const sole = probe.vertices(probe.soleIndices(reach.side));
      const at = sole.reduce((s, p) => s.add(p), new Vector3()).multiplyScalar(1 / Math.max(1, sole.length));
      const n = probe.pos(`foot.${reach.side}`).sub(probe.pos(`shin.${reach.side}`)).normalize();
      return { at, normal: n, radius: 0 };
    }
  }
}

/** The joints (and axes) a reach may move. */
function reachJoints(reach: LinkReach): { id: string; axes: Axis[] }[] {
  const s = reach.side;
  if (reach.kind === 'sole')
    return [
      { id: `thigh.${s}`, axes: ['x', 'y', 'z'] },
      { id: `shin.${s}`, axes: ['x'] },
      { id: `foot.${s}`, axes: ['x', 'z'] },
    ];
  return [
    { id: `upperArm.${s}`, axes: ['x', 'y', 'z'] },
    { id: `forearm.${s}`, axes: ['x', 'y'] },
    { id: `hand.${s}`, axes: ['x', 'y', 'z'] },
  ];
}

/** How far the reaching part is from the goal (m; 0 = touching, with the link's gap). */
export function linkError(probe: BodyProbe, joints: Pose, hips: Vec3, attachments: readonly Attachment[], reach: LinkReach, goal: GoalPoint, gap = 0): number {
  probe.set(joints, hips);
  const r = reachPoint(probe, attachments, reach);
  if (!r) return Infinity;
  const g = goal.point.clone().applyMatrix4(probe.figureToWorld().invert());
  return Math.abs(r.at.distanceTo(g) - (gap + r.radius + goal.radius));
}

export interface LinkSolveOptions {
  limits: boolean;
  /** Largest change per axis from the starting pose, degrees. */
  maxDeviation?: number;
}

/**
 * Moves the reaching limb until it touches the goal (and a palm faces it).
 * Returns the new joints and the remaining distance. Deterministic. Leaves
 * the probe posed arbitrarily: callers restore what is on screen.
 */
export function solveLink(
  probe: BodyProbe,
  joints: Pose,
  hips: Vec3,
  attachments: readonly Attachment[],
  reach: LinkReach,
  goal: GoalPoint,
  options: LinkSolveOptions & { gap?: number },
): { joints: Pose; error: number; changed: boolean } {
  // A two-handed hold (post-roadmap review #11): where the other hand grips what this one holds, before the move.
  const grip = reach.kind === 'sole' ? null : secondGrip(probe, joints, hips, attachments, reach.side);
  const solved = solveReach(probe, joints, hips, attachments, reach, goal, options);
  if (!grip || !solved.changed) return solved;
  const joints2 = regrip(probe, solved.joints, hips, attachments, grip, options);
  probe.set(joints2, hips);
  const r = reachPoint(probe, attachments, reach);
  const error = r ? Math.abs(r.at.distanceTo(goal.point.clone().applyMatrix4(probe.figureToWorld().invert())) - ((options.gap ?? 0) + r.radius + goal.radius)) : solved.error;
  return { joints: joints2, error, changed: true };
}

/** The other hand's grip on an item a hand holds: the item, and the palm's place and facing in the item's own frame. */
interface SecondGrip {
  side: 'L' | 'R';
  item: Attachment;
  at: Vector3;
  normal: Vector3;
}

/** How near the item's long axis (its own Y) a palm must be to count as gripping it, in the item's units. */
const GRIP_RADIUS = 0.09;

/**
 * Whether the other hand grips the item this hand holds (a trishul, a mace or
 * a staff held in both hands): its palm on the item's shaft (within 9 cm of
 * its long axis, between its ends), and holding nothing of its own.
 */
function secondGrip(probe: BodyProbe, joints: Pose, hips: Vec3, attachments: readonly Attachment[], side: 'L' | 'R'): SecondGrip | null {
  const other = side === 'L' ? 'R' : 'L';
  const held = (s: 'L' | 'R') => attachments.filter((a) => a.visible && !a.target.limbId && a.target.jointId === `hand.${s}` && ASSET_MAP.get(a.assetId)?.mounts[0] === 'hand');
  const item = held(side).find((a) => (ASSET_MAP.get(a.assetId)?.hold ?? 'grip') === 'grip');
  if (!item || held(other).length) return null;
  probe.set(joints, hips);
  const m = itemMatrix(probe, item);
  if (!m) return null;
  const toItem = m.clone().invert();
  const palm = probe.palm(other);
  const at = palm.surface.clone().applyMatrix4(toItem);
  const points = Object.values(ASSET_MAP.get(item.assetId)?.points ?? {});
  const top = points.length ? Math.max(...points.map((p) => p.at[1])) : 1.5;
  if (Math.hypot(at.x, at.z) > GRIP_RADIUS || at.y < -0.6 || at.y > top + 0.05) return null;
  return { side: other, item, at, normal: palm.normal.clone().transformDirection(toItem) };
}

/** Where along the shaft the other hand may slide to, from where it gripped (item units), nearest first. */
const GRIP_SLIDES = [0, -0.08, 0.08, -0.16, 0.16, -0.24, 0.24];
/** Close enough to count as gripping again (m): the fingers close round the rest. */
const REGRIP_REACH = 0.03;

/**
 * Brings the other hand back onto the item, facing as it did: where it
 * gripped it, or, if the arm can't reach there now, a little along the shaft
 * (as a second hand slides). Left as it was if no place is in reach.
 */
function regrip(probe: BodyProbe, joints: Pose, hips: Vec3, attachments: readonly Attachment[], grip: SecondGrip, options: LinkSolveOptions): Pose {
  probe.set(joints, hips);
  const m = itemMatrix(probe, grip.item);
  if (!m) return joints;
  const toWorld = probe.figureToWorld();
  // The palm faces the way it did on the shaft: the solver turns a palm to face against the goal's normal.
  const normal = grip.normal.clone().transformDirection(m).transformDirection(toWorld).negate();
  const points = Object.values(ASSET_MAP.get(grip.item.assetId)?.points ?? {});
  const top = points.length ? Math.max(...points.map((p) => p.at[1])) : 1.5;
  let best: { joints: Pose; error: number } | null = null;
  for (const slide of GRIP_SLIDES) {
    const y = grip.at.y + slide;
    if (y < -0.6 || y > top) continue;
    const point = new Vector3(grip.at.x, y, grip.at.z).applyMatrix4(m).applyMatrix4(toWorld);
    const r = solveReach(probe, joints, hips, attachments, { kind: 'palm', side: grip.side }, { point, normal, radius: 0 }, { ...options, maxDeviation: Math.max(options.maxDeviation ?? 70, 90) });
    if (!best || r.error < best.error) best = r;
    if (r.error <= LINK_TOLERANCE) break;
  }
  return best && best.error <= REGRIP_REACH ? best.joints : joints;
}

function solveReach(
  probe: BodyProbe,
  joints: Pose,
  hips: Vec3,
  attachments: readonly Attachment[],
  reach: LinkReach,
  goal: GoalPoint,
  options: LinkSolveOptions & { gap?: number },
): { joints: Pose; error: number; changed: boolean } {
  const gap = options.gap ?? 0;
  probe.set(joints, hips);
  if (!reachPoint(probe, attachments, reach)) return { joints, error: Infinity, changed: false };
  const toFigure = probe.figureToWorld().invert();
  const target = goal.point.clone().applyMatrix4(toFigure);
  const facing = goal.normal ? goal.normal.clone().transformDirection(toFigure) : null;
  const want = gap + goal.radius;

  const maxDev = options.maxDeviation ?? 70;
  const vars = reachJoints(reach).flatMap((m) => (hasJointFrame(m.id) ? m.axes.map((axis) => ({ id: m.id, axis })) : []));
  const start = vars.map((v) => joints[v.id]?.[v.axis] ?? 0);
  const bounds = vars.map((v, i): [number, number] => {
    let lo = start[i]! - maxDev;
    let hi = start[i]! + maxDev;
    if (options.limits) {
      const f = getJointFrame(v.id)[v.axis];
      lo = Math.max(lo, Math.min(f.min, start[i]!));
      hi = Math.min(hi, Math.max(f.max, start[i]!));
    }
    return [lo, hi];
  });
  const trial: Pose = structuredClone(joints);
  const write = (x: number[], into: Pose) =>
    vars.forEach((v, i) => {
      into[v.id] = { ...(into[v.id] ?? { x: 0, y: 0, z: 0 }), [v.axis]: x[i]! };
    });
  const errorOf = () => {
    const r = reachPoint(probe, attachments, reach)!;
    const dist = Math.abs(r.at.distanceTo(target) - (want + r.radius));
    // A palm (or sole) presses flat against a surface: it faces into it.
    const turn = facing && r.normal && reach.kind !== 'item' ? 1 + r.normal.dot(facing) : 0;
    return { dist, turn };
  };
  const cost = (x: number[]) => {
    write(x, trial);
    probe.set(trial, hips);
    const { dist, turn } = errorOf();
    let e = (dist / LINK_TOLERANCE) ** 2 + 2 * turn * turn;
    x.forEach((v, i) => {
      const d = (v - start[i]!) / maxDev;
      e += 0.3 * d * d;
    });
    return e;
  };
  const startCost = cost(start);
  // Two rounds: the second restarts the simplex from the first's best (Nelder–Mead stalls otherwise).
  let best = minimise(cost, start, bounds, 700, 1e-5);
  best = minimise(cost, best, bounds, 500, 1e-6);
  const round1 = (n: number) => Math.round(n * 10) / 10 + 0;
  if (cost(best) >= startCost) {
    probe.set(joints, hips);
    return { joints, error: errorOf().dist, changed: false };
  }
  const out: Pose = structuredClone(joints);
  write(best.map(round1), out);
  probe.set(out, hips);
  return { joints: out, error: errorOf().dist, changed: true };
}
