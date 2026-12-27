import { BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { faceFit, facePoint, type FaceFit } from '../../data/assets/faceFits';
import { NECK_BINS, NECK_ROW, NECK_ROWS, NECK_STEP, NECK_TOP, SKULL_COLS, SKULL_MAX_POLAR, SKULL_ROWS, SKULL_STEP, skullFit, skullRadius, type SkullFit } from '../../data/assets/skullFits';
import { capsule, ellipsoid, meshSdf, smax, smin, type Sdf } from '../geometry/sdfMesh';
import { FACE_REGION_ATTRIBUTE, REGION_ATTRIBUTE } from '../rigging/bodyRegions';
import { rng } from '../drape/hairGuides';
import { strandMesh } from './strandHair';

/**
 * A vanara's head (Roadmap 2, Phase 13.5): an ape's face built as a head of
 * its own, in place of the body's. A human face bent towards an ape's can
 * never have an ape's wide, thin mouth or open nostrils (the body's face has
 * a few hundred vertices, laid out for a man's features), so the head is
 * sculpted here as a shape in code and meshed finely.
 *
 * It is built on each body's measurements, in the head joint's frame:
 *
 * - The skull above the brow and behind the face is the body's own (the
 *   skull fit), so crowns and hair fit as on a man.
 * - The face is an ape's: a heavy brow ridge, deep-set eyes round the body's
 *   own eyeballs, a flat nose with open nostrils high on a jutting muzzle, a
 *   long upper lip, a wide mouth, a lower jaw with no chin, wide cheekbones,
 *   and big round ears.
 * - A collar closes it round the neck where the body's head gives way to its
 *   neck (the skull fit's `neck`), tucking into the body's neck below.
 *
 * The figure hides its own head above that line (see `FigureModel`) and
 * gives this head its skin, with the face, lips and lids coloured as the
 * figure's colours say.
 */

type P3 = [number, number, number];

export interface ApeHeadParams {
  /** How far the lips stand in front of the eyes' centres (m, for a man's head). */
  muzzle: number;
  /** The brow ridge's thickness (× the default). */
  brow: number;
  /** The ears' size (× the default). */
  ears: number;
}

export const APE_HEAD_DEFAULTS: ApeHeadParams = { muzzle: 0.066, brow: 1, ears: 1 };

/** The ape head's own landmarks (head frame), for its regions and its fur. */
/** The fur's strands, kept on its mesh so each figure's copy can follow its own skin (see `apeHeadSkin`). */
export interface ApeFur {
  /** Strand points in the head's frame: count × FUR_POINTS × 3. */
  points: Float32Array;
  count: number;
  widths: Float32Array;
}
export const FUR_POINTS = 5;
/** The fur's strands by the geometry drawing them (an item's clones share it; their userData is copied as JSON, which typed arrays do not survive). */
const FUR_DATA = new WeakMap<object, ApeFur>();
/** The strands of a head form's fur mesh (the shared one an item was built with), if it is one. */
export function furOf(mesh: Mesh): ApeFur | undefined {
  return FUR_DATA.get(mesh.geometry);
}
export const FUR_WIDTH = 0.0011;
export const FUR_GLOSS = 0.15;
/** The fur's roots barely darker than its tips (Phase 13.7): the skin under it is the fur's colour, so dark roots read as gaps. */
export const FUR_ROOT = 0.75;
/** A vanara's fur when the figure gives none: golden brown. */
export const FUR_COLOUR = '#a8743f';

/** Each vertex's share on the neck bone (the rest on the head's): the collar bends with the body's neck. */
export const NECK_SHARE_ATTRIBUTE = 'akritiNeck';
/** How furred the skin is at each vertex (0 bare … 1 under full fur): the skin there takes the fur's colour (Phase 13.7). */
export const FUR_SKIN_ATTRIBUTE = 'akritiFurSkin';

/** How much fur grows on skin this bare and this far down the collar (0 … 1): it fades out down the collar into the body. */
export function furCover(bare: number, neck: number): number {
  return (1 - smooth(0.2, 0.55, bare)) * (1 - smooth(0.55, 0.95, neck));
}

export interface ApeMarks {
  eye: P3;
  eyeRadius: number;
  /** The mouth line's height and the lips' front. */
  mouthY: number;
  front: number;
  /** Lengths scale with the eyes' spacing (1 for the stock man). */
  scale: number;
  /** The left ear's middle. */
  ear: P3;
}

const DEG = 180 / Math.PI;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Catmull–Rom weights for a point `t` (0…1) between the middle two of four samples. */
const cr = (t: number): [number, number, number, number] => {
  const t2 = t * t;
  const t3 = t2 * t;
  return [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2];
};

/**
 * The skull's radius in a direction, smooth between the samples (the
 * skull fit itself blends them linearly, which leaves a faint crease along
 * every row and column: fine under hair, not on bare skin).
 */
export function smoothSkullRadius(fit: SkullFit, theta: number, phi: number): number {
  const r = Math.min(Math.max(theta, 0), SKULL_MAX_POLAR) / SKULL_STEP;
  const c = ((((phi % 360) + 360) % 360) / SKULL_STEP) % SKULL_COLS;
  const r0 = Math.min(Math.floor(r), SKULL_ROWS - 2);
  const c0 = Math.floor(c);
  const wr = cr(r - r0);
  const wc = cr(c - c0);
  let sum = 0;
  for (let a = 0; a < 4; a++) {
    const row = Math.min(Math.max(r0 - 1 + a, 0), SKULL_ROWS - 1);
    let line = 0;
    for (let b = 0; b < 4; b++) line += wc[b]! * fit.radii[row * SKULL_COLS + ((((c0 - 1 + b) % SKULL_COLS) + SKULL_COLS) % SKULL_COLS)]!;
    sum += wr[a]! * line;
  }
  return sum;
}

/**
 * The skull fit smoothed for bare skin: its rows carry a millimetre or two of
 * noise from the measurement, invisible under hair but rippling on a bald
 * head. Two passes of a 3×3 binomial filter (round the head, and down it).
 */
function smoothedSkull(fit: SkullFit): SkullFit {
  let radii = [...fit.radii];
  const at = (g: number[], i: number, j: number) => g[Math.min(Math.max(i, 0), SKULL_ROWS - 1) * SKULL_COLS + (((j % SKULL_COLS) + SKULL_COLS) % SKULL_COLS)]!;
  for (let pass = 0; pass < 2; pass++) {
    const next = [...radii];
    for (let i = 1; i < SKULL_ROWS; i++)
      for (let j = 0; j < SKULL_COLS; j++) {
        let sum = 0;
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) sum += at(radii, i + di, j + dj) * (2 - Math.abs(di)) * (2 - Math.abs(dj));
        next[i * SKULL_COLS + j] = sum / 16;
      }
    radii = next;
  }
  return { ...fit, radii };
}

/** The head's shape as a signed distance (head frame, metres), and its landmarks. */
export function apeHeadShape(rawSkull: SkullFit, face: FaceFit, p: ApeHeadParams = APE_HEAD_DEFAULTS): { sdf: Sdf; bare: Sdf; neckShare: Sdf; marks: ApeMarks } {
  const skull = smoothedSkull(rawSkull);
  const [ex, ey, ez] = face.eye.centre;
  const re = face.eye.radius;
  const s = ex / 0.0338;
  const [cx, cy, cz] = skull.centre;
  const neck = skull.neck;
  const mouthH = facePoint(face, face.profile.mouth, 0);
  const my = mouthH[1] - 0.003 * s;
  const front = ez + p.muzzle * s;
  const cranium = (x: number, y: number, z: number) => {
    const dx = x - cx;
    const dy = y - cy;
    const dz = z - cz;
    const r = Math.hypot(dx, dy, dz) || 1e-9;
    const theta = Math.acos(clamp(dy / r, -1, 1)) * DEG;
    const phi = Math.atan2(dx, dz) * DEG;
    const d = r - smoothSkullRadius(skull, theta, phi) - 0.0012 * s;
    // The man's face sinks back below the brow and in front of the cheeks (the ape's face is built over it),
    // and the skull draws in below its centre (the collar and jaw close it): both smoothly, so no edge shows.
    const face = smooth(ey + 0.02 * s, ey + 0.004 * s, y) * smooth(ez - 0.03 * s, ez - 0.005 * s, z) * (1 - smooth(ex, ex + 0.025 * s, Math.abs(x)));
    // Not at the back, where the skull's lowest rows are the occiput and nape, running on into the collar.
    const under = smooth(116, 140, theta) * (1 - smooth(95, 165, Math.abs(phi)));
    return d + 0.022 * s * face + 0.05 * s * under;
  };

  // The collar round the neck: on the body's own neck up to the hide line (above which the body's head is
  // hidden), tucked inside the body's neck below it (no lip shows), and narrowing into the head above it.
  const nz = neck.centre[2];
  /** The hide line's height at an angle from the front (degrees, 0…180). */
  const hideAt = (deg: number) => {
    const a = clamp(deg / NECK_STEP, 0, NECK_BINS - 1);
    const i = Math.min(Math.floor(a), NECK_BINS - 2);
    return neck.hide[i]! + (neck.hide[i + 1]! - neck.hide[i]!) * (a - i);
  };
  /** The skin's distance from the neck's axis at a height and angle (between the rings). */
  const ringAt = (y: number, deg: number) => {
    const r = clamp((NECK_TOP - y) / NECK_ROW, 0, NECK_ROWS - 1);
    const a = clamp(deg / NECK_STEP, 0, NECK_BINS - 1);
    const i = Math.min(Math.floor(r), NECK_ROWS - 2);
    const j = Math.min(Math.floor(a), NECK_BINS - 2);
    const fr = r - i;
    const fa = a - j;
    const g = (ii: number, jj: number) => neck.rings[ii * NECK_BINS + jj]!;
    return (g(i, j) * (1 - fa) + g(i, j + 1) * fa) * (1 - fr) + (g(i + 1, j) * (1 - fa) + g(i + 1, j + 1) * fa) * fr;
  };
  const collarTop = Math.max(...neck.hide) + 0.06 * s;
  const collar = (x: number, y: number, z: number) => {
    const deg = Math.atan2(Math.abs(x), z - nz) * DEG;
    const hY = hideAt(deg);
    // Above the hide line: in under the jaw at the front; barely at the back, where the nape runs up into the occiput.
    const narrow = 1 - 0.22 * smooth(hY + 0.02 * s, hY + 0.06 * s, y) * (1 - 0.5 * smooth(110, 175, deg));
    // The body's hidden part ends along its triangles' edges, up to a centimetre below the line: covered first.
    const tuck = 0.008 * s * smooth(hY - 0.012 * s, hY - 0.03 * s, y);
    const side = Math.hypot(x, z - nz) - (ringAt(Math.min(y, hY), deg) + 0.0025 * s) * narrow + tuck;
    const top = y - collarTop;
    // The top edge rounded (a hard edge near the skull would leave a crease in the blend).
    const upper = side > 0 && top > 0 ? Math.hypot(side, top) : Math.max(side, top);
    return Math.max(upper, hY - 0.04 * s - y);
  };

  const S = (v: number) => v * s;
  const sides = [1, -1] as const;

  const brow = (x: number, y: number, z: number) => {
    const r = S(0.0105) * p.brow;
    let d = Infinity;
    for (const k of sides) {
      const outer: P3 = [k * (ex + S(0.025)), ey + S(0.011), ez - S(0.01)];
      const mid: P3 = [k * ex, ey + S(0.019), ez + S(0.009)];
      const glabella: P3 = [0, ey + S(0.015), ez + S(0.015)];
      d = Math.min(d, capsule(x, y, z, outer, mid, r * 0.85, r), capsule(x, y, z, mid, glabella, r, r * 0.95));
    }
    return d;
  };

  /** The bare face: the bridge, the cheekbones, the lids, the muzzle, nose and lips. */
  const bareFace = (x: number, y: number, z: number) => {
    // Between and below the eyes: a flat, low bridge sloping into the muzzle.
    let d = ellipsoid(x, y, z, [0, ey - S(0.032), ez + S(0.0)], [S(0.034), S(0.042), S(0.03)]);
    for (const k of sides) {
      // Cheekbones, wide; and the lids round the eyeballs.
      d = smin(d, ellipsoid(x, y, z, [k * (ex + S(0.016)), ey - S(0.02), ez - S(0.01)], [S(0.022), S(0.014), S(0.022)]), S(0.02));
      d = smin(d, Math.hypot(x - k * ex, y - ey, z - ez) - (re + S(0.0036)), S(0.005));
    }
    // The muzzle: the upper jaw and its long, convex upper lip.
    d = smin(d, ellipsoid(x, y, z, [0, my + S(0.016), front - S(0.04)], [S(0.04), S(0.037), S(0.042)]), S(0.022));
    // The nose: a low pad on top of the muzzle, blended into it (Phase 13.7: softer, not a separate bulb).
    d = smin(d, ellipsoid(x, y, z, [0, my + S(0.041), front - S(0.016)], [S(0.016), S(0.011), S(0.008)]), S(0.011));
    // The lower lip and jaw, meeting the upper at the mouth: flatter in front and a little behind the upper lip, so
    // the muzzle reads as one soft snout rather than two balls (the mouth's slit is cut later).
    d = smin(d, ellipsoid(x, y, z, [0, my - S(0.014), front - S(0.041)], [S(0.036), S(0.022), S(0.037)]), S(0.009));
    return d;
  };

  /** The furred jaw: its line back to the ear, under it to the throat, and the chewing muscles on the sides of the face. */
  const jaw = (x: number, y: number, z: number) => {
    // Under the jaw: from the chin back to the throat and the sides of the neck (no gap behind the jaw).
    let d = ellipsoid(x, y, z, [0, my - S(0.03), front - S(0.075)], [S(0.046), S(0.026), S(0.052)]);
    for (const k of sides) {
      // The jaw, from the chin back to its angle below the ear.
      d = smin(d, capsule(x, y, z, [0, my - S(0.03), front - S(0.035)], [k * S(0.05), my - S(0.022), ez - S(0.075)], S(0.016), S(0.015)), S(0.02));
      d = smin(d, ellipsoid(x, y, z, [k * S(0.036), my - S(0.012), ez - S(0.062)], [S(0.026), S(0.034), S(0.04)]), S(0.018));
      // The side of the face, full from the cheekbone down to the jaw and back to the ear (the chewing muscle).
      d = smin(d, ellipsoid(x, y, z, [k * S(0.04), my + S(0.024), ez - S(0.028)], [S(0.025), S(0.036), S(0.045)]), S(0.024));
    }
    return d;
  };

  const faceMass = (x: number, y: number, z: number) => smin(bareFace(x, y, z), jaw(x, y, z), S(0.03));

  const earX = skullRadius(skull, 90, 90) + cx + S(0.008);
  const ear = (x: number, y: number, z: number) => {
    const k = x >= 0 ? 1 : -1;
    const e = p.ears;
    // Big and round, standing out from the side of the head, tilted back a little.
    const c: P3 = [k * earX, ey - S(0.008), ez - S(0.082)];
    const ly = y - c[1];
    const lz = z - c[2];
    const ty = ly * 0.94 + lz * 0.34;
    const tz = -ly * 0.34 + lz * 0.94;
    const lx = (x - c[0]) * k + tz * 0.35;
    const shell = ellipsoid(lx, ty, tz, [0, 0, 0], [S(0.008), S(0.031) * e, S(0.024) * e]);
    // The bowl, open outwards, leaving a rim.
    const bowl = ellipsoid(lx, ty, tz, [S(0.0075), S(0.001), S(0.003)], [S(0.0068), S(0.024) * e, S(0.017) * e]);
    // Where it joins the head, at its front edge.
    const root = ellipsoid(lx, ty, tz, [S(-0.008), S(-0.004), S(0.012)], [S(0.01), S(0.016) * e, S(0.01) * e]);
    return smin(smax(shell, -bowl, S(0.002)), root, S(0.006));
  };

  /**
   * A shallow crease below each cheekbone (Phase 13.7), where the cheek meets the side of the muzzle: running
   * down and in from under the cheekbone towards the upper lip, as on an ape's face. Pushed into the surface.
   */
  const crease = { top: ey - S(0.03), bottom: my + S(0.008) };
  const cheekCrease = (x: number, y: number, z: number) => {
    const t = clamp((crease.top - y) / (crease.top - crease.bottom), 0, 1);
    const k = x >= 0 ? 1 : -1;
    const lx = k * (ex + S(0.012) - S(0.012) * t);
    const off = Math.abs(x - lx);
    // Only on the front of the face, fading in below the cheekbone and out above the lip.
    const along = smooth(crease.top + S(0.006), crease.top - S(0.004), y) * smooth(crease.bottom - S(0.004), crease.bottom + S(0.006), y);
    const front = smooth(ez - S(0.02), ez - S(0.005), z);
    return S(0.0022) * Math.exp(-((off / S(0.004)) ** 2)) * along * front;
  };

  // Each part is only worked out near where it can change the shape (the rest is far).
  const FAR = 1;
  // A solid core inside the head, so the parts leave no hollows within it (their walls would be meshed too).
  const coreC: P3 = [0, cy - S(0.035), cz];
  const coreR: P3 = [S(0.052), S(0.085), S(0.058)];
  const sdf: Sdf = (x, y, z) => {
    let d = smin(cranium(x, y, z), z > ez - S(0.12) ? faceMass(x, y, z) : FAR, S(0.016));
    d = Math.min(d, ellipsoid(x, y, z, coreC, coreR));
    if (y > ey - S(0.02) && z > ez - S(0.05) && y < ey + S(0.05)) d = smin(d, brow(x, y, z), S(0.012));
    if (y < collarTop + S(0.035)) d = smin(d, collar(x, y, z), S(0.03));
    if (Math.abs(x) > earX - S(0.04)) d = smin(d, ear(x, y, z), S(0.004));
    if (z > front - S(0.04) && Math.abs(y - my - S(0.02)) < S(0.04)) {
      // Nostrils: two pits opening forwards and down.
      for (const k of sides) d = smax(d, -ellipsoid(x, y, z, [k * S(0.0075), my + S(0.037), front - S(0.008)], [S(0.0048), S(0.0036), S(0.007)]), S(0.0015));
      // The mouth: a slit between the lips.
      d = smax(d, -ellipsoid(x, y, z, [0, my, front - S(0.004)], [S(0.029), S(0.0018), S(0.02)]), S(0.0015));
    }
    if (y < ey - S(0.022) && y > my && Math.abs(x) < ex + S(0.03)) d += cheekCrease(x, y, z);
    if (Math.abs(Math.abs(x) - ex) > re + S(0.02) || Math.abs(y - ey) > re + S(0.02) || z < ez - S(0.01)) return d;
    for (const k of sides) {
      // The eye's opening, rounder and smaller than a man's, turned a little outwards.
      const qx = (x - k * ex) * k;
      const qy = y - ey;
      const qz = z - ez;
      const r = Math.hypot(qx, qy, qz);
      const az = Math.atan2(qx, qz) - 0.17;
      const el = Math.atan2(qy, Math.hypot(qx, qz)) + 0.05;
      const cone = (Math.hypot(el / 0.56, az / 0.8) - 1) * 0.56 * r;
      const socket = Math.max(cone, r - (re + S(0.012)), -qz);
      d = smax(d, -socket, S(0.0015));
      // Clear of the eyeball.
      d = smax(d, -(r - (re + S(0.0007))), S(0.001));
    }
    return d;
  };

  /**
   * How bare the skin is at a point on the surface (0 … 1): bare where the
   * face's own parts (brow, bridge, cheekbones, lids, muzzle, lips) make the
   * surface, furred where the skull and jaw do.
   */
  const bare = (x: number, y: number, z: number) => {
    const face = smin(bareFace(x, y, z), brow(x, y, z), S(0.012));
    const rest = smin(cranium(x, y, z), jaw(x, y, z), S(0.02));
    // The ears' own skin (not the head's round their roots).
    const ears = Math.abs(x) > earX - S(0.04) ? smooth(S(0.003), S(0.001), ear(x, y, z)) : 0;
    // The face's own parts, but only on the front of the face (the cheekbones' outer ends are furred).
    const front = (1 - smooth(ex + S(0.012), ex + S(0.024), Math.abs(x))) * smooth(ez - S(0.035), ez - S(0.018), z);
    return Math.max(ears, smooth(-S(0.002), S(0.004), rest - face) * front);
  };

  /** How much of the skin at a point goes with the neck rather than the head (half at the hide line, as the body's own skin). */
  const neckShare = (x: number, y: number, z: number) => clamp(0.5 - (y - hideAt(Math.atan2(Math.abs(x), z - nz) * DEG)) / (0.05 * s), 0, 1);

  return { sdf, bare, neckShare, marks: { eye: [ex, ey, ez], eyeRadius: re, mouthY: my, front, scale: s, ear: [earX, ey - S(0.008), ez - S(0.082)] } };
}

/** The skin's material until the figure gives the head its own (its skin colour and part colours). */
const HEAD_PLACEHOLDER = new MeshStandardMaterial({ name: 'akriti-ape-head', color: '#b98a52', roughness: 0.6, metalness: 0, vertexColors: true });

/** The ape head for a body, meshed (head frame). */
/**
 * The ape head's built arrays (Phase 13.7): the head form's attributes and
 * triangles, and its fur. Computing them is the long part (about 1.7 s), so
 * the studio does it in a worker (`itemBuild.ts`); `apeHeadFromData` makes
 * the meshes from them.
 */
export interface ApeHeadData {
  attributes: { name: string; array: Float32Array; itemSize: number }[];
  index: Uint32Array | null;
  fur: ApeFur;
}

export function buildApeHead(bodyModelId: string | undefined, params: ApeHeadParams = APE_HEAD_DEFAULTS): Group {
  return apeHeadFromData(apeHeadData(bodyModelId, params));
}

export function apeHeadData(bodyModelId: string | undefined, params: ApeHeadParams = APE_HEAD_DEFAULTS): ApeHeadData {
  const skull = skullFit(bodyModelId);
  const face = faceFit(bodyModelId);
  const { sdf, bare, neckShare, marks } = apeHeadShape(skull, face, params);
  const s = marks.scale;
  const top = skull.centre[1] + skullRadius(skull, 0, 0) + 0.01 * s;
  const bottom = Math.min(...skull.neck.hide) - 0.05 * s;
  const geometry = meshSdf(sdf, { min: [-0.12 * s, bottom, -0.14 * s], max: [0.12 * s, top, marks.front + 0.02 * s], cell: 0.003 * s, solid: true });

  // Regions: the bare face, the lips and the lids (for the figure's colours); and shade in the creases.
  const pos = geometry.getAttribute('position');
  const nor = geometry.getAttribute('normal');
  const n = pos.count;
  const faceW = new Float32Array(n);
  const region = new Float32Array(n * 4);
  const colour = new Float32Array(n * 3);
  const neck = new Float32Array(n);
  const [ex, ey, ez] = marks.eye;
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // The bare face (where the face's own parts make the surface), and the ears.
    faceW[i] = bare(x, y, z);
    neck[i] = neckShare(x, y, z);
    const lips = (1 - smooth(0.003 * s, 0.0065 * s, Math.abs(y - marks.mouthY))) * smooth(marks.front - 0.03 * s, marks.front - 0.02 * s, z) * (1 - smooth(0.026 * s, 0.032 * s, Math.abs(x)));
    const lid = 1 - smooth(marks.eyeRadius + 0.0045 * s, marks.eyeRadius + 0.0075 * s, Math.hypot(Math.abs(x) - ex, y - ey, z - ez));
    region.set([lips, lid, 0, 1], i * 4);
    // Shade in creases (nostrils, the mouth, round the eyes): how much the shape closes in along the normal.
    let occ = 0;
    for (let k = 1; k <= 2; k++) {
      const h = 0.004 * k * s;
      occ += (h - sdf(x + nor.getX(i) * h, y + nor.getY(i) * h, z + nor.getZ(i) * h)) / 2 ** (k - 1);
    }
    const ao = clamp(1 - occ * 10 / s, 0.35, 1);
    colour.set([ao, ao, ao], i * 3);
  }
  geometry.setAttribute(FACE_REGION_ATTRIBUTE, new BufferAttribute(faceW, 1));
  geometry.setAttribute(REGION_ATTRIBUTE, new BufferAttribute(region, 4));
  geometry.setAttribute('color', new BufferAttribute(colour, 3));
  geometry.setAttribute(NECK_SHARE_ATTRIBUTE, new BufferAttribute(neck, 1));
  const furSkin = new Float32Array(n);
  for (let i = 0; i < n; i++) furSkin[i] = furCover(faceW[i]!, neck[i]!);
  geometry.setAttribute(FUR_SKIN_ATTRIBUTE, new BufferAttribute(furSkin, 1));

  // The fur, on the skin that is not bare.
  const fur = growFur(geometry, { sdf, bareAt: faceW, neckAt: neck, marks, centre: skull.centre, ear: marks.ear });
  for (let i = 0; i < n; i++) {
    // The skin under the fur a little in shadow, so gaps between strands read as depth (its colour is the fur's).
    const shade = 1 - 0.12 * furSkin[i]!;
    for (let c = 0; c < 3; c++) colour[i * 3 + c]! *= shade;
  }
  const index = geometry.getIndex();
  return {
    attributes: Object.entries(geometry.attributes).map(([name, a]) => ({ name, array: a.array as Float32Array, itemSize: a.itemSize })),
    index: index ? Uint32Array.from(index.array) : null,
    fur,
  };
}

/** The head form and its fur from their arrays (made on the main thread; quick). */
export function apeHeadFromData(data: ApeHeadData): Group {
  const geometry = new BufferGeometry();
  for (const a of data.attributes) geometry.setAttribute(a.name, new BufferAttribute(a.array, a.itemSize));
  if (data.index) geometry.setIndex(new BufferAttribute(data.index, 1));
  const fur = data.fur;
  const mesh = new Mesh(geometry, HEAD_PLACEHOLDER);
  mesh.name = 'vanara-head';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.akritiKeepAttributes = true;
  mesh.userData.akritiHeadForm = true;
  const g = new Group();
  g.add(mesh);
  const strands = strandMesh(fur.count, FUR_POINTS, FUR_WIDTH, fur.widths, FUR_COLOUR, FUR_GLOSS, FUR_ROOT);
  strands.update(fur.points);
  FUR_DATA.set(strands.mesh.geometry, fur);
  strands.mesh.userData.akritiFur = true;
  strands.mesh.userData.akritiKeepAttributes = true;
  g.add(strands.mesh);
  return g;
}

interface FurSource {
  sdf: Sdf;
  /** Per vertex of the head's mesh: how bare its skin is, and its share on the neck. */
  bareAt: Float32Array;
  neckAt: Float32Array;
  marks: ApeMarks;
  centre: [number, number, number];
  /** The left ear's middle. */
  ear: P3;
}

/**
 * The fur: strands rooted over the skin that is not bare (the skull, round
 * the face, the jaw, and the collar down to where it tucks into the body's
 * neck). They sweep back over the crown, out and back round the face (a
 * ruff, longest on the cheeks), and down the jaw and the neck; shorter where
 * they meet the bare face. Each is kept off the skin as it grows.
 */
function growFur(geometry: import('three').BufferGeometry, src: FurSource): ApeFur {
  const { sdf, bareAt, neckAt, marks } = src;
  const s = marks.scale;
  const [ex, ey, ez] = marks.eye;
  const pos = geometry.getAttribute('position');
  const nor = geometry.getAttribute('normal');
  const index = geometry.getIndex();
  const tris = index ? index.count / 3 : pos.count / 3;
  const corner = (t: number, k: number) => (index ? index.getX(t * 3 + k) : t * 3 + k);
  const rand = rng(61);
  const TARGET = 12000;
  // How much fur grows at a point (0 … 1).
  // Not on the ears, nor close round them (strands from in front would lie over them).
  const [kx, ky, kz] = src.ear;
  const nearEar = (x: number, y: number, z: number) => 1 - smooth(0.018 * s, 0.026 * s, Math.hypot(Math.abs(x) - kx, (y - ky) * 0.8, z - kz));
  const density = (v: number) => furCover(bareAt[v]!, neckAt[v]!);
  // Each triangle's area times its density, to place roots evenly over the furred skin.
  const weights = new Float64Array(tris);
  let total = 0;
  const a = [0, 0, 0];
  const b = [0, 0, 0];
  const c = [0, 0, 0];
  const load = (out: number[], v: number) => {
    out[0] = pos.getX(v);
    out[1] = pos.getY(v);
    out[2] = pos.getZ(v);
  };
  for (let t = 0; t < tris; t++) {
    load(a, corner(t, 0));
    load(b, corner(t, 1));
    load(c, corner(t, 2));
    const ux = b[0]! - a[0]!, uy = b[1]! - a[1]!, uz = b[2]! - a[2]!;
    const vx = c[0]! - a[0]!, vy = c[1]! - a[1]!, vz = c[2]! - a[2]!;
    const area = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    const d = ((density(corner(t, 0)) + density(corner(t, 1)) + density(corner(t, 2))) / 3) * (1 - nearEar((a[0]! + b[0]! + c[0]!) / 3, (a[1]! + b[1]! + c[1]!) / 3, (a[2]! + b[2]! + c[2]!) / 3));
    total += area * d;
    weights[t] = total;
  }
  const N = FUR_POINTS;
  const points = new Float32Array(TARGET * N * 3);
  const widths = new Float32Array(TARGET);
  const grad = (x: number, y: number, z: number, out: number[]) => {
    const h = 0.0008 * s;
    out[0] = sdf(x + h, y, z) - sdf(x - h, y, z);
    out[1] = sdf(x, y + h, z) - sdf(x, y - h, z);
    out[2] = sdf(x, y, z + h) - sdf(x, y, z - h);
    const l = Math.hypot(out[0]!, out[1]!, out[2]!) || 1;
    out[0]! /= l;
    out[1]! /= l;
    out[2]! /= l;
  };
  const nrm = [0, 0, 0];
  const g2 = [0, 0, 0];
  // The middle of the face: the ruff sweeps away from it.
  const fx = 0, fy = ey - 0.03 * s, fz = ez + 0.01 * s;
  let count = 0;
  for (let k = 0; k < TARGET; k++) {
    // A root: a triangle by area and density, a point in it.
    const pick = rand() * total;
    let lo = 0;
    let hi = tris - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (weights[mid]! < pick) lo = mid + 1;
      else hi = mid;
    }
    const ia = corner(lo, 0);
    const ib = corner(lo, 1);
    const ic = corner(lo, 2);
    load(a, ia);
    load(b, ib);
    load(c, ic);
    let r1 = rand();
    let r2 = rand();
    if (r1 + r2 > 1) {
      r1 = 1 - r1;
      r2 = 1 - r2;
    }
    const x = a[0]! + (b[0]! - a[0]!) * r1 + (c[0]! - a[0]!) * r2;
    const y = a[1]! + (b[1]! - a[1]!) * r1 + (c[1]! - a[1]!) * r2;
    const z = a[2]! + (b[2]! - a[2]!) * r1 + (c[2]! - a[2]!) * r2;
    // The normal and the bareness there, from the corners'.
    const w0 = 1 - r1 - r2;
    for (let q = 0; q < 3; q++) nrm[q] = nor.getComponent(ia, q) * w0 + nor.getComponent(ib, q) * r1 + nor.getComponent(ic, q) * r2;
    const nl = Math.hypot(nrm[0]!, nrm[1]!, nrm[2]!) || 1;
    for (let q = 0; q < 3; q++) nrm[q]! /= nl;
    const bareHere = bareAt[ia]! * w0 + bareAt[ib]! * r1 + bareAt[ic]! * r2;
    const neckHere = neckAt[ia]! * w0 + neckAt[ib]! * r1 + neckAt[ic]! * r2;
    // The crown (Phase 13.7): the fur stands up there, so from above it reads as fur, not lines on skin.
    const crown = smooth(ey + 0.03 * s, ey + 0.07 * s, y) * smooth(src.centre[2] - 0.07 * s, src.centre[2] - 0.02 * s, z);
    // The way it lies: back over the crown (up and back from the brow, down the back of the head), out and
    // back from the face in the ruff round the cheeks, and down below the jaw and on the neck.
    const side = Math.abs(x);
    const ruff = smooth(ex - 0.005 * s, ex + 0.02 * s, side) * smooth(ez - 0.1 * s, ez - 0.05 * s, z) * smooth(marks.mouthY - 0.045 * s, marks.mouthY - 0.015 * s, y) * (1 - smooth(ey + 0.005 * s, ey + 0.03 * s, y));
    // Radiating from the middle of the face (bare, so its parting never shows), turning down towards the back
    // of the head (no whorl where the lines meet behind) and below the jaw.
    const awayX = x - fx, awayY = y - fy, awayZ = z - fz;
    const al = Math.hypot(awayX, awayY, awayZ) || 1;
    const down = smooth(ey - 0.01 * s, marks.mouthY - 0.035 * s, y) * (1 - Math.min(1, ruff * 1.5) * 0.5);
    const back = smooth(src.centre[2], src.centre[2] - 0.08 * s, z);
    let flx = (awayX / al) * (1 - down);
    let fly = (awayY / al) * (1 - down) - down - 0.9 * back;
    let flz = (awayZ / al) * (1 - down);
    // Along the skin (off the normal), a little turned at random.
    const dn = flx * nrm[0]! + fly * nrm[1]! + flz * nrm[2]!;
    flx -= dn * nrm[0]!;
    fly -= dn * nrm[1]!;
    flz -= dn * nrm[2]!;
    const turn = (rand() - 0.5) * 0.6;
    const tx = nrm[1]! * flz - nrm[2]! * fly, ty = nrm[2]! * flx - nrm[0]! * flz, tz = nrm[0]! * fly - nrm[1]! * flx;
    flx += tx * turn;
    fly += ty * turn;
    flz += tz * turn;
    const fl = Math.hypot(flx, fly, flz) || 1;
    flx /= fl;
    fly /= fl;
    flz /= fl;
    // Length: short on the crown, long in the ruff round the cheeks, medium on the jaw and neck, short at the bare edge.
    const jaw = smooth(marks.mouthY - 0.01 * s, marks.mouthY - 0.04 * s, y);
    const edge = 1 - smooth(0.05, 0.45, bareHere);
    // Short and lying close behind the ears (where they could reach over them).
    const earGap = smooth(0.04 * s, 0.07 * s, Math.hypot(Math.abs(x) - kx, y - ky, z - kz));
    // Shorter down the collar, so the fur thins out into the body rather than stopping along a line.
    const collar = 1 - 0.65 * smooth(0.45, 0.9, neckHere);
    const length = (0.01 + 0.03 * ruff + 0.012 * jaw + 0.004 * crown) * s * (0.25 + 0.75 * edge) * (0.5 + 0.5 * earGap) * collar * (0.8 + 0.4 * rand());
    // Grows off the skin, bending along the flow and a little down, held off the skin.
    let px = x + nrm[0]! * 0.0004 * s, py = y + nrm[1]! * 0.0004 * s, pz = z + nrm[2]! * 0.0004 * s;
    const lift = 0.12 + 0.4 * ruff + 0.6 * crown;
    let dx = nrm[0]! * lift + flx, dy = nrm[1]! * lift + fly, dz = nrm[2]! * lift + flz;
    const o = count * N * 3;
    points[o] = px;
    points[o + 1] = py;
    points[o + 2] = pz;
    const step = length / (N - 1);
    for (let j = 1; j < N; j++) {
      const f = j / (N - 1);
      const hug = 0.3 - 0.12 * ruff - 0.18 * crown;
      dx += flx * 0.6 - nrm[0]! * hug;
      dy += fly * 0.6 - nrm[1]! * hug - 0.12 * f;
      dz += flz * 0.6 - nrm[2]! * hug;
      const dl = Math.hypot(dx, dy, dz) || 1;
      dx /= dl;
      dy /= dl;
      dz /= dl;
      px += dx * step;
      py += dy * step;
      pz += dz * step;
      // Off the skin: at least a little above it, more towards the tip.
      const clear = (0.0006 + 0.0016 * f) * s;
      const d = sdf(px, py, pz);
      if (d < clear) {
        grad(px, py, pz, g2);
        px += g2[0]! * (clear - d);
        py += g2[1]! * (clear - d);
        pz += g2[2]! * (clear - d);
      }
      points[o + j * 3] = px;
      points[o + j * 3 + 1] = py;
      points[o + j * 3 + 2] = pz;
    }
    widths[count] = 0.7 + rand() * 0.6;
    count++;
  }
  return { points, count, widths };
}

export const APE_HEAD_BUILDERS: Record<string, (bodyModelId: string | undefined) => Group> = {
  'vanara-head': (id) => buildApeHead(id),
};
