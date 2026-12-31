import { BufferAttribute, BufferGeometry, Group, Mesh, type Material } from 'three';
import { faceFit, facePoint, type FaceFit } from '../../data/assets/faceFits';
import { baseBodyId } from '../../data/assets/measuredFits';
import { skullFit, skullPoint, type SkullFit } from '../../data/assets/skullFits';
import { torsoFit, torsoNormal, torsoPoint, torsoTop, type TorsoFit } from '../../data/assets/torsoFits';
import { ASSET_MATERIALS as M, mat, taperedTube } from './assetKit';

/**
 * Marks on the skin and the face (Roadmap 2, Phase 11), fitted to each body:
 * forehead marks on the measured skull (from the brow ridge the face's
 * profile gives), fangs at the mouth's measured corners, and paste, ash and
 * scars on the measured torso. Painted marks are thin ribbons lying on the
 * skin; scars are raised seams; fangs are curved ivory cones.
 */

type P3 = [number, number, number];
const norm = (v: P3): P3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A ribbon lying on the skin through `points` (with their outward normals), `width` across; its ends rounded off. */
function ribbon(points: P3[], normals: P3[], width: number, material: Material): Mesh {
  const n = points.length;
  const pos = new Float32Array(n * 2 * 3);
  const nor = new Float32Array(n * 2 * 3);
  const index: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)]!;
    const b = points[Math.min(n - 1, i + 1)]!;
    const t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const side = norm(cross(t, normals[i]!));
    // Rounded ends: narrower over the last few points.
    const u = i / (n - 1);
    const w = (width / 2) * Math.sqrt(Math.max(0.05, smooth(0, 0.08, u) * smooth(1, 0.92, u)));
    for (const [k, s] of [[0, -1], [1, 1]] as const) {
      const p = points[i]!;
      pos.set([p[0] + side[0] * w * s, p[1] + side[1] * w * s, p[2] + side[2] * w * s], (i * 2 + k) * 3);
      nor.set(normals[i]!, (i * 2 + k) * 3);
    }
    if (i < n - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setIndex(index);
  const mesh = new Mesh(g, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** A round spot on the skin: a fan round `centre` with the skin's normal there. */
function spot(centre: P3, normal: P3, radius: number, material: Material, segments = 20): Mesh {
  const ref: P3 = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = norm(cross(normal, ref));
  const v = cross(normal, u);
  const pos: number[] = [...centre];
  const nor: number[] = [...normal];
  const index: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    // The rim sits a little lower than the centre, following the skin's curve away from it.
    pos.push(centre[0] + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * radius - normal[0] * radius * 0.08, centre[1] + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * radius - normal[1] * radius * 0.08, centre[2] + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * radius - normal[2] * radius * 0.08);
    nor.push(...normal);
    if (i > 0) index.push(0, i, i + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(index);
  return new Mesh(g, material);
}

// ---- the forehead ---------------------------------------------------------------

/** The skull's skin at a height (head frame y) and azimuth: the polar angle found by halving. */
function skullAtHeight(fit: SkullFit, y: number, phi: number, lift: number): P3 {
  let lo = 15;
  let hi = 118;
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2;
    if (skullPoint(fit, mid, phi)[1] > y) lo = mid;
    else hi = mid;
  }
  return skullPoint(fit, (lo + hi) / 2, phi, lift);
}

/** The skin's normal on the skull at a point (from the centre, bent by the neighbouring points). */
function skullNormalAt(fit: SkullFit, y: number, phi: number): P3 {
  const a = skullAtHeight(fit, y + 0.004, phi, 0);
  const b = skullAtHeight(fit, y - 0.004, phi, 0);
  const c = skullAtHeight(fit, y, phi + 2, 0);
  const d = skullAtHeight(fit, y, phi - 2, 0);
  return norm(cross([c[0] - d[0], c[1] - d[1], c[2] - d[2]], [a[0] - b[0], a[1] - b[1], a[2] - b[2]]));
}

/** A line across the forehead at a height, from azimuth `from` to `to` (degrees). */
function foreheadLine(fit: SkullFit, y: number, from: number, to: number, width: number, material: Material, lift = 0.0007): Mesh {
  const pts: P3[] = [];
  const nrm: P3[] = [];
  const n = Math.max(8, Math.round(Math.abs(to - from) / 2.5));
  for (let i = 0; i <= n; i++) {
    const phi = from + ((to - from) * i) / n;
    pts.push(skullAtHeight(fit, y, phi, lift));
    nrm.push(skullNormalAt(fit, y, phi));
  }
  return ribbon(pts, nrm, width, material);
}

/** A line up the forehead at an azimuth, from height `from` to `to`. */
function foreheadRise(fit: SkullFit, phi: (t: number) => number, from: number, to: number, width: number, material: Material, lift = 0.0007): Mesh {
  const pts: P3[] = [];
  const nrm: P3[] = [];
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = from + (to - from) * t;
    pts.push(skullAtHeight(fit, y, phi(t), lift));
    nrm.push(skullNormalAt(fit, y, phi(t)));
  }
  return ribbon(pts, nrm, width, material);
}

/** The brow ridge's height (head frame), from the face's profile. */
const browRidge = (body: string | undefined) => {
  const f = faceFit(body);
  return facePoint(f, f.profile.glabella, 0)[1];
};

function tripundra(body: string | undefined): Group {
  const fit = skullFit(body);
  const g0 = browRidge(body);
  const out = new Group();
  // Three lines of ash across the forehead, temple to temple, a little apart; a red dot on the middle one.
  for (let k = 0; k < 3; k++) out.add(foreheadLine(fit, g0 + 0.009 + k * 0.0085, -36 + k * 2, 36 - k * 2, 0.0042, M.ash));
  const y = g0 + 0.009 + 0.0085;
  out.add(spot(skullAtHeight(fit, y, 0, 0.0011), skullNormalAt(fit, y, 0), 0.0034, M.kumkum));
  return out;
}

function urdhvaPundra(body: string | undefined): Group {
  const fit = skullFit(body);
  const f = faceFit(body);
  const g0 = browRidge(body);
  const bottom = facePoint(f, f.profile.nasion, 0)[1] + 0.004;
  const top = g0 + 0.042;
  const out = new Group();
  // Two white lines rising from the bridge of the nose, joined at the foot; a red line between them.
  for (const s of [1, -1]) out.add(foreheadRise(fit, (t) => s * (2.5 + 5 * smooth(0, 0.25, t)), bottom, top, 0.0038, M.ash));
  out.add(foreheadLine(fit, bottom, -3.2, 3.2, 0.0034, M.ash));
  out.add(foreheadRise(fit, () => 0, bottom + 0.006, top - 0.004, 0.0028, M.kumkum, 0.0011));
  return out;
}

function bindi(body: string | undefined): Group {
  const fit = skullFit(body);
  const y = browRidge(body) + 0.003;
  return new Group().add(spot(skullAtHeight(fit, y, 0, 0.0009), skullNormalAt(fit, y, 0), 0.0045, M.kumkum));
}

/** Painted eye work (Phase 14.5): kohl and the white of a painted eye, drawn over the skin. */
const KOHL = Object.assign(mat('#141012', 0.6), { name: 'kohl', polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
const PAINT_WHITE = Object.assign(mat('#f1ece2', 0.45), { name: 'eye-paint', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });

/** An almond on the skin, its long axis along `up`: a fan of the lens outline round `centre`. */
function almond(centre: P3, normal: P3, up: P3, length: number, width: number, material: Material, segments = 28): Mesh {
  const n = norm(normal);
  const across = norm(cross(up, n));
  const along = cross(n, across);
  const pos: number[] = [...centre];
  const nor: number[] = [...n];
  const index: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    // A lens: pointed at both ends, widest in the middle.
    const y = Math.cos(a) * (length / 2);
    const x = Math.sin(a) * (width / 2) * Math.abs(Math.sin(a)) ** 0.35;
    const r2 = (x * x + y * y) / ((length / 2) ** 2);
    pos.push(centre[0] + across[0] * x + along[0] * y - n[0] * r2 * 0.0006, centre[1] + across[1] * x + along[1] * y - n[1] * r2 * 0.0006, centre[2] + across[2] * x + along[2] * y - n[2] * r2 * 0.0006);
    nor.push(...n);
    // Wound to face out along the normal.
    if (i > 0) index.push(0, i + 1, i);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(index);
  return new Mesh(g, material);
}

/**
 * Trinetra: the goddess's third eye, as Bengal's Durga images paint it
 * (Phase 14.5): an eye standing upright in the middle of the forehead, a line
 * of sindoor rising from it to the hair, and a red dot between the brows.
 */
function trinetra(body: string | undefined): Group {
  const fit = skullFit(body);
  const g0 = browRidge(body);
  const out = new Group();
  const y = g0 + 0.026;
  const c = skullAtHeight(fit, y, 0, 0.0008);
  const n = skullNormalAt(fit, y, 0);
  out.add(almond(c, n, [0, 1, 0], 0.021, 0.0105, KOHL));
  out.add(almond(skullAtHeight(fit, y, 0, 0.0011), n, [0, 1, 0], 0.016, 0.0072, PAINT_WHITE));
  out.add(spot(skullAtHeight(fit, y, 0, 0.0014), n, 0.0026, KOHL, 16));
  out.add(foreheadRise(fit, () => 0, g0 + 0.041, g0 + 0.078, 0.0036, M.kumkum, 0.0009));
  const yb = g0 + 0.006;
  out.add(spot(skullAtHeight(fit, yb, 0, 0.0009), skullNormalAt(fit, yb, 0), 0.0036, M.kumkum));
  return out;
}

// ---- fangs -----------------------------------------------------------------------

function fangs(body: string | undefined): Group {
  const f = faceFit(body);
  const P = f.profile;
  const out = new Group();
  for (const s of [1, -1]) {
    const a = s * f.corner[1] * 0.58;
    // From under the upper lip, down over the lower lip, standing a little off it.
    const pts: P3[] = [];
    const n = 7;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const e = P.mouth + 1.2 + (P.lowerLip - 6 - (P.mouth + 1.2)) * t;
      pts.push(facePoint(f, e, a + s * 0.8 * t, -0.0006 + 0.0034 * Math.sin(t * Math.PI * 0.6)));
    }
    out.add(taperedTube(pts, 0.0031, 0.1, M.ivory, 12, 8));
  }
  return out;
}

// ---- wounds ----------------------------------------------------------------------

/** The face's outward normal at an elevation and azimuth (from neighbouring points of the fit). */
function faceNormal(f: FaceFit, e: number, a: number): P3 {
  const up = facePoint(f, e + 0.5, a, 0);
  const down = facePoint(f, e - 0.5, a, 0);
  const left = facePoint(f, e, a + 0.5, 0);
  const right = facePoint(f, e, a - 0.5, 0);
  return norm(cross([left[0] - right[0], left[1] - right[1], left[2] - right[2]], [up[0] - down[0], up[1] - down[1], up[2] - down[2]]));
}

/**
 * A patch lying on the face: an oval round (e, a), `re` and `ra` degrees across, with a ragged edge.
 * With `front`, it goes no further forward than that (head frame z): laid on a cut, not on the face
 * that was there.
 */
function facePatch(f: FaceFit, e0: number, a0: number, re: number, ra: number, lift: number, material: Material, seed = 1, front = Infinity): Mesh {
  const rings = 8;
  const round = 28;
  const pos: number[] = [];
  const nor: number[] = [];
  const put = (e: number, a: number, l: number) => {
    const p = facePoint(f, e, a, l);
    if (p[2] > front + l) {
      pos.push(p[0], p[1], front + l);
      nor.push(0, 0, 1);
    } else {
      pos.push(...p);
      nor.push(...faceNormal(f, e, a));
    }
  };
  put(e0, a0, lift);
  const index: number[] = [];
  for (let i = 1; i <= rings; i++)
    for (let j = 0; j < round; j++) {
      const t = (j / round) * Math.PI * 2;
      // The edge torn, not drawn with a compass.
      const rag = i === rings ? 1 + 0.18 * Math.sin(t * 5 + seed) + 0.1 * Math.sin(t * 11 + seed * 2) : 1;
      const u = (i / rings) * rag;
      const e = e0 + Math.sin(t) * re * u;
      const a = a0 + Math.cos(t) * ra * u;
      put(e, a, lift * (1 - 0.5 * (i / rings)));
    }
  const at = (i: number, j: number) => (i === 0 ? 0 : 1 + (i - 1) * round + (j % round));
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < round; j++) {
      if (i === 0) index.push(0, at(1, j + 1), at(1, j));
      else index.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j));
    }
  // Face outwards, whichever way the fit's azimuth runs.
  const [p0, p1, p2] = [index[0]!, index[1]!, index[2]!].map((k) => pos.slice(k * 3, k * 3 + 3) as P3) as [P3, P3, P3];
  const facing = cross([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]]);
  if (facing[0] * nor[0]! + facing[1] * nor[1]! + facing[2] * nor[2]! < 0)
    for (let k = 0; k < index.length; k += 3) [index[k + 1], index[k + 2]] = [index[k + 2]!, index[k + 1]!];
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(index);
  const mesh = new Mesh(g, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** A trickle of blood down the face from (e0, a0) to e1, wandering a little. */
function trickle(f: FaceFit, e0: number, e1: number, a0: number, width: number, wander: number, lift = 0.0006): Mesh {
  const pts: P3[] = [];
  const nrm: P3[] = [];
  const n = 18;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const e = e0 + (e1 - e0) * t;
    const a = a0 + wander * Math.sin(t * 5.3 + a0);
    pts.push(facePoint(f, e, a, lift));
    nrm.push(faceNormal(f, e, a));
  }
  return ribbon(pts, nrm, width, M.blood);
}

/**
 * The nose and ears cut off (Shurpanakha, Valmiki Aranya Kanda 18): raw
 * wounds over the stump of the nose and where the ears were, and blood run
 * down over the lips and chin and down the neck. Worn with the face's *Nose
 * cut off* and *Ears cut off* sliders, which take the nose and ears away.
 */
function cutWounds(body: string | undefined): Group {
  const f = faceFit(body);
  const P = f.profile;
  const out = new Group();
  const s = f.eye.centre[0] / 0.0338;
  // The nose's stump, from the bridge down to the nostrils. A cut face's own fit already lies on the
  // stump; until it is measured the base body's does not, so the patch is held to the cut there.
  const base = faceFit(baseBodyId(body));
  let tip = -Infinity;
  for (let e = base.profile.noseBase; e <= base.profile.nasion; e += 0.5) tip = Math.max(tip, facePoint(base, e, 0, 0)[2]);
  out.add(facePatch(f, (P.noseBase + P.nasion) / 2 - 3, 0, (P.nasion - P.noseBase) / 2 - 1, 10, 0.0012, M.wound, 1, tip - 0.022 * s));
  for (const [a, w, len] of [[-3.5, 0.0026, 0], [2.5, 0.0022, 4], [0.5, 0.0018, 9]] as const) out.add(trickle(f, P.noseBase - 1, P.chin - 10 + len, a, w, 1.2));
  // Where the ears were: beside the head, behind the eyes, from the brows' height to below the nose.
  const [ex, ey, ez] = f.eye.centre;
  const [cx, cy, cz] = f.centre;
  for (const k of [1, -1]) {
    const x = k * ex * 2.2;
    const y = ey - 0.012 * s;
    const z = ez - 0.08 * s;
    const a = (Math.atan2(x - cx, z - cz) * 180) / Math.PI;
    const e = (Math.atan2(y - cy, Math.hypot(x - cx, z - cz)) * 180) / Math.PI;
    out.add(facePatch(f, e, a, 15, 8, 0.0014, M.wound, k + 3));
    out.add(trickle(f, e - 13, e - 46, a - k * 4, 0.0024, 1.5));
    out.add(trickle(f, e - 12, e - 34, a + k * 2, 0.0018, 1));
  }
  return out;
}

// ---- the torso -------------------------------------------------------------------

/** A path over the torso through (height from the top, azimuth) stations, `samples` points along it. */
function torsoPath(fit: TorsoFit, stations: [number, number][], lift: number, samples = 24): { pts: P3[]; nrm: P3[] } {
  const top = torsoTop(fit);
  const pts: P3[] = [];
  const nrm: P3[] = [];
  for (let i = 0; i < samples; i++) {
    const u = (i / (samples - 1)) * (stations.length - 1);
    const k = Math.min(Math.floor(u), stations.length - 2);
    const f = u - k;
    const a = stations[k]!;
    const b = stations[k + 1]!;
    const y = top - (a[0] + (b[0] - a[0]) * f);
    const az = a[1] + (b[1] - a[1]) * f;
    pts.push(torsoPoint(fit, y, az, lift));
    nrm.push(torsoNormal(fit, y, az));
  }
  return { pts, nrm };
}

/** Three stripes across the upper chest, below the collarbones, with a dot in the middle (paste or ash). */
function chestStripes(material: Material, dot: Material | null) {
  return (body: string | undefined) => {
    const fit = torsoFit(body);
    const out = new Group();
    for (let k = 0; k < 3; k++) {
      const depth = 0.075 + k * 0.02;
      const { pts, nrm } = torsoPath(fit, [[depth + 0.008, -46 + k * 3], [depth, 0], [depth + 0.008, 46 - k * 3]], 0.0009, 30);
      out.add(ribbon(pts, nrm, 0.011, material));
    }
    if (dot) {
      const top = torsoTop(fit);
      out.add(spot(torsoPoint(fit, top - 0.095, 0, 0.0016), torsoNormal(fit, top - 0.095, 0), 0.0065, dot));
    }
    return out;
  };
}

/** Raised seams: Airavata's two tusks across the left chest, Indra's thunderbolt on the right shoulder, the discus's arcs below. */
function battleScars(body: string | undefined): Group {
  const fit = torsoFit(body);
  const out = new Group();
  const seam = (stations: [number, number][], radius: number) => {
    const { pts } = torsoPath(fit, stations, -radius * 0.35, 28);
    out.add(taperedTube(pts, radius, 0.35, M.scar, 40, 6));
  };
  // The tusks: two long parallel gouges, down and inwards across the left chest.
  seam([[0.07, 58], [0.13, 38], [0.19, 18]], 0.0032);
  seam([[0.1, 66], [0.16, 46], [0.22, 27]], 0.003);
  // The thunderbolt: a jagged scar on the right of the chest, below the shoulder.
  seam([[0.05, -40], [0.08, -52], [0.085, -44], [0.115, -58], [0.12, -50], [0.15, -64]], 0.0026);
  // The discus: arcs on the right of the belly and the left side.
  const arc = (cy: number, ca: number, r: number, from: number, to: number) => {
    const st: [number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const a = ((from + ((to - from) * i) / 8) * Math.PI) / 180;
      st.push([cy + Math.sin(a) * r, ca + Math.cos(a) * r * 400]);
    }
    seam(st, 0.0026);
  };
  arc(0.27, -28, 0.045, 200, 320);
  arc(0.3, 62, 0.04, 210, 330);
  return out;
}

/**
 * The trishul's wound (Phase 14.5): where the blade went in on the right of
 * the chest below the collarbone, a dark wound, and blood running from it
 * down over the chest and belly in long trickles, as on Bengal's Mahisha
 * images (Ekdalia Evergreen's, 2017).
 */
function trishulWound(body: string | undefined): Group {
  const fit = torsoFit(body);
  const top = torsoTop(fit);
  const out = new Group();
  const d0 = 0.105;
  const a0 = -24;
  out.add(spot(torsoPoint(fit, top - d0, a0, 0.0014), torsoNormal(fit, top - d0, a0), 0.0105, M.wound));
  out.add(spot(torsoPoint(fit, top - d0 - 0.004, a0, 0.0011), torsoNormal(fit, top - d0 - 0.004, a0), 0.019, M.blood));
  // Trickles from the wound's lower edge, the longest down past the navel, each wandering a little.
  for (const [da, len, w, wander] of [
    [-6, 0.33, 0.0055, 2],
    [-1, 0.24, 0.0045, 3],
    [4, 0.4, 0.006, 2.5],
    [8, 0.18, 0.0035, 1.5],
    [-10, 0.14, 0.003, 2],
    [12, 0.28, 0.004, 3],
  ] as const) {
    const stations: [number, number][] = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      stations.push([d0 + 0.012 + len * t, a0 + da + wander * (Math.sin(t * 4.1 + da) + 0.6 * Math.sin(t * 9.7 + da * 0.7)) + t * (da > 0 ? 5 : 2)]);
    }
    const { pts, nrm } = torsoPath(fit, stations, 0.0009, 26);
    out.add(ribbon(pts, nrm, w, M.blood));
  }
  return out;
}

export const MARKING_BUILDERS: Record<string, (bodyModelId: string | undefined) => Group> = {
  tripundra,
  'urdhva-pundra': urdhvaPundra,
  bindi,
  fangs,
  'sandal-chest': chestStripes(M.sandalRed, M.kumkum),
  'vibhuti-chest': chestStripes(M.ash, null),
  'battle-scars': battleScars,
  'wounds-nose-ears': cutWounds,
  trinetra,
  'trishul-wound': trishulWound,
};
