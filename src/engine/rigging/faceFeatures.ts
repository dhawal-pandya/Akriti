import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Matrix3, Matrix4, Vector3, type SkinnedMesh } from 'three';
import type { FaceLandmarks } from './faceExpressions';
import { taubin, weldedNeighbours } from '../geometry/smoothing';

/**
 * Face features (Roadmap 2, Phase 13.5): the muzzle, brow ridge, jaw, nose
 * and cheeks, as sliders that reshape the face itself. Each is one morph,
 * made once per body from the face measured at rest (like the expressions):
 * smooth pushes round the eyes, brows, nose and mouth, scaled to the face.
 * They are shape values, so the fits (beards, marks, the mask) are measured
 * again on the reshaped face, and extra heads take them with the rest of
 * the sculpt.
 *
 * - muzzle (0 … 1): a vanara's face. The mouth and upper lip come forward as
 *   a rounded muzzle, the nose lies flat on top of it with wide nostrils, the
 *   brow ridge juts, the forehead slopes back, the chin recedes, and the
 *   cheeks fill out (Hanuman's jaw, *hanu*);
 * - brow: a heavier brow ridge (− smoother);
 * - jaw: a broader, heavier jaw and chin (− finer);
 * - nose: a broader nose (− narrower);
 * - cheeks: fuller cheeks (− hollower);
 * - noseCut, earsCut (0 … 1): the nose pressed back to a stump and the ears
 *   flat against the head, as Lakshmana cut Shurpanakha's (Valmiki, Aranya
 *   Kanda 18). The ears are found on the mesh itself: their outermost point,
 *   and the side of the head in front of them and behind.
 *
 * A soft face (Phase 13.7, your note: "most of the softness comes from the
 * facial features"):
 * - softFace (0 … 1): the hard planes of the stock face smoothed (the cheek
 *   hollows, the folds beside the nose and mouth, the cheekbone's edge, the
 *   jaw line) and the lower face filled out round the chin, so a V of a jaw
 *   becomes a rounder one. The eyes, lids, brows, nose, lips and ears keep
 *   their shape. The skin moves only in and out, so its texture stays put;
 * - eyesOpen: the upper lids raised off the eyes (− heavier lids), turned as
 *   the expressions turn them;
 * - browThickness: the brows thinner about their own middle line (+ heavier);
 * - lashes: the lash line thinner towards the lid and its wing shorter
 *   (+ heavier). These two reshape the brow mesh (which carries the lashes)
 *   and not the skin.
 *
 * The rest of the face (Phase 13.7, references in docs/references/faces.md):
 * - eyeSize, eyeSpacing, eyeTilt, eyeShape: the eye's region (lids, lashes,
 *   and for size and spacing the eyeball) scaled, slid, turned or reshaped
 *   about the eye's centre, so the lids stay on the eyeball either way;
 * - lips (fuller: taller about the line between them, and forward),
 *   mouthWidth, cheekbones; chinLength, chinForward, chinWidth; faceLength
 *   (the face below the eyes drawn down), faceWidth, forehead; noseLength,
 *   noseBridge, noseTip;
 * - young and old, driven by one Age slider (− young, + old), each a mix of
 *   the others (young: the soft face, fuller cheeks, larger eyes, a smaller
 *   nose, jaw and chin, a rounder forehead; old: thinner lips, a longer,
 *   drooping nose, hollower cheeks, heavier lids, a heavier brow) and, for
 *   old, its own: jowls over the jaw line, the fold from the nose to the
 *   mouth deepened under a sagging cheek, bags under the eyes, hollow
 *   temples, the outer brows lowered and the ears longer.
 */
export const FACE_FEATURES = [
  'muzzle', 'brow', 'jaw', 'nose', 'cheeks', 'noseCut', 'earsCut', 'softFace', 'eyesOpen', 'browThickness', 'lashes',
  'eyeSize', 'eyeSpacing', 'eyeTilt', 'eyeShape', 'lips', 'mouthWidth', 'cheekbones', 'chinLength', 'chinForward', 'chinWidth',
  'faceLength', 'faceWidth', 'forehead', 'noseLength', 'noseBridge', 'noseTip', 'young', 'old',
] as const;
export type FaceFeature = (typeof FACE_FEATURES)[number];
/** Morph names (`akriti:feat-<feature>`), set with the body's shape morphs. */
export const featureMorph = (f: FaceFeature) => `feat-${f}` as const;
export const FEATURE_MORPHS = FACE_FEATURES.map(featureMorph);
export type FeatureMorph = (typeof FEATURE_MORPHS)[number];

type V3 = [number, number, number];

/** A smooth push: full at `at`, fading over the radii (x, y, z); `flat` keeps it full further out, then falls faster. */
interface Push {
  at: V3;
  r: V3;
  d: V3;
  flat?: boolean;
}

/** The pushes of each feature at strength 1, on a face; `s` scales the face's measured size. */
function pushes(f: FaceLandmarks, feature: FaceFeature): Push[] {
  // Sizes below are for the stock masculine face (eyes 6.8 cm apart); other faces scale.
  const s = (f.eye.L[0] - f.eye.R[0]) / 0.0676;
  const eye = f.eye.L;
  const eyeX = f.eye.L[0];
  const out: Push[] = [];
  const both = (at: V3, r: V3, d: V3) => {
    out.push({ at, r, d });
    out.push({ at: [-at[0], at[1], at[2]], r, d: [-d[0], d[1], d[2]] });
  };
  const k = (v: V3): V3 => [v[0] * s, v[1] * s, v[2] * s];
  const browMid = (side: 'L' | 'R'): V3 => {
    const a = f.brow[`inner${side}`];
    const b = f.brow[`outer${side}`];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.002 * s, (a[2] + b[2]) / 2];
  };
  const browRidge = (amount: number) => {
    const m = browMid('L');
    both(m, k([0.022, 0.009, 0.02]), k([0, -0.002 * amount, 0.008 * amount]));
    out.push({ at: [0, f.brow.innerL[1], f.brow.innerL[2]], r: k([0.012, 0.01, 0.015]), d: k([0, 0, 0.005 * amount]) });
  };
  const cheeks = (amount: number) => both([eyeX + 0.004 * s, eye[1] - 0.032 * s, eye[2] + 0.005 * s], k([0.02, 0.018, 0.025]), k([0.006 * amount, 0, 0.006 * amount]));
  switch (feature) {
    case 'muzzle': {
      // The muzzle: the jaws and lips forward as one broad, round block.
      out.push({ at: [0, f.mouth[1] - 0.002 * s, f.mouth[2]], r: k([0.034, 0.036, 0.06]), d: k([0, -0.003, 0.04]), flat: true });
      // A deep lower jaw under it, the chin round.
      out.push({ at: [0, f.mouth[1] - 0.03 * s, f.mouth[2] - 0.01 * s], r: k([0.03, 0.02, 0.05]), d: k([0, -0.006, 0.02]), flat: true });
      // The upper lip long and round.
      out.push({ at: [0, f.mouth[1] + 0.012 * s, f.mouth[2] + 0.02 * s], r: k([0.022, 0.014, 0.02]), d: k([0, -0.003, 0.008]), flat: true });
      // The nose flat on top of it: the tip back and down, the bridge flat, the nostrils wide.
      out.push({ at: f.noseTip, r: k([0.016, 0.016, 0.022]), d: k([0, -0.003, -0.008]) });
      out.push({ at: [0, eye[1] - 0.01 * s, f.noseTip[2] - 0.03 * s], r: k([0.012, 0.018, 0.02]), d: k([0, 0, -0.006]) });
      both([0.012 * s, f.noseTip[1] - 0.008 * s, f.noseTip[2] - 0.012 * s], k([0.008, 0.008, 0.008]), k([0.004, 0, 0]));
      // A wide mouth.
      both(f.corner.L, k([0.01, 0.01, 0.012]), k([0.007, -0.002, 0]));
      // A jutting brow over a forehead that slopes back.
      browRidge(1.6);
      out.push({ at: [0, eye[1] + 0.05 * s, eye[2] + 0.02 * s], r: k([0.05, 0.025, 0.04]), d: k([0, 0, -0.012]) });
      cheeks(1.6);
      break;
    }
    case 'brow':
      browRidge(0.8);
      break;
    case 'jaw':
      out.push({ at: [0, f.mouth[1] - 0.04 * s, f.mouth[2] - 0.005 * s], r: k([0.022, 0.016, 0.03]), d: k([0, -0.004, 0.006]) });
      both([0.052 * s, f.mouth[1] - 0.025 * s, f.mouth[2] - 0.07 * s], k([0.02, 0.025, 0.03]), k([0.008, -0.003, 0]));
      break;
    case 'nose':
      both([0.012 * s, f.noseTip[1] - 0.008 * s, f.noseTip[2] - 0.012 * s], k([0.008, 0.009, 0.01]), k([0.005, 0, 0]));
      out.push({ at: f.noseTip, r: k([0.01, 0.01, 0.012]), d: k([0, -0.002, 0.002]) });
      break;
    case 'cheeks':
      cheeks(1);
      break;
    case 'softFace':
      // Beside the smoothing (`softFaceDisplacements`): the lower cheeks filled out; the jaw line between its
      // angle and the chin filled, so the face narrows to the chin as a U, not a V; the chin a little broader,
      // its point eased.
      both([eyeX * 0.95, f.mouth[1] - 0.012 * s, f.mouth[2] - 0.03 * s], k([0.02, 0.022, 0.026]), k([0.005, 0, 0.003]));
      both([0.033 * s, f.mouth[1] - 0.028 * s, f.mouth[2] - 0.04 * s], k([0.016, 0.014, 0.03]), k([0.007, -0.001, 0.001]));
      both([0.016 * s, f.mouth[1] - 0.04 * s, f.mouth[2] - 0.005 * s], k([0.012, 0.012, 0.02]), k([0.004, 0, 0]));
      // The chin a little shorter and less jutting.
      out.push({ at: [0, f.mouth[1] - 0.046 * s, f.mouth[2]], r: k([0.02, 0.012, 0.025]), d: k([0, 0.004, -0.0015]) });
      cheeks(0.6);
      break;
    case 'mouthWidth':
      // The corners out, following the face's curve back.
      both(f.corner.L, k([0.009, 0.008, 0.012]), k([0.006, 0, -0.0013]));
      break;
    case 'cheekbones':
      // High under the outer eye: out, up and forward.
      both([eyeX + 0.016 * s, eye[1] - 0.024 * s, eye[2] - 0.004 * s], k([0.016, 0.011, 0.02]), k([0.0055, 0.0013, 0.004]));
      break;
    case 'chinLength':
      out.push({ at: [0, f.mouth[1] - 0.045 * s, f.mouth[2] - 0.012 * s], r: k([0.03, 0.018, 0.035]), d: k([0, -0.008, 0.0007]), flat: true });
      break;
    case 'chinForward':
      out.push({ at: [0, f.mouth[1] - 0.04 * s, f.mouth[2] - 0.003 * s], r: k([0.02, 0.014, 0.02]), d: k([0, 0, 0.007]) });
      break;
    case 'chinWidth':
      both([0.017 * s, f.mouth[1] - 0.04 * s, f.mouth[2] - 0.01 * s], k([0.011, 0.013, 0.02]), k([0.007, 0, 0]));
      break;
    case 'forehead':
      out.push({ at: [0, eye[1] + 0.06 * s, eye[2]], r: k([0.055, 0.03, 0.04]), d: k([0, 0.005, 0.0075]) });
      break;
    case 'noseLength':
      out.push({ at: f.noseTip, r: k([0.012, 0.014, 0.014]), d: k([0, -0.005, 0.0017]) });
      break;
    case 'noseBridge':
      out.push({ at: [0, eye[1] - 0.008 * s, f.noseTip[2] - 0.022 * s], r: k([0.007, 0.016, 0.012]), d: k([0, 0, 0.0045]) });
      break;
    case 'noseTip':
      out.push({ at: f.noseTip, r: k([0.009, 0.009, 0.011]), d: k([0, 0.0035, -0.0006]) });
      break;
    case 'old': {
      // Its own (the rest is a mix of the other features, `AGE_MIX`). Jowls: the lower cheek settling over the jaw line.
      both([0.042 * s, f.mouth[1] - 0.03 * s, f.mouth[2] - 0.035 * s], k([0.014, 0.014, 0.02]), k([0.0025, -0.0065, 0]));
      // The fold from the nose's wing to the mouth's corner deepened, the cheek above it sagging forward and down.
      both([0.021 * s, f.mouth[1] + 0.01 * s, f.mouth[2] - 0.002 * s], k([0.0045, 0.013, 0.008]), k([0, 0, -0.0035]));
      both([0.03 * s, f.mouth[1] + 0.008 * s, f.mouth[2] - 0.012 * s], k([0.011, 0.012, 0.014]), k([0, -0.004, 0.003]));
      // Bags under the eyes.
      both([eyeX, eye[1] - 0.017 * s, eye[2] + 0.004 * s], k([0.011, 0.0045, 0.008]), k([0, -0.001, 0.0032]));
      // Hollow temples; the outer brows lowered.
      both([0.058 * s, eye[1] + 0.012 * s, eye[2] - 0.035 * s], k([0.012, 0.016, 0.016]), k([-0.0035, 0, 0]));
      const m = browMid('L');
      both([m[0] + 0.006 * s, m[1], m[2]], k([0.016, 0.008, 0.015]), k([0, -0.0018, 0]));
      break;
    }
    case 'noseCut':
    case 'earsCut':
    case 'eyesOpen':
    case 'browThickness':
    case 'lashes':
    case 'eyeSize':
    case 'eyeSpacing':
    case 'eyeTilt':
    case 'eyeShape':
    case 'lips':
    case 'faceLength':
    case 'faceWidth':
    case 'young':
      // Not pushes: worked out on the mesh (`cutDisplacements`, `browDisplacements`), by turning the lids, as
      // fields over the face (`addField`) or as a mix of the others (`AGE_MIX`).
      break;
  }
  return out;
}

/** Age (Phase 13.7) as a mix of the other features; old adds its own pushes besides. */
const AGE_MIX: Record<'young' | 'old', Partial<Record<FaceFeature, number>>> = {
  young: { softFace: 0.6, cheeks: 0.6, eyeSize: 0.45, jaw: -0.4, noseLength: -0.4, nose: -0.25, chinLength: -0.4, faceLength: -0.3, forehead: 0.4, lips: 0.2 },
  old: { lips: -0.6, noseLength: 0.6, noseTip: -0.35, cheeks: -0.5, eyesOpen: -0.4, brow: 0.3, faceLength: 0.3 },
};

/** The eye features (scaled, slid, turned or reshaped about the eye's centre): they keep the lids on the eyeball themselves. */
const EYE_REGION = new Set<FaceFeature>(['eyeSize', 'eyeSpacing', 'eyeTilt', 'eyeShape']);
/** How much the eye's region grows at Eye size 1; how far each eye moves out at Eye spacing 1 (m, on the stock face); the turn at Eye tilt 1 (radians). */
const EYE = { size: 0.2, spacing: 0.0045, tilt: 0.26, shape: { open: 0.24, corners: 0.07 } };

/**
 * Adds a field feature's displacement of `p` (at strength 1) to `d`: the eye's region, the lips, the face's
 * length and width. `eyeball`: `p` is on an eyeball, which only grows and slides with its eye.
 */
function addField(feature: FaceFeature, f: FaceLandmarks, p: Vector3, d: Vector3, eyeball = false): void {
  const s = (f.eye.L[0] - f.eye.R[0]) / 0.0676;
  if (EYE_REGION.has(feature)) {
    const side = p.x >= 0 ? 1 : -1;
    const c = side > 0 ? f.eye.L : f.eye.R;
    const r = f.eye.radius;
    const rel = new Vector3(p.x - c[0], p.y - c[1], p.z - c[2]);
    const dist = rel.length();
    // The lids and the skin round them all the way; none by the brows' tops, the temple or the nose's bridge.
    const w = eyeball ? 1 : 1 - smooth(feature === 'eyeTilt' ? 1.15 * r : 1.25 * r, feature === 'eyeTilt' ? 2 * r : 2.3 * r, dist);
    if (w <= 0) return;
    if (feature === 'eyeSize') d.addScaledVector(rel, EYE.size * w);
    else if (feature === 'eyeSpacing') d.x += side * EYE.spacing * s * w;
    else if (eyeball) return;
    else if (feature === 'eyeTilt') {
      // Turned about the eye's front-to-back axis: the outer corner up.
      d.x += -side * EYE.tilt * rel.y * w;
      d.y += side * EYE.tilt * rel.x * w;
    } else if (dist > 1e-6) {
      // Round: the lids open at their middle, the corners in a little; almond (−) the reverse. Moved along the eyeball.
      const across = Math.cos((Math.PI / 2) * Math.min(1, Math.abs(rel.x) / (1.3 * r)));
      const move = new Vector3(-Math.sign(rel.x) * EYE.shape.corners * r * (1 - across), Math.sign(rel.y) * EYE.shape.open * r * across * smooth(0, 0.3 * r, Math.abs(rel.y)), 0);
      const n = rel.clone().divideScalar(dist);
      move.addScaledVector(n, -move.dot(n));
      d.addScaledVector(move, w);
    }
    return;
  }
  if (eyeball) return;
  if (feature === 'lips') {
    // Taller about the line between them (which stays put, so the mouth stays closed), and forward.
    const cornerX = Math.abs(f.corner.L[0]);
    const across = 1 - smooth(cornerX * 0.55, cornerX * 1.1, Math.abs(p.x));
    const front = smooth(f.mouth[2] - 0.014 * s, f.mouth[2] - 0.005 * s, p.z);
    const rel = p.y - f.mouth[1];
    const w = across * front;
    if (w <= 0) return;
    d.y += 0.32 * rel * Math.exp(-((rel / (0.013 * s)) ** 4)) * w;
    d.z += 0.0028 * s * Math.exp(-((rel / (0.009 * s)) ** 2)) * w;
    return;
  }
  const eye = f.eye.L;
  if (feature === 'faceLength') {
    // The face below the eyes drawn down, most at the chin; the ears and the back of the head stay.
    const t = smooth(eye[1] - 0.012 * s, eye[1] - 0.087 * s, p.y);
    d.y -= 0.012 * s * t * smooth(eye[2] - 0.09 * s, eye[2] - 0.05 * s, p.z);
    return;
  }
  if (feature === 'faceWidth') {
    // Cheeks to jaw out to the sides, from the eyes down to the jaw line; the middle of the face stays.
    // Most across the cheeks, easing out slowly up the temples and down to the chin (no corner at either).
    const band = smooth(f.mouth[1] - 0.065 * s, f.mouth[1] - 0.025 * s, p.y) * (1 - smooth(eye[1] - 0.015 * s, eye[1] + 0.05 * s, p.y));
    // Clear of the eyes, so the lids stay on the eyeballs.
    const c = p.x >= 0 ? f.eye.L : f.eye.R;
    const clear = smooth(1.4 * f.eye.radius, 2.4 * f.eye.radius, Math.hypot(p.x - c[0], p.y - c[1], p.z - c[2]));
    d.x += Math.sign(p.x) * 0.008 * s * smooth(0.012 * s, 0.055 * s, Math.abs(p.x)) * band * clear * smooth(eye[2] - 0.11 * s, eye[2] - 0.06 * s, p.z);
  }
}

const FIELDS = new Set<FaceFeature>([...EYE_REGION, 'lips', 'faceLength', 'faceWidth']);

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The nose cut off, or the ears: figure-space displacements of every vertex at strength 1. */
function cutDisplacements(feature: 'noseCut' | 'earsCut', f: FaceLandmarks, positions: Float32Array, head: Float32Array): Float32Array {
  const s = (f.eye.L[0] - f.eye.R[0]) / 0.0676;
  const count = positions.length / 3;
  const out = new Float32Array(count * 3);
  const eye = f.eye.L;
  if (feature === 'noseCut') {
    // Everything of the nose in front of a plane a little before its root is pressed back onto it: a flat stump.
    const tip = f.noseTip;
    // About where the nose's wings join the cheeks: little is left standing.
    const plane = tip[2] - 0.022 * s;
    for (let i = 0; i < count; i++) {
      if (head[i]! <= 0.3) continue;
      const x = positions[i * 3]!;
      const y = positions[i * 3 + 1]!;
      const z = positions[i * 3 + 2]!;
      if (z <= plane) continue;
      const w = (1 - smooth(0.019 * s, 0.027 * s, Math.abs(x))) * smooth(tip[1] - 0.023 * s, tip[1] - 0.016 * s, y) * (1 - smooth(eye[1] - 0.024 * s, eye[1] - 0.01 * s, y));
      out[i * 3 + 2] = (plane - z) * w;
    }
    return out;
  }
  for (const ear of findEars(f, positions, head)) {
    const { k } = ear;
    for (let i = 0; i < count; i++) {
      if (head[i]! <= 0.3) continue;
      const kx = positions[i * 3]! * k;
      if (kx <= 0) continue;
      const dy = Math.abs(positions[i * 3 + 1]! - ear.y);
      const dz = positions[i * 3 + 2]! - ear.z;
      const w = (1 - smooth(0.032 * s, 0.04 * s, dy)) * (1 - smooth(0.024 * s, 0.032 * s, Math.abs(dz)));
      if (w <= 0) continue;
      // The head's side under the ear, between the side in front of it and behind it, just inside the skin.
      const side = earSide(ear, dz, s);
      if (kx > side) out[i * 3] = k * (side - kx) * w;
    }
  }
  return out;
}

/** An ear: its side (+1 left), the height and depth of its outermost point, and the head's side in front of it and behind it. */
interface Ear {
  k: 1 | -1;
  y: number;
  z: number;
  front: number;
  back: number;
}

/** The ears, found on the mesh: each one's outermost point behind the eyes about their height, and the head's side round it. */
function findEars(f: FaceLandmarks, positions: Float32Array, head: Float32Array): Ear[] {
  const s = (f.eye.L[0] - f.eye.R[0]) / 0.0676;
  const count = positions.length / 3;
  const eye = f.eye.L;
  const ears: Ear[] = [];
  for (const k of [1, -1] as const) {
    let best = -1;
    let reach = 0;
    for (let i = 0; i < count; i++) {
      if (head[i]! <= 0.5) continue;
      const kx = positions[i * 3]! * k;
      const y = positions[i * 3 + 1]!;
      if (kx > reach && y > eye[1] - 0.05 * s && y < eye[1] + 0.01 * s && positions[i * 3 + 2]! < eye[2] - 0.045 * s) {
        reach = kx;
        best = i;
      }
    }
    if (best < 0) continue;
    const earY = positions[best * 3 + 1]!;
    const earZ = positions[best * 3 + 2]!;
    /** The head's side at the ear's height, between two depths. */
    const sideAt = (z0: number, z1: number) => {
      let w = -Infinity;
      for (let i = 0; i < count; i++) {
        if (head[i]! <= 0.5) continue;
        const z = positions[i * 3 + 2]!;
        if (z >= z0 && z <= z1 && Math.abs(positions[i * 3 + 1]! - earY) < 0.012 * s) w = Math.max(w, positions[i * 3]! * k);
      }
      return w;
    };
    const front = sideAt(earZ + 0.028 * s, earZ + 0.04 * s);
    const back = sideAt(earZ - 0.04 * s, earZ - 0.028 * s);
    if (Number.isFinite(front) && Number.isFinite(back)) ears.push({ k, y: earY, z: earZ, front, back });
  }
  return ears;
}

/** The head's side under an ear, `dz` in front of its outermost point: between the side in front of it and behind, just inside the skin. */
function earSide(ear: Ear, dz: number, s: number): number {
  const t = Math.min(1, Math.max(0, (dz + 0.034 * s) / (0.068 * s)));
  return ear.back + (ear.front - ear.back) * t + 0.0005 * s;
}

/** Old (Phase 13.7): the ears a little longer, the lobes lower; what stands out from the head's side moves. */
function olderEars(f: FaceLandmarks, positions: Float32Array, head: Float32Array, out: Float32Array): void {
  const s = (f.eye.L[0] - f.eye.R[0]) / 0.0676;
  const count = positions.length / 3;
  for (const ear of findEars(f, positions, head)) {
    for (let i = 0; i < count; i++) {
      if (head[i]! <= 0.3) continue;
      const kx = positions[i * 3]! * ear.k;
      const y = positions[i * 3 + 1]!;
      const dz = positions[i * 3 + 2]! - ear.z;
      if (kx <= 0 || Math.abs(y - ear.y) > 0.04 * s || Math.abs(dz) > 0.032 * s) continue;
      const out1 = smooth(0, 0.004 * s, kx - earSide(ear, dz, s));
      if (out1 <= 0) continue;
      out[i * 3 + 1]! -= 0.0035 * s * smooth(ear.y + 0.008 * s, ear.y - 0.028 * s, y) * out1 * (1 - smooth(0.024 * s, 0.032 * s, Math.abs(dz)));
    }
  }
}

/** The eyelids at Eyes open 1 (radians; − opens the upper lid, lowers the lower one). */
const EYES_OPEN = { upper: (-14 * Math.PI) / 180, lower: (-4 * Math.PI) / 180 };
const X_AXIS = new Vector3(1, 0, 0);

/**
 * Adds to `out` how the eyelids move a point `p` when they turn over their
 * eyeballs (radians; + closes the upper lid and raises the lower one): skin
 * over the front of the eyeball out to a few millimetres beyond it, most at
 * the lid's edge, none past the corners of the eye.
 */
export function addLidTurn(p: Vector3, f: FaceLandmarks, upper: number, lower: number, out: Vector3): Vector3 {
  const rel = new Vector3();
  for (const c of [f.eye.L, f.eye.R]) {
    rel.set(p.x - c[0], p.y - c[1], p.z - c[2]);
    const dist = rel.length();
    if (dist > f.eye.radius + 0.009 || rel.z < -f.eye.radius * 0.2 || Math.abs(rel.x) > f.eye.radius * 1.6) continue;
    const angle = rel.y >= 0 ? upper : -lower;
    if (!angle) continue;
    const edge = Math.exp(-(((dist - f.eye.radius) / 0.0045) ** 2));
    const across = Math.max(0, 1 - (Math.abs(rel.x) / (f.eye.radius * 1.5)) ** 2);
    const t = angle * edge * across;
    if (Math.abs(t) < 1e-4) continue;
    // About the eye's left-right axis: + turns the front of the lid down.
    const moved = rel.clone().applyAxisAngle(X_AXIS, t);
    out.x += moved.x - rel.x;
    out.y += moved.y - rel.y;
    out.z += moved.z - rel.z;
  }
  return out;
}

/** Smoothing passes for the soft face (each a shrink and an inflate). */
const SOFT_FACE_PASSES = 30;

/**
 * The soft face's smoothing, at strength 1: the face's surface smoothed
 * (Taubin, so its volume stays) and the change kept only along the normal,
 * masked to the cheeks, jaw, chin, temples and forehead: off the eyes and
 * lids, the nose, the lips and the ears.
 */
function softFaceDisplacements(f: FaceLandmarks, positions: Float32Array, head: Float32Array, index: ArrayLike<number> | null): Float32Array {
  const s = (f.eye.L[0] - f.eye.R[0]) / 0.0676;
  const count = positions.length / 3;
  const out = new Float32Array(count * 3);
  const { weld, neighbours } = weldedNeighbours(positions, index);
  const nw = neighbours.length;
  const at = new Float32Array(nw * 3);
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) at[weld[i]! * 3 + k] = positions[i * 3 + k]!;
  // Normals of the welded surface (area-weighted).
  const normals = new Float32Array(nw * 3);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const corners = index ? index.length : count;
  for (let t = 0; t + 2 < corners; t += 3) {
    const ids = [0, 1, 2].map((k) => weld[index ? index[t + k]! : t + k]!);
    a.fromArray(at, ids[0]! * 3);
    b.fromArray(at, ids[1]! * 3).sub(a);
    c.fromArray(at, ids[2]! * 3).sub(a);
    b.cross(c);
    for (const id of ids) for (let k = 0; k < 3; k++) normals[id * 3 + k] = normals[id * 3 + k]! + b.getComponent(k);
  }
  const rest = at.slice();
  taubin(at, neighbours, SOFT_FACE_PASSES);
  const [eyeX, eyeY, eyeZ] = f.eye.L;
  const r = f.eye.radius;
  const cornerX = Math.abs(f.corner.L[0]);
  const n = new Vector3();
  for (let i = 0; i < count; i++) {
    const h = head[i]!;
    if (h <= 0.3) continue;
    const x = positions[i * 3]!;
    const y = positions[i * 3 + 1]!;
    const z = positions[i * 3 + 2]!;
    const ax = Math.abs(x);
    let m = smooth(0.4, 0.9, h);
    // The face, not the back of the head; the ears out.
    m *= smooth(eyeZ - 0.09 * s, eyeZ - 0.06 * s, z);
    m *= 1 - smooth(eyeX + 0.024 * s, eyeX + 0.032 * s, ax) * (1 - smooth(eyeZ - 0.05 * s, eyeZ - 0.035 * s, z));
    // The eyes, their lids and the brows over them.
    for (const e of [f.eye.L, f.eye.R]) m *= smooth(r + 0.005 * s, r + 0.014 * s, Math.hypot(x - e[0], y - e[1], z - e[2]));
    // The lips.
    const u = (x / (cornerX + 0.003 * s)) ** 2 + ((y - f.mouth[1]) / (0.0095 * s)) ** 2;
    m *= smooth(1, 1.7, u);
    // The nose, from its root between the eyes to under its wings.
    m *= 1 - (1 - smooth(0.015 * s, 0.023 * s, ax)) * smooth(f.noseTip[1] - 0.019 * s, f.noseTip[1] - 0.011 * s, y) * (1 - smooth(eyeY + 0.004 * s, eyeY + 0.014 * s, y));
    if (m <= 1e-3) continue;
    const id = weld[i]! * 3;
    n.fromArray(normals, id).normalize();
    const along = ((at[id]! - rest[id]!) * n.x + (at[id + 1]! - rest[id + 1]!) * n.y + (at[id + 2]! - rest[id + 2]!) * n.z) * m;
    out[i * 3] = n.x * along;
    out[i * 3 + 1] = n.y * along;
    out[i * 3 + 2] = n.z * along;
  }
  return out;
}

/**
 * The brow mesh's own features, at strength 1 (heavier; the sliders' −
 * thins them): its pieces are the two brows and the two lash lines, told
 * apart by height (a brow sits well above its eye).
 * - browThickness: each brow 60% thicker about its middle line, found per
 *   sliver across it;
 * - lashes: each lash line 65% thicker away from the lid's edge (the lowest
 *   point of the upper line per sliver, the highest of the lower), and the
 *   wing past the eye's outer corner half as long again.
 */
function browDisplacements(feature: 'browThickness' | 'lashes', f: FaceLandmarks, positions: Float32Array, index: ArrayLike<number> | null): Float32Array {
  const s = (f.eye.L[0] - f.eye.R[0]) / 0.0676;
  const count = positions.length / 3;
  const out = new Float32Array(count * 3);
  const { weld, neighbours } = weldedNeighbours(positions, index);
  // The pieces: connected parts of the welded mesh.
  const piece = new Int32Array(neighbours.length).fill(-1);
  let pieces = 0;
  for (let v = 0; v < neighbours.length; v++) {
    if (piece[v]! >= 0) continue;
    const stack = [v];
    piece[v] = pieces;
    while (stack.length) for (const u of neighbours[stack.pop()!]!) if (piece[u]! < 0) (piece[u] = pieces), stack.push(u);
    pieces++;
  }
  const members: number[][] = Array.from({ length: pieces }, () => []);
  for (let i = 0; i < count; i++) members[piece[weld[i]!]!]!.push(i);
  const bin = 0.0015 * s;
  for (const list of members) {
    if (!list.length) continue;
    const meanX = list.reduce((acc, i) => acc + positions[i * 3]!, 0) / list.length;
    const meanY = list.reduce((acc, i) => acc + positions[i * 3 + 1]!, 0) / list.length;
    const eye = meanX >= 0 ? f.eye.L : f.eye.R;
    const isBrow = meanY > eye[1] + 0.009 * s;
    if ((feature === 'browThickness') !== isBrow) continue;
    // Per sliver across the piece (by x): the lowest and highest point, of the upper and lower parts apart.
    const lows = new Map<string, number>();
    const highs = new Map<string, number>();
    const key = (i: number) => {
      const part = feature === 'lashes' && positions[i * 3 + 1]! < eye[1] ? 'lo' : 'up';
      return `${part}:${Math.round(positions[i * 3]! / bin)}`;
    };
    for (const i of list) {
      const k = key(i);
      const y = positions[i * 3 + 1]!;
      lows.set(k, Math.min(lows.get(k) ?? Infinity, y));
      highs.set(k, Math.max(highs.get(k) ?? -Infinity, y));
    }
    const side = Math.sign(eye[0]) || 1;
    const wingStart = Math.abs(eye[0]) + f.eye.radius * 0.8;
    const root = eye[1] + f.eye.radius * 0.25;
    for (const i of list) {
      const k = key(i);
      const x = positions[i * 3]!;
      const y = positions[i * 3 + 1]!;
      if (feature === 'browThickness') {
        out[i * 3 + 1] = (y - (lows.get(k)! + highs.get(k)!) / 2) * 0.6;
        continue;
      }
      const edge = k.startsWith('lo') ? highs.get(k)! : lows.get(k)!;
      out[i * 3 + 1] = (y - edge) * 0.65;
      const o = Math.abs(x) - wingStart;
      if (o > 0) {
        const w = smooth(0, 0.004 * s, o);
        out[i * 3] = side * o * 0.5 * w;
        out[i * 3 + 1] = out[i * 3 + 1]! + (y - root) * 0.5 * w;
      }
    }
  }
  return out;
}

/** The mesh a feature reshapes: the body's skin, or the brow mesh (the brows and the lash lines); its triangles. */
export interface FeatureMesh {
  /** The eyeballs (Phase 13.7) take only the eye's size and spacing. */
  part: 'skin' | 'brows' | 'eyes';
  index: ArrayLike<number> | null;
}

/**
 * Figure-space displacements (metres) of every vertex for a feature at
 * strength 1. Nothing that starts outside an eyeball ends up inside it.
 */
export function featureDisplacements(feature: FaceFeature, f: FaceLandmarks, positions: Float32Array, head: Float32Array, mesh: FeatureMesh = { part: 'skin', index: null }): Float32Array {
  const mix: Partial<Record<FaceFeature, number>> = feature === 'young' || feature === 'old' ? AGE_MIX[feature] : { [feature]: 1 };
  if (mesh.part === 'eyes') {
    // The eyeballs grow and slide with their eyes, and nothing else.
    const out = new Float32Array(positions.length);
    const p = new Vector3();
    const d = new Vector3();
    const sum = new Vector3();
    for (let i = 0; i < positions.length / 3; i++) {
      p.fromArray(positions, i * 3);
      sum.set(0, 0, 0);
      for (const [g, w] of Object.entries(mix) as [FaceFeature, number][]) {
        addField(g, f, p, d.set(0, 0, 0), true);
        sum.addScaledVector(d, w);
      }
      sum.toArray(out, i * 3);
    }
    return out;
  }
  if (feature !== 'young' && feature !== 'old') return ownDisplacements(feature, f, positions, head, mesh);
  // Age: a mix of the other features, and old's own pushes and ears.
  const out = feature === 'old' ? ownDisplacements('old', f, positions, head, mesh) : new Float32Array(positions.length);
  if (feature === 'old' && mesh.part === 'skin') olderEars(f, positions, head, out);
  for (const [g, w] of Object.entries(mix) as [FaceFeature, number][]) {
    const part = ownDisplacements(g, f, positions, head, mesh);
    for (let i = 0; i < out.length; i++) out[i]! += part[i]! * w;
  }
  return out;
}

/** One feature's own displacements (not a mix). */
function ownDisplacements(feature: FaceFeature, f: FaceLandmarks, positions: Float32Array, head: Float32Array, mesh: FeatureMesh): Float32Array {
  if (feature === 'noseCut' || feature === 'earsCut') return cutDisplacements(feature, f, positions, head);
  if (feature === 'browThickness' || feature === 'lashes') return mesh.part === 'brows' ? browDisplacements(feature, f, positions, mesh.index) : new Float32Array(positions.length);
  const smoothed = feature === 'softFace' && mesh.part === 'skin' ? softFaceDisplacements(f, positions, head, mesh.index) : null;
  const lid = new Vector3();
  const field = new Vector3();
  const isField = FIELDS.has(feature);
  const list = pushes(f, feature);
  const count = positions.length / 3;
  const out = new Float32Array(count * 3);
  const eyes = [new Vector3(...f.eye.L), new Vector3(...f.eye.R)];
  const clearance = f.eye.radius + 0.0006;
  const p = new Vector3();
  const q = new Vector3();
  const c = new Vector3();
  for (let i = 0; i < count; i++) {
    const h = head[i]!;
    if (h <= 0.01) continue;
    p.fromArray(positions, i * 3);
    let dx = 0;
    let dy = 0;
    let dz = 0;
    for (const push of list) {
      const e = ((p.x - push.at[0]) / push.r[0]) ** 2 + ((p.y - push.at[1]) / push.r[1]) ** 2 + ((p.z - push.at[2]) / push.r[2]) ** 2;
      if (e > 7) continue;
      const w = Math.exp(push.flat ? -e * e : -e);
      dx += push.d[0] * w;
      dy += push.d[1] * w;
      dz += push.d[2] * w;
    }
    if (feature === 'eyesOpen') {
      addLidTurn(p, f, EYES_OPEN.upper, EYES_OPEN.lower, lid.set(0, 0, 0));
      dx += lid.x;
      dy += lid.y;
      dz += lid.z;
    }
    if (isField) {
      addField(feature, f, p, field.set(0, 0, 0));
      dx += field.x;
      dy += field.y;
      dz += field.z;
    }
    q.set(p.x + dx * h, p.y + dy * h, p.z + dz * h);
    // The smoothing is masked already (and by the head's weight).
    if (smoothed) q.add(lid.fromArray(smoothed, i * 3));
    // The eye's own features move the lids with the eyeball (or along it), so they are not held off it here.
    if (!EYE_REGION.has(feature))
      for (const centre of eyes) {
        const before = p.distanceTo(centre);
        const floor = Math.min(before, clearance);
        c.copy(q).sub(centre);
        if (before < f.eye.radius * 0.98 || c.z < -f.eye.radius * 0.5 || c.length() >= floor) continue;
        q.copy(centre).add(c.setLength(floor));
      }
    out[i * 3] = q.x - p.x;
    out[i * 3 + 1] = q.y - p.y;
    out[i * 3 + 2] = q.z - p.z;
  }
  return out;
}

/** Adds the feature morphs to a mesh (once per geometry). `positions` and `head`: its vertices in figure space at rest and their head weights. */
export function addFeatureMorphs(mesh: SkinnedMesh, toFigure: Matrix4, f: FaceLandmarks, positions: Float32Array, head: Float32Array, part: FeatureMesh['part'] = 'skin'): void {
  const geo = mesh.geometry;
  if (geo.userData.akritiFeatureMorphs) {
    mesh.updateMorphTargets();
    return;
  }
  const pos = geo.getAttribute('position');
  const count = pos.count;
  const toGeo = new Matrix3().setFromMatrix4(new Matrix4().multiplyMatrices(toFigure, mesh.matrixWorld)).invert();
  const normalsWith = (offset: Float32Array | null) => {
    const g = new BufferGeometry();
    const a = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) a[i] = (pos.array as ArrayLike<number>)[i]! + (offset ? offset[i]! : 0);
    g.setAttribute('position', new BufferAttribute(a, 3));
    if (geo.index) g.setIndex(geo.index);
    g.computeVertexNormals();
    return g.getAttribute('normal').array as Float32Array;
  };
  const base = normalsWith(null);
  const morphPositions = (geo.morphAttributes.position ??= []);
  const morphNormals = (geo.morphAttributes.normal ??= []);
  while (morphNormals.length < morphPositions.length) morphNormals.unshift(new Float32BufferAttribute(new Float32Array(count * 3), 3));
  const d = new Vector3();
  for (const feature of FACE_FEATURES) {
    const fig = featureDisplacements(feature, f, positions, head, { part, index: geo.index ? (geo.index.array as ArrayLike<number>) : null });
    // The eyeballs carry only the features that move them (their size and spacing, and young).
    if (part === 'eyes' && fig.every((v) => v === 0)) continue;
    const local = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) d.fromArray(fig, i * 3).applyMatrix3(toGeo).toArray(local, i * 3);
    const shaped = normalsWith(local);
    const dn = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) dn[i] = shaped[i]! - base[i]!;
    const pa = new Float32BufferAttribute(local, 3);
    pa.name = `akriti:${featureMorph(feature)}`;
    const na = new Float32BufferAttribute(dn, 3);
    na.name = pa.name;
    morphPositions.push(pa);
    morphNormals.push(na);
  }
  geo.morphTargetsRelative = true;
  geo.userData.akritiFeatureMorphs = true;
  mesh.updateMorphTargets();
}
