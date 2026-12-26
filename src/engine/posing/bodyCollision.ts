import { Matrix4, Vector3 } from 'three';
import type { JointRotation } from '../../types/pose';
import type { BodyProbe } from '../rigging/bodyProbe';
import { CANONICAL_JOINT_MAP } from '../rigging/canonicalRig';

/**
 * Body parts stay out of the body (ROADMAP Phase 5.3).
 *
 * Each body part is approximated by capsules fitted to the real mesh at rest:
 * arm and leg segments run joint to joint; the torso has two side-by-side
 * capsules per spine bone (a chest is wider than it is deep); the head is a
 * sphere. Capsules are cheap to test, so every slider tick and gizmo move
 * can be checked.
 *
 * An edit may not push one part further into another than it already is
 * (beyond a small tolerance): touching is allowed (hand on chest, palms
 * together), and a pose that already overlaps can still be edited out of it.
 * Capsules are in figure space, so the figure's placement and scale don't
 * matter.
 */

export interface CapsuleDef {
  /** Joint the capsule belongs to (its bone carries it). */
  part: string;
  /** A segment from this joint towards `to`, between fractions t0 and t1; or fixed points in the bone's frame. */
  to?: string;
  t0?: number;
  t1?: number;
  a?: Vector3;
  b?: Vector3;
  /** Radius at the start (a), and at the end (b) when it tapers. */
  r: number;
  rb?: number;
}

export interface CollisionModel {
  /** Capsules of the base body. */
  body: CapsuleDef[];
  /** Arm capsules (segments) by side-less part ('upperArm', 'forearm', 'hand'): reused for extra arms. */
  arm: Record<'L' | 'R', CapsuleDef[]>;
  /** The neck and head: reused for extra heads. */
  head: CapsuleDef[];
}

/** A capsule placed in figure space. */
export interface Capsule {
  /** 'body' or an extra limb's id. */
  group: string;
  part: string;
  a: Vector3;
  b: Vector3;
  /** Radius at a and at b (tapered capsule). */
  r: number;
  rb: number;
}

/**
 * Overlap of the cores allowed beyond touching. Resting contact compresses
 * flesh (forearms on the knees, hands on the thighs: 2–4 cm of core overlap);
 * a part passing through another overlaps by the sum of their cores (an arm
 * through the chest: 12–15 cm).
 */
export const COLLISION_TOLERANCE = 0.03;

const TORSO = new Set(['pelvis', 'spine1', 'spine2', 'spine3', 'neck']);
const pct = (values: number[], f: number) => {
  const s = [...values].sort((x, y) => x - y);
  return s.length ? s[Math.min(s.length - 1, Math.floor(f * s.length))]! : 0;
};

/**
 * Capsules stand for the *firm core* of each part, a little inside the skin:
 * resting contact (an arm against the side, forearms on the thighs) compresses
 * flesh and must not count, while an arm passing through the chest must.
 */
const CORE = 0.85;

function segmentRadii(probe: BodyProbe, part: string, a: Vector3, b: Vector3, quantile = 0.4): [number, number] {
  const ab = b.clone().sub(a);
  const len2 = Math.max(1e-9, ab.lengthSq());
  const near: number[] = [];
  const far: number[] = [];
  for (const p of probe.vertsOf(part, 0.5)) {
    const t = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / len2));
    const d = p.distanceTo(a.clone().addScaledVector(ab, t));
    if (t < 0.4) near.push(d);
    if (t > 0.6) far.push(d);
  }
  const ra = pct(near.length ? near : far, quantile);
  const rb = pct(far.length ? far : near, quantile);
  return [CORE * ra, CORE * rb];
}

/**
 * Fits the capsules to the probe's body. The probe must be in the rest pose
 * (`probe.set({}, [0, 0, 0])`), where the mesh is undeformed.
 */
export function fitCollisionModel(probe: BodyProbe): CollisionModel {
  const body: CapsuleDef[] = [];
  const arm: CollisionModel['arm'] = { L: [], R: [] };
  const seg = (part: string, to: string, t0 = 0, t1 = 1, quantile = 0.4): CapsuleDef => {
    const a = probe.pos(part);
    const b = probe.pos(to);
    const [ra, rb] = segmentRadii(probe, part, a, b, quantile);
    // Radii at the capsule's own ends (it may start part-way along the bone).
    const at = (t: number) => ra + (rb - ra) * Math.min(1, Math.max(0, t));
    return { part, to, t0, t1, r: at(t0), rb: at(t1) };
  };
  const toBoneLocal = (part: string, p: Vector3) => p.clone().applyMatrix4(probe.boneMatrix(part).invert());

  // Torso: two lobes per spine bone where it is wider than deep.
  for (const [part, next] of [
    ['pelvis', 'spine1'],
    ['spine1', 'spine2'],
    ['spine2', 'spine3'],
    ['spine3', 'neck'],
  ] as const) {
    // Inside the shoulder joints only: the deltoids belong to the arms.
    const shoulder = Math.abs(probe.pos('upperArm.L').x - probe.pos('upperArm.R').x) / 2;
    const all = probe.vertsOf(part, 0.5);
    const mid = (probe.pos('upperArm.L').x + probe.pos('upperArm.R').x) / 2;
    const ps = all.filter((p) => Math.abs(p.x - mid) < 0.8 * shoulder);
    if (!ps.length) continue;
    const xs = ps.map((p) => p.x);
    const zs = ps.map((p) => p.z);
    const ys = ps.map((p) => p.y);
    const xc = (pct(xs, 0.05) + pct(xs, 0.95)) / 2;
    const zc = (pct(zs, 0.2) + pct(zs, 0.8)) / 2;
    const w = (pct(xs, 0.9) - pct(xs, 0.1)) / 2;
    const r = CORE * Math.min(w, (pct(zs, 0.8) - pct(zs, 0.2)) / 2);
    const y0 = Math.max(pct(ys, 0.1), Math.min(probe.pos(part).y, probe.pos(next).y));
    const y1 = Math.min(pct(ys, 0.9), Math.max(probe.pos(part).y, probe.pos(next).y));
    const lobes = w - r > 0.01 ? [xc - (w - r), xc + (w - r)] : [xc];
    for (const x of lobes) {
      body.push({ part, a: toBoneLocal(part, new Vector3(x, Math.min(y0, y1), zc)), b: toBoneLocal(part, new Vector3(x, Math.max(y0, y1), zc)), r });
    }
  }
  // Neck and head.
  const head: CapsuleDef[] = [seg('neck', 'head', 0, 1, 0.4)];
  {
    const ps = probe.vertsOf('head', 0.5);
    const c = ps.reduce((s, p) => s.add(p), new Vector3()).divideScalar(Math.max(1, ps.length));
    const r = CORE * pct(ps.map((p) => p.distanceTo(c)), 0.5);
    const local = toBoneLocal('head', c);
    head.push({ part: 'head', a: local, b: local.clone(), r });
  }
  body.push(...head);
  for (const s of ['L', 'R'] as const) {
    // Arms: the upper arm's first third sits in the shoulder and is left out.
    arm[s] = [seg(`upperArm.${s}`, `forearm.${s}`, 0.35, 1), seg(`forearm.${s}`, `hand.${s}`), seg(`hand.${s}`, `middle3.${s}`, 0, 1.1, 0.5)];
    body.push(...arm[s]);
    // Legs: the thigh's top sits in the pelvis.
    body.push(seg(`thigh.${s}`, `shin.${s}`, 0.3, 1), seg(`shin.${s}`, `foot.${s}`), seg(`foot.${s}`, `toes.${s}`, 0, 1.2, 0.4));
  }
  return { body, arm, head };
}

/** Figure-space matrix of a bone of a group ('body' or an extra arm), or null. */
export type BoneLookup = (group: string, jointId: string) => Matrix4 | null;

const _p = new Vector3();

/** Places capsules for the current skeleton. `limbs` lists the extra limbs (id, side, and whether a head). */
export function placeCapsules(model: CollisionModel, bone: BoneLookup, limbs: readonly { id: string; side: 'L' | 'R'; kind?: 'arm' | 'head' }[] = []): Capsule[] {
  const out: Capsule[] = [];
  const place = (group: string, d: CapsuleDef) => {
    const m = bone(group, d.part);
    if (!m) return;
    if (d.to) {
      const mt = bone(group, d.to);
      if (!mt) return;
      const a = _p.setFromMatrixPosition(m).clone();
      const b = new Vector3().setFromMatrixPosition(mt);
      const ab = b.clone().sub(a);
      out.push({ group, part: d.part, a: a.clone().addScaledVector(ab, d.t0 ?? 0), b: a.clone().addScaledVector(ab, d.t1 ?? 1), r: d.r, rb: d.rb ?? d.r });
    } else {
      out.push({ group, part: d.part, a: d.a!.clone().applyMatrix4(m), b: d.b!.clone().applyMatrix4(m), r: d.r, rb: d.rb ?? d.r });
    }
  };
  for (const d of model.body) place('body', d);
  for (const l of limbs) for (const d of l.kind === 'head' ? (model.head ?? []) : model.arm[l.side]) place(l.id, d);
  return out;
}

const parentOf = (id: string) => CANONICAL_JOINT_MAP.get(id)?.parent ?? null;

/** Pairs never tested: a part with itself or its neighbours, the torso with itself, an extra arm's root with the torso. */
function exempt(x: Capsule, y: Capsule): boolean {
  if (x.group === y.group) {
    if (x.part === y.part) return true;
    if (parentOf(x.part) === y.part || parentOf(y.part) === x.part) return true;
    if (TORSO.has(x.part) && TORSO.has(y.part)) return true;
    // The thigh folds against the belly in deep hip bends; the hip's joint limits already stop it passing through.
    const thigh = x.part.startsWith('thigh') ? y : y.part.startsWith('thigh') ? x : null;
    if (thigh && (thigh.part === 'pelvis' || thigh.part === 'spine1')) return true;
    return false;
  }
  // Extra arms grow out of the torso; extra necks out of the shoulders, beside the body's neck.
  const limb = x.group === 'body' ? y : x;
  const other = limb === x ? y : x;
  if (limb.part === 'neck') return other.group !== limb.group && (TORSO.has(other.part) || other.part === 'head' || other.part.startsWith('clavicle') || other.part.startsWith('upperArm'));
  return limb.part.startsWith('upperArm') && other.group === 'body' && (TORSO.has(other.part) || other.part.startsWith('clavicle') || other.part.startsWith('upperArm'));
}

/** Closest points between segments p1q1 and p2q2: the distance and where along each (0–1). */
export function segmentClosest(p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3): { d: number; s: number; t: number } {
  const d1 = q1.clone().sub(p1);
  const d2 = q2.clone().sub(p2);
  const r = p1.clone().sub(p2);
  const a = d1.dot(d1);
  const e = d2.dot(d2);
  const f = d2.dot(r);
  let s: number;
  let t: number;
  if (a <= 1e-12 && e <= 1e-12) return { d: p1.distanceTo(p2), s: 0, t: 0 };
  if (a <= 1e-12) {
    s = 0;
    t = Math.min(1, Math.max(0, f / e));
  } else {
    const c = d1.dot(r);
    if (e <= 1e-12) {
      t = 0;
      s = Math.min(1, Math.max(0, -c / a));
    } else {
      const b = d1.dot(d2);
      const denom = a * e - b * b;
      s = denom > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / denom)) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = Math.min(1, Math.max(0, -c / a));
      } else if (t > 1) {
        t = 1;
        s = Math.min(1, Math.max(0, (b - c) / a));
      }
    }
  }
  return { d: p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t)), s, t };
}

/** Closest distance between segments p1q1 and p2q2. */
export function segmentDistance(p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3): number {
  return segmentClosest(p1, q1, p2, q2).d;
}

/** How deep each tested pair overlaps (metres; only pairs that touch or overlap), keyed by pair. */
export function overlaps(capsules: readonly Capsule[]): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = 0; i < capsules.length; i++) {
    const x = capsules[i]!;
    for (let j = i + 1; j < capsules.length; j++) {
      const y = capsules[j]!;
      if (exempt(x, y)) continue;
      const c = segmentClosest(x.a, x.b, y.a, y.b);
      const depth = x.r + (x.rb - x.r) * c.s + y.r + (y.rb - y.r) * c.t - c.d;
      if (depth > 0) out.set(`${x.group}/${x.part}|${y.group}/${y.part}#${i}.${j}`, depth);
    }
  }
  return out;
}

/** True when `after` pushes no pair deeper than it was in `before` (beyond the tolerance). */
export function noDeeper(before: ReadonlyMap<string, number>, after: ReadonlyMap<string, number>, tolerance = COLLISION_TOLERANCE): boolean {
  for (const [key, depth] of after) if (depth > Math.max(before.get(key) ?? 0, tolerance) + 1e-5) return false;
  return true;
}

/** Deepest overlap beyond touching, and which pair (for tests and diagnostics). */
export function deepest(capsules: readonly Capsule[]): { pair: string; depth: number } {
  let best = { pair: '', depth: 0 };
  for (const [pair, depth] of overlaps(capsules)) if (depth > best.depth) best = { pair, depth };
  return best;
}

const lerpRotation = (a: JointRotation, b: JointRotation, t: number): JointRotation => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t,
});

/**
 * The furthest point on the way from `from` to `to` that doesn't push any
 * body part deeper into another. `measure(r)` poses the joint at `r` and
 * returns the overlaps. Values are rounded to 0.01°.
 */
export function limitRotation(from: JointRotation, to: JointRotation, measure: (r: JointRotation) => Map<string, number>): JointRotation {
  const before = measure(from);
  if (noDeeper(before, measure(to))) return to;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    if (noDeeper(before, measure(lerpRotation(from, to, mid)))) lo = mid;
    else hi = mid;
  }
  const r = lerpRotation(from, to, lo);
  const round = (n: number) => Math.round(n * 100) / 100 + 0;
  return { x: round(r.x), y: round(r.y), z: round(r.z) };
}
