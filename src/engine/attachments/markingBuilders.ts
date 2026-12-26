import { BufferAttribute, BufferGeometry, Group, Mesh, type Material } from 'three';
import { faceFit, facePoint } from '../../data/assets/faceFits';
import { skullFit, skullPoint, type SkullFit } from '../../data/assets/skullFits';
import { torsoFit, torsoNormal, torsoPoint, torsoTop, type TorsoFit } from '../../data/assets/torsoFits';
import { ASSET_MATERIALS as M, taperedTube } from './assetKit';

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

export const MARKING_BUILDERS: Record<string, (bodyModelId: string | undefined) => Group> = {
  tripundra,
  'urdhva-pundra': urdhvaPundra,
  bindi,
  fangs,
  'sandal-chest': chestStripes(M.sandalRed, M.kumkum),
  'vibhuti-chest': chestStripes(M.ash, null),
  'battle-scars': battleScars,
};
