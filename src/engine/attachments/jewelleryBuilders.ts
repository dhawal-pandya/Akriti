import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Matrix4,
  Shape,
  SphereGeometry,
  Vector3,
  type Group,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { earFit, ringFit, ringNormal, ringPoint, type RingFit } from '../../data/assets/ringFits';
import { faceFit, facePoint } from '../../data/assets/faceFits';
import { garlandPath } from '../../data/assets/garlandFits';
import { torsoFit, torsoNormal, torsoPoint, torsoTop } from '../../data/assets/torsoFits';
import { ASSET_MATERIALS as M, DEG, group, part, spaced, taperedTube, tube } from './assetKit';

/**
 * Jewellery (Roadmap 2, Phase 11), drawn in code and fitted to the wearer:
 * pieces that close round a limb follow that body's measured ring
 * (`ringFits.ts`), earrings hang from its measured ear lobes, and the layered
 * haar follows the draped garland paths. Each piece is built in its joint's
 * frame for the LEFT side; on the right it is drawn mirrored (`sided`).
 *
 * Gold parts use the shared `gold` material, so a piece can be worn in
 * silver by swapping that one material.
 */

type P3 = [number, number, number];
const v = (p: P3) => new Vector3(...p);

/**
 * A band round a ring: the closed cross-section `profile` ([out from the
 * skin, along the bone], metres, counter-clockwise for outward faces) swept
 * round every angle.
 */
export function bandGeometry(fit: RingFit, profile: [number, number][], samples = 72): BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < samples; i++) for (const [out, along] of profile) pos.push(...ringPoint(fit, (i * 360) / samples, out, along));
  const n = profile.length;
  const index: number[] = [];
  for (let i = 0; i < samples; i++) {
    const i2 = (i + 1) % samples;
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n;
      const a = i * n + k;
      const b = i2 * n + k;
      const c = i2 * n + k2;
      const d = i * n + k2;
      index.push(a, b, d, b, c, d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A flat band `width` wide and `thick` deep, `lift` off the skin, centred `along` the bone. */
const flatBand = (fit: RingFit, width: number, thick: number, lift: number, along = 0) =>
  bandGeometry(fit, [
    [lift, along - width / 2],
    [lift + thick, along - width / 2],
    [lift + thick, along + width / 2],
    [lift, along + width / 2],
  ]);

/** A round wire following the ring (a bangle, a rim). */
function wire(fit: RingFit, radius: number, lift: number, along: number, material: Material, samples = 72) {
  const points = Array.from({ length: samples }, (_, i) => ringPoint(fit, (i * 360) / samples, lift + radius, along));
  return tube(points, radius, material, true, samples, 6);
}

/** Spheres merged into one mesh (one draw call for a strand of pearls). */
export function beads(points: Vector3[], radius: number, material: Material, detail: [number, number] = [6, 4]) {
  const base = new SphereGeometry(radius, ...detail);
  const g = mergeGeometries(points.map((p) => base.clone().translate(p.x, p.y, p.z)));
  base.dispose();
  return part(g, material);
}

/** Points round a ring every `step` degrees, `lift` off the skin, `along` the bone. */
const round = (fit: RingFit, step: number, lift: number, along: number, from = 0, to = 360) => {
  const out: Vector3[] = [];
  for (let a = from; a < to - 1e-6; a += step) out.push(v(ringPoint(fit, a, lift, along)));
  return out;
};

/** Sets an object on a surface: its +Z along `normal`, its +Y towards `up`. */
export function seat<T extends { matrix: Matrix4; matrixAutoUpdate: boolean; position: Vector3; quaternion: { setFromRotationMatrix(m: Matrix4): unknown } }>(o: T, at: P3, normal: P3, up: P3): T {
  const z = v(normal).normalize();
  const x = v(up).cross(z).normalize();
  const y = z.clone().cross(x);
  o.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
  o.position.set(...at);
  return o;
}

/** A leaf-shaped plate (a keyura's crest), pointing +Y, facing +Z. */
export function leafPlate(length: number, width: number, depth: number) {
  const s = new Shape();
  s.moveTo(0, -length * 0.35);
  s.bezierCurveTo(width * 0.6, -length * 0.3, width * 0.55, length * 0.25, 0, length * 0.65);
  s.bezierCurveTo(-width * 0.55, length * 0.25, -width * 0.6, -length * 0.3, 0, -length * 0.35);
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.5, bevelSize: depth * 0.6, bevelSegments: 2, curveSegments: 16 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/**
 * A paisley scroll (*kalka*), as on the crowns of Bengal's Durga images: a
 * round bulb at its base and a tail that tapers and curls over to one side
 * (`curl` radians, positive to its right), a plate with raised gold work on
 * its face: a rim inside the edge, a spiral in the bulb, a row of beads round
 * the rim and a set stone in the bulb. Built in its own plane (x right, y
 * along the scroll from the bulb, z out of its face), the bulb's centre at
 * the origin.
 */
export function paisley(length: number, curl: number, stone = M.ruby, detail = 1): Group {
  // `detail` below 1 (scenery seen from metres away): fewer points along it, thinner wire tubes, no beads round the rim.
  const bulb = length * 0.36;
  const N = Math.max(12, Math.round(36 * detail));
  const L = length - bulb;
  const spine: [number, number][] = [];
  const normal: [number, number][] = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    // Turning faster toward the tip, so the tail hooks over.
    const a = curl * u ** 1.8;
    spine.push([x, y]);
    normal.push([Math.cos(a), -Math.sin(a)]);
    x += (Math.sin(a) * L) / N;
    y += (Math.cos(a) * L) / N;
  }
  /** The outline at `inset` of the bulb's radius in from the edge. */
  const outline = (inset: number): [number, number][] => {
    const w = (u: number) => bulb * (1 - inset) * (1 - u) ** 1.25;
    const right = spine.map(([sx, sy], i) => [sx + normal[i]![0] * w(i / N), sy + normal[i]![1] * w(i / N)] as [number, number]);
    const left = spine.map(([sx, sy], i) => [sx - normal[i]![0] * w(i / N), sy - normal[i]![1] * w(i / N)] as [number, number]).reverse();
    const r = bulb * (1 - inset);
    const capN = Math.max(8, Math.round(16 * detail));
    const cap = Array.from({ length: capN + 1 }, (_, k) => {
      const t = Math.PI + (k / capN) * Math.PI;
      return [Math.cos(t) * r, Math.sin(t) * r] as [number, number];
    });
    return [...right, ...left.slice(1), ...cap.slice(1, -1)];
  };
  const edge = outline(0);
  const shape = new Shape();
  shape.moveTo(...edge[0]!);
  for (const q of edge.slice(1)) shape.lineTo(...q);
  shape.closePath();
  const depth = Math.max(0.0025, length * 0.018);
  const plate = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: depth * 0.4, bevelSize: depth * 0.5, bevelSegments: detail < 1 ? 1 : 2, curveSegments: 8 });
  plate.translate(0, 0, -depth / 2);
  const face = depth * 0.5 + 0.0008;
  const on = (pts: [number, number][], z = face): P3[] => pts.map(([px, py]) => [px, py, z]);
  const wire = length * 0.022;
  const rim = outline(0.16);
  const spiralN = Math.max(16, Math.round(40 * detail));
  const spiral = Array.from({ length: spiralN }, (_, k) => {
    const t = (k / (spiralN - 1)) * Math.PI * 2.6;
    const r = bulb * 0.62 * (1 - t / (Math.PI * 3));
    return [Math.sin(t) * r * Math.sign(curl || 1), Math.cos(t) * r] as [number, number];
  });
  const radial = detail < 1 ? 4 : 5;
  const g = group(part(plate, M.gold), tube([...on(rim), on(rim)[0]!], wire, M.gold, false, Math.round(120 * detail), radial), tube(on(spiral), wire * 0.85, M.gold, false, Math.round(60 * detail), radial));
  // Beads round the rim, and a stone in the bulb ringed with pearls.
  if (detail >= 1) {
    const beadsAt: Vector3[] = [];
    const step = Math.max(1, Math.round(rim.length / 26));
    for (let i = 0; i < rim.length; i += step) {
      const [px, py] = rim[i]!;
      const [ex, ey] = edge[Math.min(edge.length - 1, i)]!;
      beadsAt.push(new Vector3((px + ex) / 2, (py + ey) / 2, face + wire * 0.4));
    }
    g.add(beads(beadsAt, wire * 0.75, M.gold));
  }
  g.add(part(new SphereGeometry(bulb * 0.2, detail < 1 ? 10 : 14, detail < 1 ? 7 : 10), stone, [0, 0, face + bulb * 0.06], [0, 0, 0], [1, 1, 0.55]));
  const ring: Vector3[] = [];
  for (let k = 0; k < 8; k++) ring.push(new Vector3(Math.sin((k / 8) * Math.PI * 2) * bulb * 0.3, Math.cos((k / 8) * Math.PI * 2) * bulb * 0.3, face + wire * 0.5));
  g.add(beads(ring, bulb * 0.065, M.pearl));
  return g;
}

/** A plate built in its own plane, seated at `at`, its scroll running along `along`, its face to `out`. */
export function scrollAt(plate: Group, at: P3, along: P3, out: P3): Group {
  const y = new Vector3(...along).normalize();
  const z = new Vector3(...out);
  z.addScaledVector(y, -z.dot(y)).normalize();
  return seat(plate, at, z.toArray() as P3, y.toArray() as P3);
}

/** A crest on a ring: a leaf plate with a set stone and a pearl at its tip, standing `towards` the joint. */
function crest(fit: RingFit, angle: number, along: number, lift: number, size: number, stone: Material) {
  const up = fit.axis.map((x) => -x) as P3;
  const at = ringPoint(fit, angle, lift, along);
  const n = ringNormal(fit, angle);
  const g = group(
    part(leafPlate(size, size * 0.72, 0.003), M.gold),
    part(new SphereGeometry(size * 0.16, 12, 8), stone, [0, size * 0.05, 0.004]),
    part(new SphereGeometry(size * 0.08, 10, 6), M.pearl, [0, size * 0.62, 0.002]),
    part(new SphereGeometry(size * 0.07, 10, 6), M.gold, [0, -size * 0.3, 0.003]),
  );
  return seat(g, at, n, up);
}

/** Keyura: a broad armlet below the deltoid, beaded at both edges, its crest on the outside of the arm. */
function keyura(body: string | undefined): Group {
  const fit = ringFit(body, 'upperArm');
  // The outside of the arm: up in the T-pose (the station's 270°).
  return group(
    part(flatBand(fit, 0.02, 0.0022, 0.003), M.gold),
    wire(fit, 0.0018, 0.0035, -0.0105, M.gold),
    wire(fit, 0.0018, 0.0035, 0.0105, M.gold),
    beads(round(fit, 15, 0.0058, 0), 0.0016, M.gold),
    crest(fit, 270, -0.006, 0.006, 0.05, M.ruby),
  );
}

/** Kankana: three bangles at the wrist, the middle one set with stones. */
function kankana(body: string | undefined): Group {
  const fit = ringFit(body, 'wrist');
  return group(
    wire(fit, 0.0026, 0.004, -0.013, M.gold),
    part(flatBand(fit, 0.008, 0.0026, 0.004), M.gold),
    beads(round(fit, 30, 0.0072, 0), 0.0022, M.ruby, [8, 6]),
    wire(fit, 0.0026, 0.004, 0.011, M.gold),
  );
}

/** Nupura: a heavy anklet with a fringe of little bells hanging towards the foot. */
function nupura(body: string | undefined): Group {
  const fit = ringFit(body, 'ankle');
  const bells = round(fit, 20, 0.0075, 0.013);
  return group(
    wire(fit, 0.0045, 0.004, -0.004, M.gold, 96),
    wire(fit, 0.0018, 0.005, 0.006, M.gold),
    beads(bells, 0.0042, M.gold, [8, 6]),
    // The bells' mouths, dark slits under each.
    beads(round(fit, 20, 0.0078, 0.0168), 0.0016, M.dark, [6, 4]),
  );
}

/** Udarabandha: the thin band across the belly above the navel, clasped at the front with a flower. */
function udarabandha(body: string | undefined): Group {
  const fit = ringFit(body, 'waist');
  const n = ringNormal(fit, 0);
  const at = ringPoint(fit, 0, 0.006, 0);
  const flower = group(part(new CylinderGeometry(0.014, 0.014, 0.004, 20), M.gold, [0, 0, 0], [90 * DEG, 0, 0]), part(new SphereGeometry(0.006, 12, 8), M.ruby, [0, 0, 0.003]));
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    flower.add(part(new SphereGeometry(0.0032, 8, 6), M.pearl, [Math.cos(a) * 0.0115, Math.sin(a) * 0.0115, 0.002]));
  }
  return group(
    part(flatBand(fit, 0.011, 0.002, 0.0025), M.gold),
    wire(fit, 0.0012, 0.003, -0.0058, M.gold),
    wire(fit, 0.0012, 0.003, 0.0058, M.gold),
    seat(flower, at, n, fit.axis),
  );
}

/** Kantha: a gold choker with a fringe of drops at the front and a pendant set with an emerald. */
function kantha(body: string | undefined): Group {
  const fit = ringFit(body, 'neck');
  const g = group(part(flatBand(fit, 0.013, 0.0025, 0.003), M.gold), wire(fit, 0.0016, 0.0035, -0.0068, M.gold), wire(fit, 0.0016, 0.0035, 0.0068, M.gold));
  const drops: Vector3[] = [];
  for (let a = -84; a <= 84; a += 12) {
    if (Math.abs(a) < 6) continue;
    drops.push(v(ringPoint(fit, a, 0.0045, -0.0105)));
  }
  g.add(beads(drops, 0.0028, M.gold));
  const at = ringPoint(fit, 0, 0.005, -0.016);
  g.add(seat(group(part(leafPlate(0.026, 0.02, 0.0025), M.gold, [0, 0, 0], [0, 0, Math.PI]), part(new SphereGeometry(0.0055, 12, 8), M.emerald, [0, -0.004, 0.003])), at, ringNormal(fit, 0), fit.axis));
  return g;
}

/** Sarpa-valaya: a snake coiled twice round the wrist, its head raised on the back of the arm. */
function sarpaValaya(body: string | undefined): Group {
  const fit = ringFit(body, 'wrist');
  const turns = 1.8;
  const N = 60;
  const points: P3[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    points.push(ringPoint(fit, 200 + u * turns * 360, 0.0055, -0.034 + u * 0.034));
  }
  const g = group(taperedTube(points.slice().reverse(), 0.0042, 0.25, M.serpent, 120, 8));
  // The head rises off the coil and looks along the arm.
  const end = points[N]!;
  const n = ringNormal(fit, 200 + turns * 360);
  const head = group(
    part(new SphereGeometry(0.0062, 12, 8), M.serpent, [0, 0, 0], [0, 0, 0], [1, 1.5, 0.75]),
    // The hood.
    part(new SphereGeometry(0.011, 14, 8), M.serpent, [0, -0.006, -0.001], [0, 0, 0], [1, 1.25, 0.22]),
    part(new SphereGeometry(0.0013, 6, 4), M.ruby, [0.0035, 0.004, 0.003]),
    part(new SphereGeometry(0.0013, 6, 4), M.ruby, [-0.0035, 0.004, 0.003]),
  );
  g.add(seat(head, [end[0] + n[0] * 0.008, end[1] + n[1] * 0.008, end[2] + n[2] * 0.008], n, fit.axis));
  return g;
}

/**
 * Makara-kundala: an earring in the shape of a makara, the river creature,
 * hanging from each lobe — its snout curled up, its tail down, a pearl drop.
 */
function makaraKundala(body: string | undefined): Group {
  const ears = earFit(body);
  const g = group();
  for (const [s, lobe] of [
    [1, ears.L],
    [-1, ears.R],
  ] as const) {
    const at = (dx: number, dy: number, dz: number): P3 => [lobe[0] + s * (0.004 + dx), lobe[1] + dy, lobe[2] + dz];
    g.add(part(new SphereGeometry(0.0042, 10, 8), M.gold, at(0, 0, 0)));
    // Body: from the snout (up, forward) down round the belly to the tail curl.
    g.add(taperedTube([at(0.001, -0.004, 0.012), at(0.003, -0.012, 0.014), at(0.004, -0.024, 0.008), at(0.003, -0.032, -0.002), at(0.002, -0.034, -0.012), at(0.001, -0.027, -0.017)], 0.0055, 0.35, M.gold, 32, 8));
    g.add(taperedTube([at(0.001, -0.004, 0.012), at(0.001, 0.003, 0.018), at(0.001, 0.007, 0.014)], 0.003, 0.5, M.gold, 12, 6));
    g.add(part(new SphereGeometry(0.0022, 8, 6), M.ruby, at(0.0055, -0.009, 0.012)));
    g.add(part(new SphereGeometry(0.0034, 10, 8), M.pearl, at(0.002, -0.041, -0.002)));
  }
  return g;
}

/**
 * Kalka jhumka: the earrings of Bengal's Durga images, a paisley scroll hanging
 * from the lobe, curling out, a gold bell under it fringed with pearls.
 */
function kalkaJhumka(body: string | undefined): Group {
  const ears = earFit(body);
  const g = group();
  for (const [s, lobe] of [
    [1, ears.L],
    [-1, ears.R],
  ] as const) {
    const at = (dx: number, dy: number, dz: number): P3 => [lobe[0] + s * (0.006 + dx), lobe[1] + dy, lobe[2] + dz];
    g.add(part(new SphereGeometry(0.0045, 10, 8), M.gold, at(0, 0, 0)));
    g.add(scrollAt(paisley(0.062, s * 1.9, M.ruby), at(0.002, -0.028, 0.002), [0, -1, 0.1], [s, 0, 0.35]));
    // The bell: an open cup, its mouth down, a pearl at each of its scallops.
    const bell = at(0.002, -0.064, 0.002);
    g.add(part(new SphereGeometry(0.011, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.gold, bell, [0, 0, 0], [1, 1.1, 1]));
    const fringe: Vector3[] = [];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      fringe.push(new Vector3(bell[0] + Math.sin(a) * 0.011, bell[1] - 0.003, bell[2] + Math.cos(a) * 0.011));
    }
    g.add(beads(fringe, 0.0022, M.pearl));
  }
  return g;
}

/**
 * Nath: the Bengali nose ring, a large thin hoop through the left nostril
 * hanging past the lips, strung with pearls and a ruby, and a gold chain from
 * it back to the hair above the left ear (Durga's, at Ekdalia Evergreen).
 */
function nath(body: string | undefined): Group {
  const f = faceFit(body);
  const ears = earFit(body);
  // The nostril's wing, a little left of the middle just above the nose's base.
  const top = facePoint(f, f.profile.noseBase + 5, 11, 0.003);
  const r = 0.016;
  // The hoop hangs from the nostril in a plane facing forward and out to the left.
  const across = new Vector3(0.45, 0, -0.9).normalize();
  const down = new Vector3(0, -1, 0);
  const centre = new Vector3(...top).addScaledVector(down, r);
  const hoop: P3[] = Array.from({ length: 48 }, (_, k) => {
    const a = (k / 48) * Math.PI * 2;
    return centre.clone().addScaledVector(across, Math.sin(a) * r).addScaledVector(down, -Math.cos(a) * r).toArray() as P3;
  });
  const g = group(tube([...hoop, hoop[0]!], 0.0009, M.gold, false, 96, 5));
  // Pearls on the lower half of the hoop, a ruby at its foot.
  const pearls = hoop.filter((_, k) => k >= 16 && k <= 32 && k % 2 === 0 && k !== 24).map((p) => new Vector3(...p));
  g.add(beads(pearls, 0.0019, M.pearl));
  g.add(part(new SphereGeometry(0.0034, 12, 8), M.ruby, hoop[24]!));
  // The chain: from the hoop's outer side, sagging, to the hair above the left ear.
  const from = new Vector3(...hoop[12]!);
  const to = new Vector3(ears.L[0] + 0.006, ears.L[1] + 0.035, ears.L[2] + 0.004);
  const links: Vector3[] = [];
  const n = Math.round(from.distanceTo(to) / 0.0035);
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const p = from.clone().lerp(to, t);
    p.y -= Math.sin(Math.PI * t) * 0.018;
    // Kept off the cheek: out along the face's side.
    p.x += Math.sin(Math.PI * t) * 0.008;
    links.push(p);
  }
  g.add(beads(links, 0.0011, M.gold));
  g.add(part(new SphereGeometry(0.004, 10, 8), M.gold, to.toArray() as P3));
  return g;
}

/**
 * Layered haar: three strands on the garland paths of the wearer — a strand of
 * pearls at the collarbones, a gold chain of beads on the chest with an
 * emerald pendant, and a long pearl strand to the belly with a ruby drop.
 */
function haarLayered(body: string | undefined): Group {
  return haarFromLoops(garlandPath(body, 'necklace'), garlandPath(body, 'rudraksha'), garlandPath(body, 'flowers'));
}

/**
 * The layered haar drawn on its three strands' loops: at rest on the garland
 * paths, or as the drape engine settles them over the body and its clothes
 * (softParts.ts), so the long strand lies on a blouse and never through it.
 */
export function haarFromLoops(upper: P3[], middle: P3[], long: P3[]): Group {
  const at = (loop: P3[], spacing: number) => spaced(loop, spacing, true).map((p) => p.at);
  const lowest = (loop: P3[]) => loop.slice(Math.floor(loop.length * 0.3), Math.ceil(loop.length * 0.7)).reduce((a, b) => (b[1] < a[1] ? b : a));
  const g = group(beads(at(upper, 0.0072), 0.0034, M.pearl), tube(middle, 0.0018, M.gold, true, 160), beads(at(middle, 0.016), 0.0042, M.gold), beads(at(long, 0.008), 0.0036, M.pearl));
  const m = lowest(middle);
  g.add(part(new CylinderGeometry(0.014, 0.014, 0.005, 20), M.gold, [m[0], m[1] - 0.014, m[2] + 0.003], [90 * DEG, 0, 0]));
  g.add(part(new SphereGeometry(0.0075, 12, 8), M.emerald, [m[0], m[1] - 0.014, m[2] + 0.007]));
  const l = lowest(long);
  g.add(part(new SphereGeometry(0.0065, 12, 8), M.ruby, [l[0], l[1] - 0.009, l[2] + 0.003], [0, 0, 0], [1, 1.4, 1]));
  return g;
}

/**
 * Yajnopavita: the sacred thread of three cotton strands, over the left
 * shoulder and under the right arm to the right hip, knotted on the chest.
 */
function yajnopavita(body: string | undefined): Group {
  const fit = ringFit(body, 'sash');
  const g = group();
  for (const along of [-0.0028, 0, 0.0028]) g.add(wire(fit, 0.0011, 0.0016, along, M.thread, 144));
  // The knot (brahma-granthi) on the chest, below the left collarbone.
  g.add(part(new SphereGeometry(0.0042, 10, 8), M.thread, ringPoint(fit, 32, 0.004, 0), [0, 0, 0], [1.3, 1, 1]));
  return g;
}

/**
 * Tunira: a quiver on the back, from behind the right shoulder to the left
 * hip, full of arrows whose fletchings stand over the shoulder; its strap
 * runs from the right shoulder across the chest to the left hip.
 */
function tunira(body: string | undefined): Group {
  const fit = ringFit(body, 'sash');
  // Built on the left-shoulder ring, then mirrored: the right shoulder's.
  const g = group(part(flatBand(fit, 0.026, 0.0028, 0.0035), M.leather), wire(fit, 0.0012, 0.004, -0.0125, M.gold), wire(fit, 0.0012, 0.004, 0.0125, M.gold));
  const back = ringPoint(fit, 180, 0.058, 0);
  const n = ringNormal(fit, 180);
  // Up the quiver: towards the shoulder the ring rises to (its 90° side).
  const side = new Vector3(...fit.axis).cross(new Vector3(...fit.ref));
  const up: P3 = [side.x, side.y, side.z];
  const L = 0.6;
  const quiver = group(
    part(new CylinderGeometry(0.046, 0.038, L, 20, 1, true), M.leather, [0, 0, 0]),
    part(new CylinderGeometry(0.039, 0.039, 0.01, 20), M.leather, [0, -L / 2, 0]),
  );
  for (const y of [-L / 2 + 0.02, -0.12, 0.12, L / 2 - 0.012]) quiver.add(part(new CylinderGeometry(y > 0 ? 0.0475 : 0.042, y > 0 ? 0.0475 : 0.042, 0.016, 20, 1, true), M.gold, [0, y, 0]));
  // Arrows standing out of the mouth, fletchings uppermost.
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + 0.3;
    const r = k === 0 ? 0 : 0.024;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const top = L / 2 + 0.1 + (k % 3) * 0.012;
    quiver.add(part(new CylinderGeometry(0.0045, 0.0045, 0.3, 6), M.bamboo, [x, top - 0.15, z]));
    for (let f = 0; f < 3; f++) {
      const fl = part(new BoxGeometry(0.018, 0.075, 0.0012), M.cloth, [x, top - 0.045, z], [0, a + (f * 120 * Math.PI) / 180, 0]);
      fl.geometry.translate(0.009, 0, 0);
      quiver.add(fl);
    }
  }
  g.add(seat(quiver, [back[0] + up[0] * 0.07, back[1] + up[1] * 0.07, back[2] + up[2] * 0.07], n, up));
  // Mirror to the right shoulder.
  const mirrored = group(g);
  mirrored.scale.x = -1;
  return group(mirrored);
}

/**
 * The pandal asura's collar (Phase 14.5, after Ekdalia Evergreen's Mahisha,
 * 2017): a cape of gold paisley scrolls lying over the shoulders and the top
 * of the chest, in two rows round a beaded band at the base of the neck, and
 * swags of gold chain across the chest below it. Fitted to the measured torso
 * (chest mount, spine3's frame).
 */
function asuraCollar(body: string | undefined): Group {
  const fit = torsoFit(body);
  const top = torsoTop(fit);
  const g = group();
  /** A scroll lying on the skin at (depth below the top, azimuth), its tail running downhill. */
  const lay = (depth: number, az: number, length: number, curl: number, stone: typeof M.ruby) => {
    const y = top - depth;
    const at = torsoPoint(fit, y, az, 0.006 + length * 0.04);
    const below = torsoPoint(fit, y - 0.04, az, 0.006);
    const n = torsoNormal(fit, y, az);
    g.add(scrollAt(paisley(length, curl, stone), at, [below[0] - at[0], below[1] - at[1], below[2] - at[2]], n));
  };
  // The upper row round the neck, front and over the shoulders; the lower row over the chest, between them.
  // (Past the shoulders' fronts the measured torso turns into the arm, so the rows stop there.)
  for (let az = -72; az <= 72; az += 16) lay(0.03, az, 0.088, (az >= 0 ? 1 : -1) * 1.6, Math.abs(az) % 32 === 8 ? M.emerald : M.ruby);
  for (let az = -64; az <= 64; az += 16) lay(0.082, az, 0.074, (az >= 0 ? -1 : 1) * 1.8, M.emerald);
  // The beaded band at the base of the neck.
  const band: P3[] = [];
  for (let az = -180; az < 180; az += 6) band.push(torsoPoint(fit, top - 0.008, az, 0.007));
  g.add(tube(band, 0.0045, M.gold, true, 120, 6));
  g.add(beads(band.map((p) => v(p)), 0.004, M.pearl, [8, 6]));
  // Swags of chain across the chest, each lower than the last, hanging from under the lower row.
  for (const [sag, from] of [
    [0.15, 0.11],
    [0.185, 0.12],
    [0.22, 0.13],
  ] as const) {
    const swag: P3[] = [];
    for (let k = 0; k <= 24; k++) {
      const t = k / 24;
      const az = -75 + 150 * t;
      const d = from + (sag - from) * Math.sin(Math.PI * t);
      swag.push(torsoPoint(fit, top - d, az, 0.005));
    }
    g.add(beads(spaced(swag, 0.0075).map((p) => p.at), 0.0028, M.gold, [6, 4]));
  }
  return g;
}

/**
 * The long gold panel down the front of Bengal's Durga (Phase 14.5, after
 * Ekdalia Evergreen's, 2017): two great scrolls curling out under the bust,
 * a jewelled boss between them, and below it a column of scrolls over a
 * tapering gold plate, ending in a pearl fringe at the thighs. Hung from the
 * front of the waist (spine1's measured ring), standing off the saree.
 */
function kalkaPanel(body: string | undefined): Group {
  const fit = ringFit(body, 'waist');
  const at = ringPoint(fit, 0, 0.028, 0.03);
  const panel = group();
  // Built flat: x across, y up, z out from the body; the waist ring's front at the origin.
  for (const s of [1, -1]) panel.add(scrollAt(paisley(0.12, -s * 1.7, M.emerald), [s * 0.036, 0.008, 0.006], [s * 0.55, 1, 0], [0, 0, 1]));
  const boss = group(part(new CylinderGeometry(0.022, 0.022, 0.006, 24), M.gold, [0, 0, 0], [90 * DEG, 0, 0]), part(new SphereGeometry(0.0095, 14, 10), M.ruby, [0, 0, 0.004], [0, 0, 0], [1, 1, 0.6]));
  const pearls: Vector3[] = [];
  for (let k = 0; k < 12; k++) pearls.push(new Vector3(Math.cos((k / 12) * Math.PI * 2) * 0.017, Math.sin((k / 12) * Math.PI * 2) * 0.017, 0.004));
  boss.add(beads(pearls, 0.0032, M.pearl));
  boss.position.set(0, -0.03, 0.01);
  panel.add(boss);
  // The tapering plate behind the column, its point at the bottom.
  panel.add(part(leafPlate(0.36, 0.11, 0.003), M.gold, [0, -0.2, -0.004], [0, 0, Math.PI]));
  [
    [-0.085, 0.1, 1.3],
    [-0.17, 0.09, -1.3],
    [-0.25, 0.078, 1.3],
    [-0.32, 0.062, -1.3],
  ].forEach(([y, len, curl], k) => panel.add(scrollAt(paisley(len!, curl!, k % 2 ? M.ruby : M.emerald), [0, y!, 0.003], [0, -1, 0], [0, 0, 1])));
  for (const s of [1, -1]) {
    panel.add(scrollAt(paisley(0.055, s * 1.5), [s * 0.04, -0.14, 0.002], [s * 0.5, -1, 0], [0, 0, 1]));
    panel.add(scrollAt(paisley(0.048, s * 1.5), [s * 0.034, -0.23, 0.002], [s * 0.5, -1, 0], [0, 0, 1]));
  }
  const fringe: Vector3[] = [];
  for (let k = -4; k <= 4; k++) for (let j = 0; j < 3; j++) fringe.push(new Vector3(k * 0.007, -0.39 - j * 0.008 - (4 - Math.abs(k)) * 0.004, 0.002));
  panel.add(beads(fringe, 0.0028, M.pearl, [8, 6]));
  // Hung down the front, leaning out a little at the foot to clear the pleats.
  const up = new Vector3(...fit.axis).normalize();
  const out = new Vector3(...ringNormal(fit, 0)).addScaledVector(up, -new Vector3(...ringNormal(fit, 0)).dot(up)).normalize();
  const hang = up.clone().multiplyScalar(0.985).addScaledVector(out, -0.17).normalize();
  return group(seat(panel, at, out.clone().addScaledVector(hang, -out.dot(hang)).normalize().toArray() as P3, hang.toArray() as P3));
}

export const JEWELLERY_BUILDERS: Record<string, (bodyModelId: string | undefined) => Group> = {
  yajnopavita,
  tunira,
  keyura,
  kankana,
  nupura,
  udarabandha,
  kantha,
  'sarpa-valaya': sarpaValaya,
  'makara-kundala': makaraKundala,
  'kalka-jhumka': kalkaJhumka,
  nath,
  'haar-layered': haarLayered,
  'asura-collar': asuraCollar,
  'kalka-panel': kalkaPanel,
};
