import { Vector3 } from 'three';
import { meshSdf, smax, smin, type Sdf } from '../geometry/sdfMesh';
import { topFour, type CreatureData } from './creatureBuild';
import { REGIONS, type P3 } from './creatureRig';
import { capsule, ellipsoid } from '../geometry/sdfMesh';
import { BELLY, fanBase, fanHeads, headIds, neckBoneAt, rootArc, serpentBones, serpentRadius, tongueAt, type SerpentDef } from './serpentRig';
import { smoothstep, tent } from './shapeKit';

/**
 * A serpent's arrays (Roadmap 2, Phase 16): its skin, built in a worker.
 *
 * - **The body and neck** are a tube swept along the chain at rest: round
 *   above, the belly flatter, thickest in the middle, tapering to the tail's
 *   fine tip. Each ring is carried by the bones around it, blended between
 *   their middles, so the body bends smoothly at every joint.
 * - **The hood** is the tube spread wide and flat on the neck just behind the
 *   head (the neck's long ribs raised, docs/references/serpents.md). A single
 *   hood's two sides are carried by their own bones (`hood.L`, `hood.R`), which
 *   fold them down along the neck or spread them.
 * - **The head** is meshed from smooth shapes (flat-topped, broad at the jaws'
 *   angle, a rounded snout, the mouth's line, eye sockets and nostrils) and
 *   copied onto every head of a fan; below the mouth's line it is carried by the
 *   jaw.
 *
 * Every vertex also gets where it lies on the body for the scales' pattern
 * (`scales`: along and round in scales, and how far it is the belly), where it
 * lies on the hood's back for the mark the shader draws there (`marks`: the
 * cobra's spectacles, too fine for the vertices to carry) and the regions its
 * look paints: 0 the belly, 1 (unused), 2 the dark band under the hood, 3 the
 * head's top, 4 the tail's tip, 5 the mouth, 6 bands across the back.
 */

/** Around the tube, vertices per ring. */
const AROUND = 28;

/** A serpent's skin and scales, as the worker hands them over. */
export interface SerpentData extends CreatureData {
  body: CreatureData['body'] & { scales: Float32Array; marks: Float32Array };
}

interface Path {
  /** Points along the centreline at rest, and the arc (m behind the snout, of this head) at each. */
  points: P3[];
  arcs: number[];
  /** The bones along it and the arcs of their middles, snout first. */
  stops: Array<readonly [string, number]>;
  /** Its hood's bones, if its hood is carried apart. */
  hood?: { L: string; R: string };
  /** Whether its tail end is the tail's tip (closed to a point) or runs inside another part (closed flat). */
  tip: boolean;
  /** Its width and its depth at an arc (× the body's own): a fan's shared neck broadens to where its necks part. */
  flare?: (arc: number) => readonly [number, number];
}

/** The hood's width at a fraction of its length: widest a little ahead of its middle, rounded at both ends. */
export function hoodBump(u: number): number {
  if (u <= 0 || u >= 1) return 0;
  const peak = 0.42;
  const v = u < peak ? u / peak : (1 - u) / (1 - peak);
  return Math.sin((v * Math.PI) / 2) ** 0.8;
}

/** The ring's shape at angle θ (0 the left side, π/2 the back): a round back, a flatter belly. */
function section(theta: number, a: number, b: number): [number, number] {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  if (s >= 0) return [a * c, b * s];
  // Below, squarer (a superellipse), so the belly lies flat.
  const n = 3.2;
  return [a * Math.sign(c) * Math.abs(c) ** (2 / n), -b * 0.82 * Math.abs(s) ** (2 / n)];
}

/** The head's shape in its own frame: +Z to the snout, +X its left, +Y up; `H` its length. */
export function serpentHeadSdf(H: number, neckRadius: number): Sdf {
  const add: Array<[Sdf, number]> = [
    // The skull: broad, low and flat-topped.
    [(x, y, z) => ellipsoid(x, y, z, [0, 0.08 * H, 0.42 * H], [0.43 * H, 0.24 * H, 0.56 * H]), 0.06 * H],
    // The jaws' angle, broadest at the back.
    [(x, y, z) => ellipsoid(Math.abs(x), y, z, [0.26 * H, -0.08 * H, 0.22 * H], [0.2 * H, 0.2 * H, 0.26 * H]), 0.08 * H],
    // The snout, rounded and a little lower.
    [(x, y, z) => ellipsoid(x, y, z, [0, 0.03 * H, 0.8 * H], [0.29 * H, 0.2 * H, 0.24 * H]), 0.08 * H],
    // The lower jaw.
    [(x, y, z) => ellipsoid(x, y, z, [0, -0.17 * H, 0.46 * H], [0.34 * H, 0.15 * H, 0.5 * H]), 0.06 * H],
    // Into the neck.
    [(x, y, z) => capsule(x, y, z, [0, -0.02 * H, -0.5 * H], [0, 0, 0.2 * H], neckRadius * 0.96, neckRadius * 0.98), 0.1 * H],
  ];
  const sub: Array<[Sdf, number]> = [
    // The mouth's line, from the snout back to the jaws' angle.
    [(x, y, z) => ellipsoid(x, y, z, [0, -0.085 * H, 0.6 * H], [0.36 * H, 0.014 * H, 0.46 * H]), 0.01 * H],
    // The eyes' sockets, high on the sides, in the front half.
    [(x, y, z) => ellipsoid(Math.abs(x), y, z, [0.27 * H, 0.1 * H, 0.63 * H], [0.08 * H, 0.08 * H, 0.08 * H]), 0.02 * H],
    // The nostrils, at the snout's tip.
    [(x, y, z) => ellipsoid(Math.abs(x), y, z, [0.11 * H, 0.09 * H, 1.0 * H], [0.03 * H, 0.03 * H, 0.03 * H]), 0.01 * H],
  ];
  return (x, y, z) => {
    let d = 1e3;
    for (const [f, k] of add) d = smin(d, f(x, y, z), k);
    for (const [f, k] of sub) d = smax(d, -f(x, y, z), k);
    return d;
  };
}

/** Where the eyes are on the head, in its frame. */
export const serpentEye = (H: number) => ({ centre: [0.25 * H, 0.1 * H, 0.63 * H] as P3, radius: 0.078 * H });

/** A tube along points, `around` vertices a ring, its start closed flat and its end to a point. */
function tube(points: readonly P3[], radii: readonly number[], around = 6) {
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)]!;
    const b = points[Math.min(n - 1, i + 1)]!;
    const t = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const side = new Vector3().crossVectors(t, new Vector3(0, 1, 0)).normalize();
    const up = new Vector3().crossVectors(side, t);
    for (let k = 0; k < around; k++) {
      const th = (k / around) * Math.PI * 2;
      const d = side.clone().multiplyScalar(Math.cos(th)).addScaledVector(up, Math.sin(th));
      const p = points[i]!;
      position.push(p[0] + d.x * radii[i]!, p[1] + d.y * radii[i]!, p[2] + d.z * radii[i]!);
      normal.push(d.x, d.y, d.z);
    }
  }
  for (let i = 0; i < n - 1; i++)
    for (let k = 0; k < around; k++) {
      const a = i * around + k;
      const b = i * around + ((k + 1) % around);
      index.push(a, b, a + around, b, b + around, a + around);
    }
  // The end to a point, the start closed flat.
  const end = points[n - 1]!;
  const last = points[n - 2]!;
  const tip = position.length / 3;
  const dir = new Vector3(end[0] - last[0], end[1] - last[1], end[2] - last[2]).normalize();
  position.push(end[0] + dir.x * radii[n - 1]! * 2, end[1] + dir.y * radii[n - 1]! * 2, end[2] + dir.z * radii[n - 1]! * 2);
  normal.push(dir.x, dir.y, dir.z);
  const base = position.length / 3;
  position.push(...points[0]!);
  normal.push(...new Vector3(points[0]![0] - points[1]![0], points[0]![1] - points[1]![1], points[0]![2] - points[1]![2]).normalize().toArray());
  for (let k = 0; k < around; k++) {
    const k1 = (k + 1) % around;
    index.push((n - 1) * around + k, (n - 1) * around + k1, tip);
    index.push(k1, k, base);
  }
  return { position, normal, index };
}

/**
 * A snake's forked tongue in its head's frame (+Z to the snout, as the head is
 * sculpted): a slim stem from the mouth's floor out through the notch at the
 * snout, drooping a little, parting into two fine tines.
 */
export function forkedTongue(H: number) {
  const t = tongueAt(H);
  // The head's mesh is lifted by 0.05 H onto its bone: the tongue's line in the mesh's own frame.
  const y0 = t.y - 0.05 * H;
  const at = (u: number, x: number): P3 => [x, y0 - 0.1 * H * u * u, t.base + t.length * u];
  const fork = 0.55;
  const parts = [tube(Array.from({ length: 7 }, (_, i) => at((fork * i) / 6 + (i === 6 ? 0.02 : 0), 0)), Array.from({ length: 7 }, (_, i) => H * (0.03 - 0.008 * (i / 6))))];
  for (const side of [1, -1])
    parts.push(
      tube(
        Array.from({ length: 6 }, (_, i) => {
          const u = fork - 0.03 + ((1 - fork + 0.03) * i) / 5;
          return at(u, side * Math.tan((14 * Math.PI) / 180) * t.length * Math.max(0, u - fork + 0.03));
        }),
        Array.from({ length: 6 }, (_, i) => H * (0.02 - 0.016 * (i / 5))),
      ),
    );
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  for (const p of parts) {
    const o = position.length / 3;
    position.push(...p.position);
    normal.push(...p.normal);
    index.push(...p.index.map((i) => i + o));
  }
  return { position, normal, index };
}

export function serpentData(def: SerpentDef, cell?: number): SerpentData {
  const bones = serpentBones(def);
  const ids = bones.map((b) => b.id);
  const nb = ids.length;
  const boneIndex = new Map(ids.map((id, i) => [id, i]));
  const byId = new Map(bones.map((b) => [b.id, b]));
  const S = rootArc(def);
  const fan = def.fan;
  const heads = fanHeads(def);
  const neckEnd = fan ? def.head + fan.length : def.head;
  const H = def.head;
  const rNeck = serpentRadius(def, H);

  // The arc (m behind the snout) of a bone's middle on the main chain.
  const neckStep = (S - neckEnd) / def.neck;
  const bodyStep = (def.length - S) / def.body;
  const bodyStops: Array<readonly [string, number]> = Array.from({ length: def.body }, (_, i) => [`body${i + 1}`, S + (i + 0.5) * bodyStep] as const);
  const neckStops: Array<readonly [string, number]> = Array.from({ length: def.neck }, (_, i) => [`neck${def.neck - i}`, neckEnd + (i + 0.5) * neckStep] as const);

  const paths: Path[] = [];
  const main: Path = { points: [], arcs: [], stops: [], tip: true };
  // A fan's necks part side by side from a broad, flat base, as the sculptors carve them: over its last few radii
  // the shared neck widens (not deepens) to hold them all, and past the split it closes between them, flattened.
  if (fan) {
    const rSplit = serpentRadius(def, neckEnd);
    const wide = (Math.max(...heads.map((h) => Math.abs(fanBase(def, h)))) + rSplit * 0.95) / rSplit;
    main.flare = (arc) => {
      if (arc >= neckEnd) {
        const t = smoothstep(neckEnd + rSplit * 4, neckEnd, arc);
        return [1 + (wide - 1) * t, 1 - 0.1 * t];
      }
      const u = smoothstep(neckEnd, neckEnd - rNeck * 0.7, arc);
      return [wide * (1 - 0.35 * u), 0.9 * (1 - 0.65 * u)];
    };
  }
  // The main tube: from the snout's end of the neck back to the tail's tip.
  const mainFrom = fan ? neckEnd - rNeck * 0.7 : H * 0.55;
  const step = Math.min(def.girth * 0.28, def.length / 260);
  for (let s = mainFrom; ; s += step) {
    const a = Math.min(s, def.length);
    main.points.push([0, serpentRadius(def, a) * (main.flare?.(a)[1] ?? 1) * BELLY, S - a]);
    main.arcs.push(a);
    if (a >= def.length) break;
  }
  main.stops = fan ? [...neckStops, ...bodyStops] : [['head', H * 0.5], ...neckStops, ...bodyStops];
  if (!fan) main.hood = { L: 'hood.L', R: 'hood.R' };
  paths.push(main);

  // A fan's necks: each from inside the shared neck's end out to its head.
  if (fan) {
    for (const h of heads) {
      const hid = headIds(def, h);
      const a = (h.angle * Math.PI) / 180;
      const dir: P3 = [Math.sin(a), 0, Math.cos(a)];
      const base: P3 = [fanBase(def, h), 0, S - neckEnd];
      // Slim where it starts inside the shared neck, so its end stays hidden there; its own width by the split.
      const slim = (arc: number) => 0.55 + 0.45 * smoothstep(neckEnd + rNeck * 1.5, neckEnd - rNeck * 0.5, arc);
      const p: Path = { points: [], arcs: [], stops: [], tip: false, flare: (arc) => [slim(arc), slim(arc)] };
      const fanStep = fan.length / fan.segments;
      // Arcs run back from this head's snout, like the main chain's.
      for (let d = -rNeck * 1.5; ; d += step) {
        const dd = Math.min(d, fan.length + H * 0.45);
        const arc = neckEnd - dd;
        p.points.push([base[0] + dir[0] * dd, serpentRadius(def, Math.max(arc, H)) * BELLY, base[2] + dir[2] * dd]);
        p.arcs.push(arc);
        if (dd >= fan.length + H * 0.45) break;
      }
      p.points.reverse();
      p.arcs.reverse();
      p.stops = [[hid.head, H * 0.5], ...hid.neck.map((id, j) => [id, neckEnd - (j + 0.5) * fanStep] as const).reverse(), [`neck${def.neck}`, neckEnd + neckStep * 0.5]];
      paths.push(p);
    }
  }

  const position: number[] = [];
  const index: number[] = [];
  const scales: number[] = [];
  const marks: number[] = [];
  const regions: number[] = [];
  const dense: number[][] = [];
  const rows = Math.round(23 * Math.max(1, def.girth / 0.03) ** 0.25);

  const weightsOf = (stops: Path['stops'], s: number): Array<[string, number]> => tent(s, stops) as Array<[string, number]>;

  for (const path of paths) {
    const start = position.length / 3;
    const n = path.points.length;
    for (let i = 0; i < n; i++) {
      const c = path.points[i]!;
      const arc = path.arcs[i]!;
      // The direction along the path (towards the snout) and the ring's axes.
      const prev = path.points[Math.max(0, i - 1)]!;
      const next = path.points[Math.min(n - 1, i + 1)]!;
      let f: P3 = [prev[0] - next[0], prev[1] - next[1], prev[2] - next[2]];
      const fl = Math.hypot(...f) || 1;
      f = [f[0] / fl, f[1] / fl, f[2] / fl];
      const side: P3 = [f[2], 0, -f[0]];
      const sl = Math.hypot(...side) || 1;
      const sx: P3 = [side[0] / sl, 0, side[2] / sl];
      const r = serpentRadius(def, Math.max(arc, H * 0.5));
      const [wide, deep] = path.flare?.(arc) ?? [1, 1];
      // The hood: spread and flattened just behind the head.
      const hu = (arc - H) / def.hood.length;
      const bump = hoodBump(hu);
      const a = r * (1 + (def.hood.width - 1) * bump) * wide;
      const b = r * (0.92 - 0.42 * bump) * deep;
      const w = weightsOf(path.stops, arc);
      for (let k = 0; k < AROUND; k++) {
        const theta = (k / AROUND) * Math.PI * 2;
        const [x, y] = section(theta, a, b);
        position.push(c[0] + sx[0] * x, c[1] + y, c[2] + sx[2] * x);
        // Where it is for the scales: along (in scales' lengths), round (in rows), how far the belly.
        const belly = smoothstep(-0.55, -0.85, Math.sin(theta));
        scales.push(arc / ((2 * Math.PI * def.girth) / rows) / 1.05, (k / AROUND) * rows, belly);
        // Where it lies on the hood's back, for its drawn mark (the spectacles): along it, across it, how much.
        marks.push(hu, x / a, bump > 0 ? smoothstep(0.1, 0.4, Math.sin(theta)) : 0);
        // The hood's sides beyond the neck are carried by the hood's bones.
        const out = path.hood ? smoothstep(r * 1.05, r * 1.7, Math.abs(x)) * (bump > 0 ? 1 : 0) : 0;
        const ws: Array<[string, number]> = w.map(([id, v]) => [id, v * (1 - out)]);
        if (out > 0) ws.push([x >= 0 ? path.hood!.L : path.hood!.R, out]);
        dense.push(denseRow(ws, boneIndex, nb));
        // Regions.
        const reg = new Array<number>(REGIONS).fill(0);
        reg[0] = belly;
        // The dark band across the throat, under the hood's back half.
        reg[2] = belly * smoothstep(0.45, 0.6, hu) * (1 - smoothstep(1.15, 1.35, hu));
        reg[4] = smoothstep(def.length * 0.86, def.length, arc);
        // Faint bands across the back, every few scales (a look may use them).
        reg[6] = (1 - belly) * (0.5 + 0.5 * Math.cos((arc / (def.girth * 2.6)) * Math.PI * 2)) * smoothstep(def.length * 0.2, def.length * 0.35, arc);
        regions.push(...reg);
      }
    }
    // The rings joined.
    for (let i = 0; i < n - 1; i++)
      for (let k = 0; k < AROUND; k++) {
        const a = start + i * AROUND + k;
        const b = start + i * AROUND + ((k + 1) % AROUND);
        const c = a + AROUND;
        const d = b + AROUND;
        index.push(a, c, b, b, c, d);
      }
    // The ends closed: the tail's tip to a point; an end inside another part, flat.
    const capAt = (ring: number, toward: 1 | -1) => {
      const centre = path.points[ring]!;
      const arc = path.arcs[ring]!;
      const v = position.length / 3;
      const f = path.points[Math.min(n - 1, Math.max(0, ring + toward))]!;
      const out: P3 = [centre[0] - (f[0] - centre[0]) * 0.6, centre[1] - (f[1] - centre[1]) * 0.6, centre[2] - (f[2] - centre[2]) * 0.6];
      position.push(...(path.tip && toward === -1 ? out : centre));
      scales.push(arc / ((2 * Math.PI * def.girth) / rows) / 1.05, 0, 0);
      marks.push(0, 0, 0);
      dense.push(denseRow(weightsOf(path.stops, arc), boneIndex, nb));
      const reg = new Array<number>(REGIONS).fill(0);
      reg[4] = smoothstep(def.length * 0.86, def.length, arc);
      regions.push(...reg);
      for (let k = 0; k < AROUND; k++) {
        const a = start + ring * AROUND + k;
        const b = start + ring * AROUND + ((k + 1) % AROUND);
        if (toward === -1) index.push(a, v, b);
        else index.push(a, b, v);
      }
    };
    capAt(n - 1, -1);
    capAt(0, 1);
  }

  // The heads: one mesh, copied onto every head, the jaw below the mouth's line.
  const headSdf = serpentHeadSdf(H, rNeck);
  const c = cell ?? H / 42;
  const geo = meshSdf(headSdf, { min: [-0.6 * H, -0.5 * H, -0.62 * H], max: [0.6 * H, 0.45 * H, 1.15 * H], cell: c, project: 3, solid: true, reach: 2.2 });
  const hp = geo.getAttribute('position').array as Float32Array;
  const hi = geo.getIndex()!.array as Uint32Array;
  geo.dispose();
  const eyes: SerpentData['eyes'] = [];
  const tongues: SerpentData['parts'] = [];
  const tongue = forkedTongue(H);
  for (const h of heads) {
    const hid = headIds(def, h);
    const bone = byId.get(hid.head)!;
    const a = (h.angle * Math.PI) / 180;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // Raised a little, so the chin rests where the neck's belly does.
    const lift = 0.05 * H;
    const place = (p: P3): P3 => [bone.head[0] + p[0] * ca + p[2] * sa, bone.head[1] + p[1] + lift, bone.head[2] - p[0] * sa + p[2] * ca];
    const neckBone = fan ? hid.neck[hid.neck.length - 1]! : neckBoneAt(def, H + 0.001);
    const start = position.length / 3;
    for (let v = 0; v < hp.length / 3; v++) {
      const p: P3 = [hp[v * 3]!, hp[v * 3 + 1]!, hp[v * 3 + 2]!];
      position.push(...place(p));
      const [x, y, z] = p;
      const jaw = smoothstep(-0.06 * H, -0.11 * H, y) * smoothstep(0.02 * H, 0.2 * H, z);
      const neck = smoothstep(0.05 * H, -0.35 * H, z);
      dense.push(
        denseRow(
          [
            [hid.head, (1 - jaw) * (1 - neck)],
            [hid.jaw, jaw * (1 - neck)],
            [neckBone, neck],
          ],
          boneIndex,
          nb,
        ),
      );
      // The head's shields: larger plates, square to it.
      const belly = smoothstep(-0.1 * H, -0.2 * H, y) * smoothstep(-0.1 * H, 0.15 * H, z);
      scales.push(z / (0.2 * H), x / (0.2 * H), belly);
      marks.push(0, 0, 0);
      const reg = new Array<number>(REGIONS).fill(0);
      reg[0] = belly;
      reg[3] = smoothstep(0.02 * H, 0.14 * H, y) * smoothstep(-0.1 * H, 0.2 * H, z);
      // In the mouth's line: its lips' inside.
      reg[5] = (1 - smoothstep(0.004 * H, 0.03 * H, Math.abs(y + 0.085 * H))) * smoothstep(0.15 * H, 0.3 * H, z) * (1 - smoothstep(0.3 * H, 0.37 * H, Math.abs(x)));
      regions.push(...reg);
    }
    for (let t = 0; t < hi.length; t++) index.push(start + hi[t]!);
    for (const s of [1, -1]) {
      const e = serpentEye(H);
      eyes.push({ centre: place([e.centre[0] * s, e.centre[1], e.centre[2]]), radius: e.radius, bone: hid.head });
    }
    // Its tongue, carried by its tongue's bone alone.
    const tp: number[] = [];
    const tn: number[] = [];
    for (let v = 0; v < tongue.position.length / 3; v++) {
      tp.push(...place([tongue.position[v * 3]!, tongue.position[v * 3 + 1]!, tongue.position[v * 3 + 2]!]));
      const q = place([tongue.normal[v * 3]!, tongue.normal[v * 3 + 1]!, tongue.normal[v * 3 + 2]!]);
      const o = place([0, 0, 0]);
      tn.push(q[0] - o[0], q[1] - o[1], q[2] - o[2]);
    }
    const tc = tp.length / 3;
    const ti = boneIndex.get(hid.tongue)!;
    tongues.push({
      kind: 'tongue',
      position: new Float32Array(tp),
      normal: new Float32Array(tn),
      index: new Uint32Array(tongue.index),
      skinIndex: new Uint16Array(tc * 4).map((_, i) => (i % 4 === 0 ? ti : 0)),
      skinWeight: new Float32Array(tc * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)),
    });
  }

  const count = position.length / 3;
  const flat = new Float32Array(count * nb);
  dense.forEach((row, v) => flat.set(row, v * nb));
  const pos = new Float32Array(position);
  const idx = new Uint32Array(index);
  return {
    species: def.id,
    body: { position: pos, normal: smoothNormals(pos, idx), index: idx, ...topFour(flat, nb, count), regions: new Float32Array(regions), scales: new Float32Array(scales), marks: new Float32Array(marks) },
    parts: tongues,
    eyes,
    strands: {},
  };
}

function denseRow(ws: ReadonlyArray<readonly [string, number]>, boneIndex: ReadonlyMap<string, number>, nb: number): number[] {
  const row = new Array<number>(nb).fill(0);
  let total = 0;
  for (const [id, w] of ws) {
    const i = boneIndex.get(id);
    if (i === undefined) throw new Error(`The serpent has no bone ${id}`);
    row[i]! += w;
    total += w;
  }
  if (total > 0) for (let i = 0; i < nb; i++) row[i]! /= total;
  return row;
}

/** Smooth vertex normals from the faces around each vertex. */
function smoothNormals(p: Float32Array, index: Uint32Array): Float32Array {
  const n = new Float32Array(p.length);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t]! * 3;
    const b = index[t + 1]! * 3;
    const c = index[t + 2]! * 3;
    const ux = p[b]! - p[a]!;
    const uy = p[b + 1]! - p[a + 1]!;
    const uz = p[b + 2]! - p[a + 2]!;
    const vx = p[c]! - p[a]!;
    const vy = p[c + 1]! - p[a + 1]!;
    const vz = p[c + 2]! - p[a + 2]!;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    for (const v of [a, b, c]) {
      n[v]! += nx;
      n[v + 1]! += ny;
      n[v + 2]! += nz;
    }
  }
  for (let v = 0; v < n.length; v += 3) {
    const l = Math.hypot(n[v]!, n[v + 1]!, n[v + 2]!) || 1;
    n[v]! /= l;
    n[v + 1]! /= l;
    n[v + 2]! /= l;
  }
  return n;
}
