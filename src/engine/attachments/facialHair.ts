import { Group, type Mesh } from 'three';
import { FACE_BOTTOM, faceAngles, faceDirection, faceFit, faceNormal, facePoint, faceRadius, onFaceGrid, type FaceFit } from '../../data/assets/faceFits';
import { FACIAL_HAIR_STYLES, facialHairSettings, type BeardSpec, type FacialHairStyle, type MoustacheSpec } from '../../data/assets/facialHair';
import { HAIR_DEFAULTS } from '../../data/assets/hairStyles';
import type { HairParams } from '../../types/figure';
import { QUALITY_FACTOR, rng, type HairQuality, type StrandLayout } from '../drape/hairGuides';
import type { SoftChainSpec } from '../drape/softChain';
import type { SoftContext, SoftDef, SoftPlan } from '../drape/softParts';
import { growStrands, strandPoints, type StrandInput } from '../drape/strands';
import { followSkin } from './followSkin';
import { strandMesh } from './strandHair';

/**
 * Moustaches and beards (Roadmap 2, Phase 11), grown from the body's measured
 * lower face (`faceFits.ts`) in the head's frame. Each strand starts on the
 * skin, leaves it at a shallow angle in the way the hair grows there (down
 * the face, out from the middle of the lip), bends under its weight and
 * stays within a shell over the skin, so a short beard follows the jaw and a
 * full one stands off it. A long beard's hanging part follows guides the drape
 * engine settles against the chest, as scalp hair does. Drawn as strand
 * ribbons (one draw call for the fixed part, one for the hanging part).
 */

type P3 = [number, number, number];
const RAD = Math.PI / 180;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const norm = (v: P3): P3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** `v` with its part along `n` removed, normalised (a direction along the skin). */
const along = (v: P3, n: P3): P3 => {
  const d = dot(v, n);
  return norm([v[0] - n[0] * d, v[1] - n[1] * d, v[2] - n[2] * d]);
};

/** Where on the face a root is, and how its hair grows. */
interface Root {
  e: number;
  a: number;
  /** Hair length (metres). */
  length: number;
  /** The least it grows, whatever the length setting (metres): a moustache's hair reaches over the lip. */
  least?: number;
  /** Direction the hair is combed, before it is laid along the skin. */
  flow: P3;
  /** Angle it leaves the skin at (degrees). */
  lift: number;
  /** Most it may stand off the skin at its tip (metres). */
  shell: number;
  /** Curl the ends up (twirled moustache): 0 … 1, and which side. */
  twirl: number;
  side: 1 | -1;
}

/**
 * How far off the measured skin a strand starts and the least it keeps (metres). Between the face
 * map's samples the real skin bulges out by up to a millimetre (most over the upper lip), so hair
 * kept closer than that sinks into it.
 */
const ROOT_LIFT = 0.001;
const CLEAR = 0.0015;
/** Roots per cm² over the lip at least, whatever the style's density (a beard's is sparser). */
const MOUSTACHE_DENSITY = 60;
/**
 * Beard and moustache hair is coarse and dull beside the hair of the head; and over the lip the strands
 * all lie one way, so a full shine would line up into one glossy band.
 */
const GLOSS = 0.1;

// ---- where hair grows ---------------------------------------------------------

const UNDERSIDE_STEP = 0.5;
const UNDERSIDE_SIDE = 40;
const undersides = new WeakMap<FaceFit, number[]>();

/**
 * Where the skin over the upper lip meets the nose's underside at an azimuth (degrees of elevation).
 * The profile's `noseBase` is the philtrum's hollow, a few millimetres under the nose: from there up
 * to where the skin turns out along the nose. Under the nostrils that is some 5° higher than at the
 * midline, where the columella comes down lower; beside the nose there is no underside (the limit).
 * The columella's dip, a few degrees wide, is bridged: the hair grows on up to its base, as a
 * moustache does, rather than leaving a notch of skin under it.
 */
function noseUnderside(fit: FaceFit, a: number): number {
  let line = undersides.get(fit);
  if (!line) {
    const P = fit.profile;
    line = [];
    for (let x = -UNDERSIDE_SIDE; x <= UNDERSIDE_SIDE; x += UNDERSIDE_STEP) {
      const hollow = faceRadius(fit, P.noseBase, x);
      let e = P.noseBase;
      while (e < P.noseBase + 9 && faceRadius(fit, e + 0.25, x) < hollow * 1.03) e += 0.25;
      line.push(e);
    }
    const bridge = Math.round(2.5 / UNDERSIDE_STEP);
    const raw = line;
    line = raw.map((_, i) => Math.max(...raw.slice(Math.max(0, i - bridge), i + bridge + 1)));
    undersides.set(fit, line);
  }
  const t = (Math.min(UNDERSIDE_SIDE, Math.max(-UNDERSIDE_SIDE, a)) + UNDERSIDE_SIDE) / UNDERSIDE_STEP;
  const i = Math.min(line.length - 2, Math.floor(t));
  return line[i]! + (line[i + 1]! - line[i]!) * (t - i);
}

/**
 * The moustache's region on the face grid, or null outside it. A full Indian moustache: the whole
 * upper lip from under the nose to just over the lip's edge, out past the mouth's corners.
 */
function moustacheAt(fit: FaceFit, m: MoustacheSpec, e: number, a: number): (Omit<Root, 'e' | 'a'> & { edge: number }) | null {
  const P = fit.profile;
  const corner = fit.corner[1];
  const A = Math.abs(a);
  if (A > corner + m.past) return null;
  // From the nose's underside (up under the nostrils) down to the lip's edge; beside the nose's wings the top
  // comes down to its outer end, and past the mouth's corners it runs down beside the mouth.
  const top = Math.min(noseUnderside(fit, a) - 0.5, P.noseBase + 2.6 + 3.9 * (1 - smooth(8, corner + m.past, A)));
  const lip = A <= corner ? P.upperLip + 0.6 - (P.upperLip + 0.6 - P.mouth) * (A / corner) ** 2 : null;
  const bottom = lip ?? P.mouth - 2.5 * ((A - corner) / Math.max(1, m.past));
  if (e > top || e < bottom) return null;
  const side: 1 | -1 = a >= 0 ? 1 : -1;
  const out = Math.min(1, A / corner + 0.2);
  // Shorter towards the middle, but long enough to cover the upper lip there too.
  const reach = 0.7 + 0.3 * Math.min(1, A / corner);
  // Faded over a degree at the top and bottom (under the nose the band is only a few degrees tall),
  // over three at its outer end.
  const edge = Math.min(3 * (top - e), 3 * (e - bottom), corner + m.past - A);
  const twirl = (m.twirl ?? 0) * smooth(0.35, 0.9, A / corner);
  return {
    edge,
    length: (m.length + ((m.twirlLength ?? m.length) - m.length) * twirl) * reach,
    // Down over the lip's edge by a degree and a half, along a path a little longer than straight down.
    ...(lip !== null ? { least: 1.15 * (e - lip + 1.5) * RAD * faceRadius(fit, e, a) } : {}),
    // Combed down over the lip; the hair that twirls runs out along it first.
    flow: [side * (0.2 + 1.3 * m.sweep) * out, -1 + 0.85 * twirl, 0.15],
    lift: 14,
    shell: m.shell,
    twirl,
    side,
  };
}

/** How far down the face a point is: 0 at the mouth's height … 1 under the chin. */
const lowness = (fit: FaceFit, e: number) => clamp01((fit.profile.mouth - e) / (fit.profile.mouth - fit.profile.underChin));

/** The beard's region on the face grid, or null outside it. */
function beardAt(fit: FaceFit, b: BeardSpec, e: number, a: number): (Omit<Root, 'e' | 'a'> & { low: number; edge: number }) | null {
  const P = fit.profile;
  const corner = fit.corner[1];
  const A = Math.abs(a);
  // In front of the ear, and narrowing up the sideburn.
  const back = 82 - 10 * smooth(fit.profile.noseBase, 48, e);
  if (A > back) return null;
  // Below the lower lip in front of the mouth; up to the cheek line beside and beyond it.
  const s = clamp01((A - corner) / (78 - corner));
  const low = P.mouth + 2 + 8 * s;
  const high = P.noseBase + 6 + 36 * s ** 1.6;
  let line = A <= corner + 2 ? P.lowerLip - 2.2 : low + (high - low) * b.cheek;
  if (b.sideburns && A >= 64) line = Math.max(line, 48 * smooth(62, 72, A));
  // A ruff frames the whole face: beside the bare front, up to the temples.
  if (b.bare != null) line = Math.max(line, 50 * smooth(b.bare + 2, b.bare + 10, A));
  if (b.chinOnly != null) {
    if (A > b.chinOnly) return null;
    line = Math.min(line, P.lowerLip - 2.2);
  }
  if (e > line) return null;
  const neckLine = P.underChin - 4 - 26 * b.neck + 14 * (A / 82) ** 2;
  if (e < Math.max(neckLine, FACE_BOTTOM + 1)) return null;
  // A ruff leaves the muzzle and chin bare: hair only beside them and under the jaw.
  const bareLine = P.underChin + 2;
  if (b.bare != null && A < b.bare && e > bareLine) return null;
  const k = lowness(fit, e);
  // Longest at the chin, shorter round the jaw: the beard's bottom is rounded, not cut straight.
  const w = k * (1 - 0.75 * clamp01(A / (b.chinOnly ?? 80)) ** 1.3);
  const side: 1 | -1 = a >= 0 ? 1 : -1;
  const bareEdge = b.bare != null && e > bareLine ? A - b.bare : b.bare != null ? Math.max(A - b.bare, bareLine - e) : Infinity;
  const edge = Math.min(line - e, e - Math.max(neckLine, FACE_BOTTOM + 1), back - A, b.chinOnly != null ? b.chinOnly - A : Infinity, bareEdge);
  const flare = b.flare ?? 0;
  return {
    edge,
    length: b.length * (b.cheekLength + (1 - b.cheekLength) * w),
    flow: [side * (0.08 + 0.9 * flare), -1 + 0.6 * flare, 0.3 - 0.2 * flare],
    lift: 20,
    shell: b.shell * (0.35 + 0.65 * w),
    twirl: 0,
    side,
    low: k,
  };
}

/** A long beard's hanging part grows from the jaw's underside and the chin. */
const hangsFrom = (fit: FaceFit, b: BeardSpec, e: number, a: number, low: number) => !!b.hang && Math.abs(a) <= 66 && (low >= 0.45 || e <= fit.profile.chin);

// ---- roots --------------------------------------------------------------------

/** Skin area (cm²) of a grid cell of `step` degrees at a direction. */
function cellArea(fit: FaceFit, e: number, a: number, step: number): number {
  const r = faceRadius(fit, e, a);
  const d = faceDirection(e, a);
  const n = faceNormal(fit, e, a);
  const facing = Math.max(0.25, Math.abs(dot(d, n)));
  return ((r * step * RAD) * (r * Math.cos(e * RAD) * step * RAD) / facing) * 1e4;
}

interface Roots {
  fixed: Root[];
  hanging: Root[];
}

function rootsFor(fit: FaceFit, style: FacialHairStyle, quality: HairQuality, seed = 11): Roots {
  const rand = rng(seed);
  const factor = quality === 'solid' ? 0.6 : QUALITY_FACTOR[quality];
  const step = 1.5;
  const fixed: Root[] = [];
  const hanging: Root[] = [];
  for (let e = 50; e >= FACE_BOTTOM + 1; e -= step)
    for (let a = -84; a <= 84; a += step) {
      const ce = e - step / 2;
      const ca = a + step / 2;
      const m = style.moustache ? moustacheAt(fit, style.moustache, ce, ca) : null;
      const b = !m && style.beard ? beardAt(fit, style.beard, ce, ca) : null;
      if (!m && !b) continue;
      const expected = (m ? Math.max(style.density, MOUSTACHE_DENSITY) : style.density) * factor * cellArea(fit, ce, ca, step);
      const count = Math.floor(expected + rand());
      for (let i = 0; i < count; i++) {
        const re = e - rand() * step;
        const ra = a + rand() * step;
        const beard = m ? null : beardAt(fit, style.beard!, re, ra);
        const here = m ? moustacheAt(fit, style.moustache!, re, ra) : beard;
        // Thinning out over the last few degrees: no hard edges.
        if (!here || rand() > smooth(0, 3, here.edge)) continue;
        const root: Root = { e: re, a: ra, length: here.length * (0.8 + 0.4 * rand()), ...(here.least ? { least: here.least * (1 + 0.2 * rand()) } : {}), flow: here.flow, lift: here.lift, shell: here.shell, twirl: here.twirl, side: here.side };
        if (beard && hangsFrom(fit, style.beard!, re, ra, beard.low)) hanging.push(root);
        else fixed.push(root);
      }
    }
  return { fixed, hanging };
}

// ---- growing a strand -----------------------------------------------------------

/** Points per fixed strand: more for longer hair. */
function fixedPoints(style: FacialHairStyle, lengthScale: number): number {
  const b = style.beard;
  if (style.moustache?.twirl) return 20;
  const longest = Math.max(style.moustache?.length ?? 0, b ? b.length * (b.hang ? b.cheekLength : 1) : 0) * lengthScale;
  return longest > 0.025 ? 10 : 6;
}

/** How far out the twirl's bundle starts along a moustache strand (fraction of its length). */
const TWIRL_FROM = 0.3;

/**
 * The path a twirled moustache's end follows on one side (head frame, 24
 * points): from just past the mouth's corner out along the cheek, standing a
 * little off it, then curling up and back in. The outer strands gather into it.
 */
export function twirlPath(fit: FaceFit, m: MoustacheSpec, lengthScale: number, side: 1 | -1): P3[] {
  const corner = fit.corner[1];
  const e0 = fit.profile.mouth + 1;
  const a0 = side * (corner + 5);
  let p = facePoint(fit, e0, a0, 0.005);
  // The curl lies along the cheek beside the mouth (the corner itself is a crease): up the cheek, and out across it.
  const normal = faceNormal(fit, fit.profile.mouth + 6, side * (corner + 16));
  const up = along([0, 1, 0], normal);
  const out = along([side, 0, 0], up);
  const length = (m.twirlLength ?? m.length) * (1 - TWIRL_FROM) * lengthScale;
  const pts: P3[] = [p];
  const n = 24;
  for (let i = 1; i < n; i++) {
    const s = i / (n - 1);
    const phi = 3.7 * s ** 1.5;
    const d: P3 = [out[0] * Math.cos(phi) + up[0] * Math.sin(phi), out[1] * Math.cos(phi) + up[1] * Math.sin(phi), out[2] * Math.cos(phi) + up[2] * Math.sin(phi)];
    p = [p[0] + (d[0] * length) / (n - 1) + normal[0] * 0.0005, p[1] + (d[1] * length) / (n - 1) + normal[1] * 0.0005, p[2] + (d[2] * length) / (n - 1) + normal[2] * 0.0005];
    // Clear of the cheek, but close over it.
    const g = faceAngles(fit, p);
    if (onFaceGrid(g.elevation, g.azimuth)) {
      const skin = faceRadius(fit, g.elevation, g.azimuth);
      const want = Math.min(Math.max(g.r, skin + 0.004), skin + 0.012);
      if (want !== g.r) {
        const dd = faceDirection(g.elevation, g.azimuth);
        p = [fit.centre[0] + dd[0] * want, fit.centre[1] + dd[1] * want, fit.centre[2] + dd[2] * want];
      }
    }
    pts.push(p);
  }
  return pts;
}

/** A point along a path at a fraction of its length (by index). */
const pathAt = (path: P3[], s: number): P3 => {
  const f = Math.min(Math.max(s, 0), 1) * (path.length - 1);
  const i = Math.min(Math.floor(f), path.length - 2);
  const t = f - i;
  const a = path[i]!;
  const b = path[i + 1]!;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
};

/**
 * Grows one fixed strand into `out` at `o` (n points, head frame): off the
 * skin along its flow, bending under its weight, kept within its shell. A
 * twirled moustache's outer strands gather into the twirl's path.
 */
function growFixed(fit: FaceFit, r: Root, lengthScale: number, curl: number, phase: number, n: number, out: Float32Array, o: number, twirl: P3[] | null): void {
  const length = Math.max(r.length * lengthScale, r.least ?? 0);
  const stepLen = length / (n - 1);
  let p = facePoint(fit, r.e, r.a, ROOT_LIFT);
  const normal = faceNormal(fit, r.e, r.a);
  const flow = along(norm(r.flow), normal);
  const lift = r.lift * RAD;
  let dir = norm([flow[0] * Math.cos(lift) + normal[0] * Math.sin(lift), flow[1] * Math.cos(lift) + normal[1] * Math.sin(lift), flow[2] * Math.cos(lift) + normal[2] * Math.sin(lift)]);
  const weight = Math.min(2.2, length / 0.025) * (1 - r.twirl);
  out.set(p, o);
  let from: P3 | null = null;
  for (let k = 1; k < n; k++) {
    const u = k / (n - 1);
    // Its weight bends it down.
    dir = norm([dir[0], dir[1] - weight / (n - 1), dir[2]]);
    const prev = p;
    p = [p[0] + dir[0] * stepLen, p[1] + dir[1] * stepLen, p[2] + dir[2] * stepLen];
    // Within the shell over the skin: never under it, nor further off than the shell allows.
    const g = faceAngles(fit, p);
    if (onFaceGrid(g.elevation, g.azimuth)) {
      const skin = faceRadius(fit, g.elevation, g.azimuth);
      const lo = skin + CLEAR + 0.001 * u;
      const hi = skin + CLEAR + r.shell * Math.max(u, 0.15) ** 0.8;
      const want = Math.min(Math.max(g.r, lo), Math.max(lo, hi));
      if (want !== g.r) {
        const d = faceDirection(g.elevation, g.azimuth);
        p = [fit.centre[0] + d[0] * want, fit.centre[1] + d[1] * want, fit.centre[2] + d[2] * want];
        dir = norm([p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]]);
      }
    }
    let q = p;
    if (twirl && r.twirl > 0 && u > TWIRL_FROM) {
      // Gathered into the twirl: the strand's offset from the path shrinks to nothing at the tip.
      from ??= prev;
      const s = (u - TWIRL_FROM) / (1 - TWIRL_FROM);
      const b = pathAt(twirl, s);
      const b0 = twirl[0]!;
      const k2 = (1 - s) ** 1.3;
      const gathered: P3 = [b[0] + (from[0] - b0[0]) * k2, b[1] + (from[1] - b0[1]) * k2, b[2] + (from[2] - b0[2]) * k2];
      q = [p[0] + (gathered[0] - p[0]) * r.twirl, p[1] + (gathered[1] - p[1]) * r.twirl, p[2] + (gathered[2] - p[2]) * r.twirl];
      dir = norm([q[0] - prev[0], q[1] - prev[1], q[2] - prev[2]]);
      p = q;
    }
    // Curl: a small helix round the strand, drawn only (it does not steer the strand).
    const amp = curl * 0.0035 * Math.sqrt(u) * (1 - r.twirl * 0.7);
    const turn = (u * length) / 0.009 * Math.PI * 2 + phase;
    const side = along([0, 0, 1], dir);
    const up = norm([dir[1] * side[2] - dir[2] * side[1], dir[2] * side[0] - dir[0] * side[2], dir[0] * side[1] - dir[1] * side[0]]);
    out[o + k * 3] = q[0] + (side[0] * Math.cos(turn) + up[0] * Math.sin(turn)) * amp;
    out[o + k * 3 + 1] = q[1] + (side[1] * Math.cos(turn) + up[1] * Math.sin(turn)) * amp;
    out[o + k * 3 + 2] = q[2] + (side[2] * Math.cos(turn) + up[2] * Math.sin(turn)) * amp;
  }
}

// ---- the hanging part of a long beard ---------------------------------------------

const GUIDE_POINTS = 14;
const GUIDE_AZIMUTHS = [-60, -45, -30, -15, 0, 15, 30, 45, 60];

/** Where a hanging guide is rooted: on the jaw's underside, higher towards the sides. */
const guideElevation = (fit: FaceFit, a: number) => fit.profile.chin - 10 + 7 * (Math.abs(a) / 60) ** 2;

function hangingGuides(fit: FaceFit, b: BeardSpec, length: number): SoftChainSpec[] {
  const point = b.hang?.point ?? 0;
  return GUIDE_AZIMUTHS.map((a) => {
    const e = guideElevation(fit, a);
    const root = facePoint(fit, e, a, 0.002);
    const n = faceNormal(fit, e, a);
    const out = norm([n[0] * 0.6, n[1] * 0.6 - 1, n[2] * 0.6 + 0.35]);
    const second: P3 = [root[0] + out[0] * 0.014, root[1] + out[1] * 0.014, root[2] + out[2] * 0.014];
    // Longest in the middle: the beard ends in a rounded point.
    const own = length * (1 - 0.45 * (Math.abs(a) / 60) ** 1.4);
    const seg = Math.max(0.005, own - 0.014) / (GUIDE_POINTS - 2);
    const pts: P3[] = [root, second];
    for (let k = 2; k < GUIDE_POINTS; k++) {
      const t = (k - 1) / (GUIDE_POINTS - 2);
      pts.push([second[0] * (1 - point * t), second[1] - (k - 1) * seg * 0.99, second[2] + (k - 1) * seg * 0.14]);
    }
    const rest = new Float32Array(pts.flat());
    return {
      rest,
      closed: false,
      radius: 0.006,
      bend: 0.35,
      pins: [0, 1].map((index) => ({ index, frame: 'item', local: [rest[index * 3]!, rest[index * 3 + 1]!, rest[index * 3 + 2]!] as P3 })),
      // Held to its shape (narrowing to a point) against gravity; the chest still pushes it out.
      hold: Array.from({ length: GUIDE_POINTS - 2 }, (_, i) => ({ index: i + 2, weight: 0.2 })),
      pinsOutside: true,
    };
  });
}

/**
 * Shortens each drawn strand to its own length (a fraction of the guides'),
 * so a beard's ends are uneven, not cut straight: the points past the end
 * are gathered onto it.
 */
function trimStrands(points: Float32Array, count: number, m: number, keep: Float32Array): Float32Array {
  for (let s = 0; s < count; s++) {
    const base = s * m * 3;
    let total = 0;
    for (let k = 1; k < m; k++) total += Math.hypot(points[base + k * 3]! - points[base + k * 3 - 3]!, points[base + k * 3 + 1]! - points[base + k * 3 - 2]!, points[base + k * 3 + 2]! - points[base + k * 3 - 1]!);
    const want = total * keep[s]!;
    // Resample the strand's m points over its first `want` metres.
    const src = points.slice(base, base + m * 3);
    let walked = 0;
    let k = 1;
    for (let j = 1; j < m; j++) {
      const target = (want * j) / (m - 1);
      while (k < m - 1) {
        const seg = Math.hypot(src[k * 3]! - src[k * 3 - 3]!, src[k * 3 + 1]! - src[k * 3 - 2]!, src[k * 3 + 2]! - src[k * 3 - 1]!);
        if (walked + seg >= target) break;
        walked += seg;
        k++;
      }
      const seg = Math.hypot(src[k * 3]! - src[k * 3 - 3]!, src[k * 3 + 1]! - src[k * 3 - 2]!, src[k * 3 + 2]! - src[k * 3 - 1]!) || 1;
      const f = Math.min(1, Math.max(0, (target - walked) / seg));
      for (let x = 0; x < 3; x++) points[base + j * 3 + x] = src[k * 3 - 3 + x]! + (src[k * 3 + x]! - src[k * 3 - 3 + x]!) * f;
    }
  }
  return points;
}

/** Each hanging strand follows its three nearest guides (by azimuth). */
function hangingLayout(fit: FaceFit, roots: Root[], seed = 5): StrandLayout {
  const rand = rng(seed);
  const count = roots.length;
  const layout: StrandLayout = { count, roots: new Float32Array(count * 3), guides: new Int32Array(count * 3), weights: new Float32Array(count * 3), rand: new Float32Array(count * 3) };
  roots.forEach((r, s) => {
    layout.roots.set(facePoint(fit, r.e, r.a, 0.0008), s * 3);
    const near = GUIDE_AZIMUTHS.map((a, i) => ({ i, d: Math.abs(a - r.a) + 0.5 })).sort((x, y) => x.d - y.d).slice(0, 3);
    const total = near.reduce((t, g) => t + 1 / g.d, 0);
    near.forEach((g, j) => {
      layout.guides[s * 3 + j] = g.i;
      layout.weights[s * 3 + j] = 1 / g.d / total;
    });
    layout.rand.set([rand(), rand() * 0.2, 0.7 + rand() * 0.6], s * 3);
  });
  return layout;
}

// ---- the soft item ---------------------------------------------------------------

interface FacialHairBuild {
  fit: FaceFit;
  roots: Roots;
  settings: ReturnType<typeof facialHairSettings>;
}

const builds = new Map<string, FacialHairBuild>();
function buildFor(style: FacialHairStyle, ctx: SoftContext): FacialHairBuild {
  const fit = faceFit(ctx.bodyKey);
  const key = `${style.id}@${ctx.bodyKey}@${ctx.quality}@${fit.radii.length}:${fit.centre.join(',')}:${fit.radii[300]}`;
  let b = builds.get(key);
  if (!b) {
    if (builds.size > 24) builds.clear();
    builds.set(key, (b = { fit, roots: rootsFor(fit, style, ctx.quality), settings: facialHairSettings(style.id, undefined) }));
  }
  return { ...b, settings: facialHairSettings(style.id, ctx.hair) };
}

function plan(style: FacialHairStyle, ctx: SoftContext): SoftPlan {
  const { fit, roots, settings } = buildFor(style, ctx);
  const b = style.beard;
  if (!b?.hang || !roots.hanging.length) return { chains: [], strands: null };
  const length = b.length * settings.length;
  const chains = hangingGuides(fit, b, length);
  const params: Required<HairParams> = { ...HAIR_DEFAULTS, volume: 0, curl: settings.curl, wave: 0.2, flyaways: 0.04, parting: 'none', colour: settings.colour };
  const strands: StrandInput = {
    layout: hangingLayout(fit, roots.hanging),
    params,
    length,
    tieIndex: -1,
    centre: fit.centre,
    // About 2 cm a drawn segment (the hanging beard is straight-ish; its curl is drawn by the shader's light).
    subdiv: Math.max(1, Math.round(length / (GUIDE_POINTS - 1) / 0.02)),
    face: null,
    partX: 0,
  };
  return { chains, strands };
}

function render(style: FacialHairStyle, ctx: SoftContext, p: SoftPlan) {
  const { fit, roots, settings } = buildFor(style, ctx);
  const object = new Group();
  object.name = `facial-hair:${style.id}`;
  const rand = rng(23);
  const n = fixedPoints(style, settings.length);
  if (roots.fixed.length) {
    const points = new Float32Array(roots.fixed.length * n * 3);
    const widths = new Float32Array(roots.fixed.length);
    const m = style.moustache;
    const twirls = m?.twirl ? { L: twirlPath(fit, m, settings.length, 1), R: twirlPath(fit, m, settings.length, -1) } : null;
    roots.fixed.forEach((r, i) => {
      growFixed(fit, r, settings.length, settings.curl, rand() * Math.PI * 2, n, points, i * n * 3, twirls ? (r.side > 0 ? twirls.L : twirls.R) : null);
      widths[i] = 0.7 + rand() * 0.6;
    });
    const fixed = strandMesh(roots.fixed.length, n, style.width, widths, settings.colour, GLOSS);
    fixed.update(points);
    // The jaw and throat skin moves with the neck as well as the head: the strands go with it.
    followSkin(fixed.mesh, points, roots.fixed.length, n, fixed.update);
    object.add(fixed.mesh);
  }
  let hanging: ReturnType<typeof strandMesh> | null = null;
  let grow: ((chains: Float32Array[]) => Float32Array) | null = null;
  let update: (chains: Float32Array[], strands: Float32Array | null) => void = () => {};
  if (p.strands && p.chains.length) {
    const s = p.strands;
    const m = strandPoints(GUIDE_POINTS, s.subdiv);
    const widths = new Float32Array(s.layout.count).map((_, i) => s.layout.rand[i * 3 + 2]!);
    hanging = strandMesh(s.layout.count, m, style.width, widths, settings.colour, GLOSS);
    const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const keep = new Float32Array(s.layout.count).map((_, i) => 0.62 + 0.38 * ((s.layout.rand[i * 3]! * 7.31) % 1));
    const trim = (pts: Float32Array) => trimStrands(pts, s.layout.count, m, keep);
    grow = (chains) => trim(Float32Array.from(growStrands(s, chains.map((c) => Float64Array.from(c)), identity, null)));
    hanging.update(grow(p.chains.map((c) => c.rest)));
    object.add(hanging.mesh);
    const show = hanging;
    const own = grow;
    update = (chains, strands) => {
      if (chains.length) show.update(strands ? trim(Float32Array.from(strands)) : own(chains));
    };
  }
  return {
    object,
    update: (chains: Float32Array[], strands: Float32Array | null) => update(chains, strands),
    dispose: () => {
      object.traverse((o) => {
        const mesh = o as Mesh;
        mesh.geometry?.dispose?.();
        if (mesh.isMesh) (mesh.material as { dispose: () => void }).dispose();
      });
    },
  };
}

/** The soft items (one per style), keyed by builder key. */
export const FACIAL_HAIR_SOFT: Record<string, SoftDef> = Object.fromEntries(
  Object.values(FACIAL_HAIR_STYLES).map((s) => [s.id, { plan: (ctx: SoftContext) => plan(s, ctx), render: (ctx: SoftContext, p: SoftPlan) => render(s, ctx, p) }]),
);

/** The beard drawn in its rest shape (no drape), for solid detail and the catalogue's builders. */
export function facialHairRest(styleId: string, bodyKey: string | undefined): Group {
  const def = FACIAL_HAIR_SOFT[styleId]!;
  const ctx: SoftContext = { bodyKey: bodyKey ?? '', underCrown: false, quality: 'solid', side: 'L' };
  return def.render(ctx, def.plan(ctx)).object;
}
