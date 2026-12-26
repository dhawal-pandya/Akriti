import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Matrix3, Matrix4, Vector3, type SkinnedMesh } from 'three';
import type { FaceLandmarks } from './faceExpressions';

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
 * - cheeks: fuller cheeks (− hollower).
 */
export const FACE_FEATURES = ['muzzle', 'brow', 'jaw', 'nose', 'cheeks'] as const;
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
  }
  return out;
}

/**
 * Figure-space displacements (metres) of every vertex for a feature at
 * strength 1. Nothing that starts outside an eyeball ends up inside it.
 */
export function featureDisplacements(feature: FaceFeature, f: FaceLandmarks, positions: Float32Array, head: Float32Array): Float32Array {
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
    q.set(p.x + dx * h, p.y + dy * h, p.z + dz * h);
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
export function addFeatureMorphs(mesh: SkinnedMesh, toFigure: Matrix4, f: FaceLandmarks, positions: Float32Array, head: Float32Array): void {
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
    const fig = featureDisplacements(feature, f, positions, head);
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
