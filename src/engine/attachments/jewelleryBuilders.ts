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
import { garlandPath } from '../../data/assets/garlandFits';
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
 * Layered haar: three strands on the garland paths of the wearer — a strand of
 * pearls at the collarbones, a gold chain of beads on the chest with an
 * emerald pendant, and a long pearl strand to the belly with a ruby drop.
 */
function haarLayered(body: string | undefined): Group {
  const upper = garlandPath(body, 'necklace');
  const middle = garlandPath(body, 'rudraksha');
  const long = garlandPath(body, 'flowers');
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
  'haar-layered': haarLayered,
};
