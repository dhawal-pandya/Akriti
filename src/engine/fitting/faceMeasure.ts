import { FACE_COLS, FACE_ROWS, FACE_SIDE, FACE_STEP, FACE_TOP, faceDirection, type FaceFit, type FaceProfile } from '../../data/assets/faceFits';
import type { SkullFit } from '../../data/assets/skullFits';
import type { FitInput } from './fitInput';

/**
 * Measures the lower face for beards and moustaches (see `data/assets/faceFits.ts`)
 * from the skin's triangles about the head: the profile down the middle of
 * the face (where the triangles cross x = 0), then a ray from a centre at the
 * mouth's height in each direction of the grid, keeping the nearest skin.
 */

const round = (v: number) => Math.round(v * 10000) / 10000 + 0;
const RAD = 180 / Math.PI;

/** The profile down the middle of the face: the most forward skin every millimetre of height, top down. */
function midProfile(tris: Float64Array): { y: number; z: number }[] {
  const bins = new Map<number, number>();
  for (let t = 0; t + 8 < tris.length; t += 9) {
    for (let e = 0; e < 3; e++) {
      const a = t + e * 3;
      const b = t + ((e + 1) % 3) * 3;
      const xa = tris[a]!;
      const xb = tris[b]!;
      if ((xa < 0) === (xb < 0)) continue;
      const f = xa / (xa - xb);
      const y = tris[a + 1]! + (tris[b + 1]! - tris[a + 1]!) * f;
      const z = tris[a + 2]! + (tris[b + 2]! - tris[a + 2]!) * f;
      const k = Math.round(y * 1000);
      bins.set(k, Math.max(bins.get(k) ?? -Infinity, z));
    }
  }
  const rows = [...bins.entries()].sort((a, b) => b[0] - a[0]).map(([k, z]) => ({ y: k / 1000, z }));
  // Light smoothing over 3 mm.
  return rows.map((p, i) => {
    const near = rows.slice(Math.max(0, i - 1), i + 2);
    return { y: p.y, z: near.reduce((s, q) => s + q.z, 0) / near.length };
  });
}

/**
 * Walks down the profile from `from`: while it keeps going `dir` (+1 forward,
 * −1 back), follows it; returns the turning point (once it has turned back by
 * more than `turn` metres), or null if it never turns within `span` metres.
 */
function turning(profile: { y: number; z: number }[], from: number, dir: 1 | -1, turn: number, span: number): number | null {
  let best = from;
  for (let i = from + 1; i < profile.length && profile[from]!.y - profile[i]!.y <= span; i++) {
    if ((profile[i]!.z - profile[best]!.z) * dir > 0) best = i;
    else if ((profile[best]!.z - profile[i]!.z) * dir > turn) return best;
  }
  return null;
}

/** As `turning`, walking up the profile from `from` instead of down. */
function turningUp(profile: { y: number; z: number }[], from: number, dir: 1 | -1, turn: number, span: number): number | null {
  let best = from;
  for (let i = from - 1; i >= 0 && profile[i]!.y - profile[from]!.y <= span; i--) {
    if ((profile[i]!.z - profile[best]!.z) * dir > 0) best = i;
    else if ((profile[best]!.z - profile[i]!.z) * dir > turn) return best;
  }
  return null;
}

/**
 * Nearest hit of a ray from `o` along `d` with the triangles (Möller–Trumbore), or NaN.
 * With `through` (metres): the furthest place within that distance of the nearest hit where the
 * ray leaves the body, so a ray into the gap between closed lips finds the lips' outer skin, not
 * the inside of the mouth behind them.
 */
function nearestHit(tris: Float64Array, o: [number, number, number], d: [number, number, number], through = 0): number {
  const all: { dist: number; leaving: boolean }[] = [];
  let best = Infinity;
  for (let t = 0; t + 8 < tris.length; t += 9) {
    const ax = tris[t]!, ay = tris[t + 1]!, az = tris[t + 2]!;
    const e1x = tris[t + 3]! - ax, e1y = tris[t + 4]! - ay, e1z = tris[t + 5]! - az;
    const e2x = tris[t + 6]! - ax, e2y = tris[t + 7]! - ay, e2z = tris[t + 8]! - az;
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const inv = 1 / det;
    const sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az;
    const u = (sx * px + sy * py + sz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    const dist = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (dist <= 0.01) continue;
    if (dist < best) best = dist;
    // Leaving the body: the triangle faces along the ray (e1 × e2 · d > 0).
    if (through) all.push({ dist, leaving: (e1y * e2z - e1z * e2y) * d[0] + (e1z * e2x - e1x * e2z) * d[1] + (e1x * e2y - e1y * e2x) * d[2] > 0 });
  }
  if (best === Infinity) return NaN;
  for (const h of all) if (h.leaving && h.dist > best && h.dist <= best + through) best = h.dist;
  return best;
}

/** `tris`: the skin's triangles about the face and throat (9 numbers each), head frame, head units. */
export function measureFaceFit(tris: Float64Array, skull: SkullFit, eyeball: FitInput['eye'] = null): FaceFit {
  const [, cy, cz] = skull.centre;
  const profile = midProfile(tris);
  // The nose's tip: the most forward point of the profile from 2 to 9 cm below the skull's centre.
  let tip = -1;
  profile.forEach((p, i) => {
    if (p.y < cy - 0.02 && p.y > cy - 0.09 && (tip < 0 || p.z > profile[tip]!.z)) tip = i;
  });
  const at = (i: number) => profile[Math.min(Math.max(i, 0), profile.length - 1)]!;
  const below = (i: number, metres: number) => {
    let j = i;
    while (j < profile.length - 1 && at(i).y - at(j).y < metres) j++;
    return j;
  };
  // Down from the tip: back under the nose, forward over the upper lip, back into the mouth, forward over the lower lip, back into the fold, forward to the chin.
  const noseBase = turning(profile, tip, -1, 0.0015, 0.03) ?? below(tip, 0.014);
  const upperLip = turning(profile, noseBase, 1, 0.0015, 0.02) ?? below(noseBase, 0.008);
  const mouth = turning(profile, upperLip, -1, 0.001, 0.012) ?? below(upperLip, 0.005);
  const lowerLip = turning(profile, mouth, 1, 0.0015, 0.012) ?? below(mouth, 0.005);
  const fold = turning(profile, lowerLip, -1, 0.001, 0.02) ?? below(lowerLip, 0.008);
  const chin = turning(profile, fold, 1, 0.002, 0.03) ?? below(fold, 0.01);
  // Up from the tip: back to the bridge of the nose, forward to the brow ridge.
  const above = (i: number, metres: number) => {
    let j = i;
    while (j > 0 && at(j).y - at(i).y < metres) j--;
    return j;
  };
  const nasion = turningUp(profile, tip, -1, 0.0015, 0.06) ?? above(tip, 0.035);
  const glabella = turningUp(profile, nasion, 1, 0.0015, 0.03) ?? above(nasion, 0.012);
  // The chin's underside: where the profile has fallen 2 cm behind the chin.
  let underChin = chin;
  while (underChin < profile.length - 1 && at(chin).z - at(underChin).z < 0.02) underChin++;

  const centre: [number, number, number] = [0, at(mouth).y, cz];
  const elevationOf = (i: number) => Math.atan2(at(i).y - centre[1], at(i).z - centre[2]) * RAD;

  // Round the mouth the lips are closed: a ray into the gap between them reads the lips' outer skin
  // (else the moustache over the upper lip, and anything else fitted there, would sink into the lip).
  // The band stops below the nose, whose underside must not stand in for the lip under it.
  const mouthE = elevationOf(mouth);
  const inMouth = (e: number, a: number) => e >= mouthE - 4 && e <= mouthE + 6 && Math.abs(a) <= 30;
  const radii: number[] = [];
  for (let i = 0; i < FACE_ROWS; i++)
    for (let j = 0; j < FACE_COLS; j++) {
      const e = FACE_TOP - i * FACE_STEP;
      const a = j * FACE_STEP - FACE_SIDE;
      radii.push(nearestHit(tris, centre, faceDirection(e, a), inMouth(e, a) ? 0.03 : 0));
    }
  // Directions with no skin take their neighbours' average.
  const get = (i: number, j: number) => (i < 0 || j < 0 || i >= FACE_ROWS || j >= FACE_COLS ? NaN : radii[i * FACE_COLS + j]!);
  for (let pass = 0; pass < 40 && radii.some(Number.isNaN); pass++) {
    const next = [...radii];
    for (let i = 0; i < FACE_ROWS; i++)
      for (let j = 0; j < FACE_COLS; j++) {
        if (!Number.isNaN(get(i, j))) continue;
        const n = [get(i - 1, j), get(i + 1, j), get(i, j - 1), get(i, j + 1)].filter((v) => !Number.isNaN(v));
        if (n.length) next[i * FACE_COLS + j] = n.reduce((s, v) => s + v, 0) / n.length;
      }
    radii.splice(0, radii.length, ...next);
  }

  // The mouth's corners: at the mouth's height, 0.42 of the way out to the side of the face there.
  const mouthRow = Math.round((FACE_TOP - elevationOf(mouth)) / FACE_STEP);
  let halfWidth = 0;
  for (let j = 0; j < FACE_COLS; j++) {
    const az = j * FACE_STEP - FACE_SIDE;
    if (Math.abs(az) > 90) continue;
    const d = faceDirection(FACE_TOP - mouthRow * FACE_STEP, az);
    halfWidth = Math.max(halfWidth, Math.abs(d[0] * get(mouthRow, j)));
  }
  let cornerAz = 0;
  const xAt = (j: number) => faceDirection(FACE_TOP - mouthRow * FACE_STEP, j * FACE_STEP - FACE_SIDE)[0] * get(mouthRow, j);
  for (let j = Math.floor(FACE_COLS / 2) + 1; j < FACE_COLS; j++) {
    const want = halfWidth * 0.42;
    if (xAt(j) >= want) {
      const f = (want - xAt(j - 1)) / (xAt(j) - xAt(j - 1) || 1);
      cornerAz = Math.round((j - 1 + f) * FACE_STEP - FACE_SIDE);
      break;
    }
  }

  const e = (i: number) => Math.round(elevationOf(i) * 10) / 10;
  const marks: FaceProfile = { glabella: e(glabella), nasion: e(nasion), noseBase: e(noseBase), upperLip: e(upperLip), mouth: e(mouth), lowerLip: e(lowerLip), fold: e(fold), chin: e(chin), underChin: e(underChin) };
  const eye = eyeOpening(eyeball, centre);
  return { centre: [0, round(centre[1]), round(centre[2])], radii: radii.map(round), profile: marks, corner: [marks.mouth, cornerAz], eye };
}

/**
 * The left eye's opening, as directions from the face's centre (degrees):
 * the front of the eyeball, and how far the lids part round it (about the
 * eyeball's width across, two thirds of it up and down).
 */
function eyeOpening(eye: FitInput['eye'], centre: [number, number, number]): FaceFit['eye'] {
  if (!eye) return { at: [36, 22], half: [5, 9], centre: [0.034, 0.099, 0.083], radius: 0.015 };
  const [x, y, z] = [eye.centre[0] - centre[0], eye.centre[1] - centre[1], eye.centre[2] + eye.radius - centre[2]];
  const r = Math.hypot(x, y, z) || 1e-9;
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const deg = (m: number) => (Math.atan2(m, r) * RAD);
  const r4 = (v: number) => Math.round(v * 10000) / 10000 + 0;
  return { at: [r1(Math.asin(y / r) * RAD), r1(Math.atan2(x, z) * RAD)], half: [r1(deg(eye.radius * 0.65)), r1(deg(eye.radius * 1.05))], centre: [r4(eye.centre[0]), r4(eye.centre[1]), r4(eye.centre[2])], radius: r4(eye.radius) };
}
