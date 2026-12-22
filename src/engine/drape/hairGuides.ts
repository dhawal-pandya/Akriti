import { hairline, skullDirection, skullPoint, skullRadius, type SkullFit } from '../../data/assets/skullFits';

const RAD = 180 / Math.PI;
import type { HairStyle } from '../../data/assets/hairStyles';
import type { HairParams } from '../../types/figure';
import type { FaceZone, SoftChainSpec } from './softChain';

/**
 * Guide strands for a hair style (Phase 5.8), grown on the body's measured
 * skull in the head frame: each guide is a chain rooted on the scalp, its
 * first two points fixed (they set the direction it leaves the scalp), the
 * rest settled by the drape engine. Drawn strands are grown between the
 * settled guides (`strands.ts`) from the layout made here.
 */

/** Points per guide. */
/** Most points a guide has (long hair: about 3 cm a segment up to here). */
export const GUIDE_POINTS = 26;
/** Below a crown the hair starts this far from the crown (degrees from the top). */
const CROWN_BAND = 38;

export interface GuideRoot {
  theta: number;
  phi: number;
}

export interface HairGuides {
  chains: SoftChainSpec[];
  roots: GuideRoot[];
  /** Index of the tie point along each guide (tied styles), else -1. */
  tieIndex: number;
  /** x of the parting (head frame), or null when the hair is not parted. */
  parting: number | null;
  /** Where tied hair gathers (head frame), else null. */
  tie: number[] | null;
}

/** The space in front of the face (head frame): brow to chin, cheek to cheek, forward of the ears. */
export function faceZone(fit: SkullFit): FaceZone {
  const [, cy, cz] = fit.centre;
  return {
    halfWidth: skullRadius(fit, 90, 90) * 0.95,
    top: cy + 0.02,
    bottom: cy - 0.14,
    front: cz + skullRadius(fit, 90, 0) * 0.15,
  };
}

/** Deterministic pseudo-random numbers (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PART_X = { centre: 0, left: 0.025, right: -0.025, none: 0 } as const;

const norm = (v: number[]) => {
  const l = Math.hypot(v[0]!, v[1]!, v[2]!) || 1;
  return [v[0]! / l, v[1]! / l, v[2]! / l];
};

/** Keeps a head-frame point at least `lift` outside the skull. */
function outsideSkull(fit: SkullFit, p: number[], lift: number) {
  const d = [p[0]! - fit.centre[0], p[1]! - fit.centre[1], p[2]! - fit.centre[2]];
  const r = Math.hypot(d[0]!, d[1]!, d[2]!) || 1;
  const theta = (Math.acos(Math.max(-1, Math.min(1, d[1]! / r))) * 180) / Math.PI;
  if (theta > 130) return;
  const phi = (Math.atan2(d[0]!, d[2]!) * 180) / Math.PI;
  const min = skullRadius(fit, theta, phi) + lift;
  if (r < min) for (let k = 0; k < 3; k++) p[k] = fit.centre[k]! + (d[k]! / r) * min;
}

/** Spherical angles (degrees) of a head-frame point about the skull centre. */
function anglesOf(fit: SkullFit, p: number[]) {
  const d = [p[0]! - fit.centre[0], p[1]! - fit.centre[1], p[2]! - fit.centre[2]];
  const r = Math.hypot(d[0]!, d[1]!, d[2]!) || 1;
  return { theta: Math.acos(Math.max(-1, Math.min(1, d[1]! / r))) * RAD, phi: Math.atan2(d[0]!, d[2]!) * RAD };
}

/**
 * A guide lying on the head (short hair): it runs over the scalp at `lift`,
 * combed the style's way, and stops short of the hairline (a little past it
 * at the nape and over the ears, as cut hair does).
 */
function hugging(fit: SkullFit, mode: 'down' | 'back' | 'parted', root: GuideRoot, start: number[], steps: number, seg: number, partX: number, lift: number): number[][] {
  const out: number[][] = [];
  let prev = start;
  const front = Math.abs(root.phi) < 75;
  for (let k = 1; k <= steps; k++) {
    const { theta, phi } = anglesOf(fit, prev);
    // Down the slope of the head at this point (away from the crown).
    const down = skullDirection(Math.min(179, theta + 10), phi).map((v, i) => v - skullDirection(theta, phi)[i]!);
    let dir = norm(down);
    if (mode === 'back' && front) dir = norm([dir[0]! * 0.3, 0.25, -1]);
    else if (mode === 'parted' && (front || theta < 40)) dir = norm([prev[0]! - partX >= 0 ? 1 : -1, -0.25, -0.35]);
    const q = [prev[0]! + dir[0]! * seg, prev[1]! + dir[1]! * seg, prev[2]! + dir[2]! * seg];
    const a = anglesOf(fit, q);
    const limit = hairline(a.phi) + (Math.abs(a.phi) > 60 ? 4 : -2);
    // Past the hairline the hair stops (stays where it was).
    const t = Math.min(a.theta, limit);
    const p = skullPoint(fit, t, a.phi, lift * (1 - 0.5 * (k / steps)));
    out.push(p);
    prev = p;
  }
  return out;
}

/** Where guide roots sit on the scalp. */
export function guideRoots(style: HairStyle, underCrown: boolean): GuideRoot[] {
  const roots: GuideRoot[] = [];
  if (style.render === 'braids') {
    if (style.braids === 2) roots.push({ theta: 0, phi: 128 }, { theta: 0, phi: -128 });
    else roots.push({ theta: 0, phi: 180 });
    // θ is resolved against the hairline below.
  } else
    style.rows.forEach((row, r) => {
      const n = Math.max(1, Math.round(style.around * (0.55 + 0.45 * row)));
      for (let j = 0; j < n; j++) {
        // Stagger alternate rows; start at the back so a front gap is symmetric.
        const phi = 180 + ((j + (r % 2) * 0.5) * 360) / n;
        const a = ((((phi + 180) % 360) + 360) % 360) - 180;
        if (Math.abs(a) < style.face) continue;
        roots.push({ theta: row, phi: a });
      }
    });
  return roots.map(({ theta, phi }) => {
    const line = hairline(phi, style.extra);
    let t = style.render === 'braids' ? line - 6 : theta * line;
    if (underCrown) t = Math.max(t, Math.min(CROWN_BAND, line - 4));
    return { theta: t, phi };
  });
}

/** Builds the guide chains for a style with the figure's settings. */
export function hairGuides(fit: SkullFit, style: HairStyle, params: Required<HairParams>, underCrown: boolean): HairGuides {
  const roots = guideRoots(style, underCrown);
  // About 3 cm a guide segment (braids: one lobe pair a segment).
  const n = style.render === 'braids' ? 18 : Math.max(5, Math.min(GUIDE_POINTS, Math.round((style.length * params.length) / 0.03) + 1));
  const length = style.length * params.length;
  const seg = length / (n - 1);
  const partX = PART_X[params.parting];
  const tieTheta = 40 + params.tie * 80;
  const tie = style.tied ? skullPoint(fit, tieTheta, 180, 0.02) : null;
  // The tie sits about a third of the way down each guide.
  const tieIndex = tie ? Math.round((n - 1) * 0.3) : -1;

  const chains = roots.map((root) => {
    const pts: number[][] = [];
    const start = skullPoint(fit, root.theta, root.phi, 0.006);
    pts.push(start);
    if (style.hug) {
      pts.push(...hugging(fit, style.hug, root, start, n - 1, seg, partX, 0.004 + params.volume * 0.014));
    } else if (tie) {
      // Along the scalp to the tie, then down from it.
      for (let k = 1; k <= tieIndex; k++) {
        const u = k / tieIndex;
        const th = root.theta + (tieTheta - root.theta) * u;
        const ph = root.phi + ((((180 - root.phi + 540) % 360) - 180) * u);
        pts.push(u === 1 ? [...tie] : skullPoint(fit, th, ph, 0.008 + 0.012 * u));
      }
      const rest = n - 1 - tieIndex;
      const tail = length * (style.tail ?? 0.75);
      for (let k = 1; k <= rest; k++) pts.push([tie[0], tie[1] - (k * tail) / rest, tie[2] - (0.02 + 0.01 * k) * (tail / (length * 0.75))]);
    } else {
      // Leave the scalp down its slope (or away from the parting near the top), then bend towards the ground.
      const t = (root.theta * Math.PI) / 180;
      const p = (root.phi * Math.PI) / 180;
      let dir = [Math.cos(t) * Math.sin(p), -Math.sin(t), Math.cos(t) * Math.cos(p)];
      const front = Math.abs(root.phi) < 70;
      if (front && style.render !== 'braids') {
        // Off the face: to the sides of the parting, or swept back.
        const side = start[0]! - partX >= 0 ? 1 : -1;
        dir =
          style.render === 'locks'
            ? [side * 0.35, -0.8, -0.45] // ropes fall down and back, clear of the face
            : params.parting === 'none'
              ? [Math.sign(start[0]! || 1) * 0.35, -0.2, -1]
              : [side, -0.35, -0.35];
      }
      if (style.render === 'locks') {
        // Locks leave outwards from the head.
        const out = skullDirection(root.theta, root.phi);
        const arc = style.arc ?? 1.5;
        dir = [dir[0]! + out[0] * arc, dir[1]! + out[1] * arc * 0.33, dir[2]! + out[2] * arc];
      }
      dir = norm(dir);
      for (let k = 1; k < n; k++) {
        const prev = pts[k - 1]!;
        if (k > 1) dir = norm([dir[0]!, dir[1]! - 0.35, dir[2]!]);
        const q = [prev[0]! + dir[0]! * seg, prev[1]! + dir[1]! * seg, prev[2]! + dir[2]! * seg];
        outsideSkull(fit, q, 0.012);
        pts.push(q);
      }
    }
    const rest = new Float32Array(pts.flat());
    // The root is fixed; the next point is held to its rest place but still kept out of the skin (ears, temples).
    // Hair that lies on the head is held all along: it does not hang.
    const fixed = style.hug ? n : tie ? tieIndex + 1 : 1;
    return {
      rest,
      closed: false,
      radius: style.render === 'strands' ? 0.008 : style.width + 0.004,
      bend: style.bend,
      pins: Array.from({ length: fixed }, (_, k) => ({ index: k, frame: 'item', local: [rest[k * 3]!, rest[k * 3 + 1]!, rest[k * 3 + 2]!] as [number, number, number] })),
      // The front leaves the hairline swept back: held a little further down.
      hold: tie ? undefined : Math.abs(root.phi) < 70 ? [{ index: 1, weight: 0.6 }, { index: 2, weight: 0.3 }, { index: 3, weight: 0.12 }] : [{ index: 1, weight: 0.6 }],
      face: faceZone(fit),
      side: start[0]! >= partX ? 1 : -1,
      pinsOutside: true,
      lift: style.lift,
      spread: style.spread ? style.spread * (0.6 + params.volume * 0.8) : undefined,
    } satisfies SoftChainSpec;
  });
  return { chains, roots, tieIndex, parting: params.parting === 'none' || tie ? null : partX, tie };
}

/** Where each drawn strand grows, and which guides it follows. */
export interface StrandLayout {
  count: number;
  /** Root on the scalp (head frame), count × 3. */
  roots: Float32Array;
  /** Three guides per strand and their weights, count × 3 each. */
  guides: Int32Array;
  weights: Float32Array;
  /** Per strand: [phase, flyaway amount, width factor]. */
  rand: Float32Array;
}

/** Quality → strands drawn per guide, as a factor on the style's density. */
export const QUALITY_FACTOR = { low: 0.4, medium: 1, high: 2 } as const;
export type HairQuality = keyof typeof QUALITY_FACTOR | 'solid';

export function strandLayout(fit: SkullFit, style: HairStyle, guides: HairGuides, quality: HairQuality, seed = 7): StrandLayout | null {
  if (quality === 'solid' || style.render !== 'strands') return null;
  const roots = guides.roots;
  const count = Math.round(roots.length * style.density * QUALITY_FACTOR[quality]);
  const rand = rng(seed + roots.length * 131);
  const out: StrandLayout = { count, roots: new Float32Array(count * 3), guides: new Int32Array(count * 3), weights: new Float32Array(count * 3), rand: new Float32Array(count * 3) };
  const rowStep = 1 / Math.max(2, style.rows.length);
  const dirs = roots.map((r) => skullDirection(r.theta, r.phi));
  for (let s = 0; s < count; s++) {
    const g = roots[s % roots.length]!;
    const line = hairline(g.phi, style.extra);
    const theta = Math.max(1, Math.min(line, g.theta + (rand() - 0.5) * rowStep * line * 1.6));
    const phi = g.phi + (rand() - 0.5) * (360 / style.around) * 1.2;
    const p = skullPoint(fit, theta, phi, 0.006);
    out.roots.set(p, s * 3);
    // Three nearest guides by direction from the skull centre.
    const d = skullDirection(theta, phi);
    const best: [number, number][] = [];
    // Near the face, only guides on the strand's own side of the parting (a strand between them would fall down the face).
    const parted = guides.parting !== null && Math.abs(phi) < 80;
    const side = p[0]! >= (guides.parting ?? 0);
    dirs.forEach((e, i) => {
      if (parted && Math.abs(roots[i]!.phi) < 80 && (guides.chains[i]!.rest[0]! >= guides.parting!) !== side) return;
      const dist = 1 - (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]);
      best.push([dist, i]);
    });
    best.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const near = best.slice(0, 3);
    const w = near.map(([dist]) => 1 / (dist + 1e-3));
    const total = w.reduce((a, b) => a + b, 0);
    near.forEach(([, i], k) => {
      out.guides[s * 3 + k] = i;
      out.weights[s * 3 + k] = w[k]! / total;
    });
    out.rand[s * 3] = rand();
    out.rand[s * 3 + 1] = rand();
    out.rand[s * 3 + 2] = 0.6 + rand() * 0.8;
  }
  return out;
}
