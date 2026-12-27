import { BufferAttribute, Matrix3, Matrix4, Vector3, type SkinnedMesh } from 'three';
import type { FaceLandmarks } from './faceExpressions';
import type { RigBinding } from './rigBinding';

/**
 * Where the face and body colours go (Roadmap 2, Phase 9.5): a weight per
 * vertex for each part, worked out once per body at rest and stored on the
 * shared geometry (extra arms copy it with the rest of their vertices).
 *
 * - x: the lips, an oval between the mouth's corners;
 * - y: the eyelids: the upper lid over the eyeball, and a thin line of the
 *   lower lid at the lashes;
 * - z: the palms and the palm side of the fingers, and the fingertips (the
 *   last joint of every finger; lighter on the back);
 * - w: the soles, stored as 1 − weight. A mesh without the attribute reads
 *   (0, 0, 0, 1) in the shader, which is then "no part" rather than "sole".
 *
 * And in `akritiFace`, the bare face (Phase 13.5): an oval from above the
 * brows to under the mouth, cheek to cheek, fading at its edge.
 */
export const REGION_ATTRIBUTE = 'akritiRegion';
/** The bare face's weight (Phase 13.5), one per vertex: a second attribute, the first being full. */
export const FACE_REGION_ATTRIBUTE = 'akritiFace';

const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The palm's outward direction for one hand, in figure space at rest (from the bones). */
export function palmNormal(binding: RigBinding, side: 'L' | 'R', toFigureFromRoot: Matrix4): Vector3 | null {
  const at = (id: string) => {
    const m = binding.restInRoot.get(id as never);
    return m ? new Vector3().setFromMatrixPosition(m).applyMatrix4(toFigureFromRoot) : null;
  };
  const hand = at(`hand.${side}`);
  const middle = at(`middle1.${side}`);
  const index = at(`index1.${side}`);
  const pinky = at(`pinky1.${side}`);
  const thumb = at(`thumb2.${side}`);
  if (!hand || !middle || !index || !pinky || !thumb) return null;
  const along = middle.clone().sub(hand);
  const across = index.clone().sub(pinky);
  const n = new Vector3().crossVectors(along, across).normalize();
  // The thumb sits on the palm side of the hand's plane.
  if (n.dot(thumb.clone().sub(hand)) < 0) n.negate();
  return n;
}

/**
 * Adds the part weights to a body's geometry (once). `face` may be null (no
 * lips or lids then). Returns the weights (4 per vertex).
 */
export function addRegionWeights(body: SkinnedMesh, binding: RigBinding, face: FaceLandmarks | null, toFigure: Matrix4): Float32Array {
  const geo = body.geometry;
  const existing = geo.getAttribute(REGION_ATTRIBUTE);
  if (existing) return existing.array as Float32Array;
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const si = geo.getAttribute('skinIndex');
  const sw = geo.getAttribute('skinWeight');
  const count = pos.count;
  const out = new Float32Array(count * 4);
  const bare = new Float32Array(count);
  const M = new Matrix4().multiplyMatrices(toFigure, body.matrixWorld);
  const N = new Matrix3().getNormalMatrix(M);
  const fromRoot = new Matrix4().multiplyMatrices(toFigure, binding.root.matrixWorld);

  // Skin weight of a set of joints, per vertex.
  const boneIndex = (id: string) => body.skeleton.bones.findIndex((b) => b === binding.bones.get(id as never));
  const indices = (ids: string[]) => new Set(ids.map(boneIndex).filter((i) => i >= 0));
  const weightOf = (set: Set<number>, v: number) => {
    if (!si || !sw) return 0;
    let w = 0;
    for (let k = 0; k < 4; k++) if (set.has(si.getComponent(v, k))) w += sw.getComponent(v, k);
    return w;
  };
  const head = indices(['head']);
  const sides = (['L', 'R'] as const).map((side) => ({
    tips: indices(FINGERS.map((f) => `${f}3.${side}`)),
    palm: indices([`hand.${side}`, ...FINGERS.flatMap((f) => [`${f}1.${side}`, `${f}2.${side}`])]),
    palmNormal: palmNormal(binding, side, fromRoot),
    foot: indices([`foot.${side}`, `toes.${side}`]),
  }));

  const p = new Vector3();
  const n = new Vector3();
  const rel = new Vector3();
  const eyes = face ? [new Vector3(...face.eye.L), new Vector3(...face.eye.R)] : [];
  const halfMouth = face ? Math.abs(face.corner.L[0] - face.corner.R[0]) / 2 : 0;
  // The bare face: an oval from above the brows to the chin, cheek to cheek, on the front of the head.
  const eyeX = face ? face.eye.L[0] : 0;
  const faceTop = face ? face.eye.L[1] + 0.035 : 0;
  const faceBottom = face ? face.mouth[1] - 0.05 : 0;
  const faceFront = face ? face.eye.L[2] - 0.035 : 0;
  for (let v = 0; v < count; v++) {
    p.fromBufferAttribute(pos, v).applyMatrix4(M);
    if (nor) n.fromBufferAttribute(nor, v).applyMatrix3(N).normalize();
    let lips = 0;
    let lids = 0;
    let bareFace = 0;
    if (face && weightOf(head, v) > 0.5) {
      if (p.z > faceFront - 0.02) {
        const cy = (faceTop + faceBottom) / 2;
        const ex = p.x / (eyeX * 1.75);
        const ey = (p.y - cy) / ((faceTop - faceBottom) / 2);
        bareFace = (1 - smooth(0.7, 1, ex * ex + ey * ey)) * smooth(faceFront - 0.02, faceFront + 0.005, p.z);
      }
      // Lips: an oval between the corners, deeper below the line between the lips than above it.
      if (p.z > face.mouth[2] - 0.012 && halfMouth > 0) {
        const dy = p.y - face.mouth[1];
        const ex = p.x / (halfMouth * 1.04);
        const ey = dy / (halfMouth * (dy >= 0 ? 0.38 : 0.52));
        lips = 1 - smooth(0.5, 1, ex * ex + ey * ey);
      }
      // Lids: the skin just off the eyeball, near the opening, fading outwards.
      for (const c of eyes) {
        rel.copy(p).sub(c);
        const dist = rel.length();
        const r = face.eye.radius;
        if (dist < r * 0.98 || dist > r + 0.01 || rel.z < -r * 0.15 || Math.abs(rel.x) > r * 1.4) continue;
        const across = Math.max(0, 1 - (Math.abs(rel.x) / (r * 1.35)) ** 2);
        // The upper lid: the skin over the eyeball up to the fold. The lower lid: only next to the lashes.
        const w = rel.y >= 0 ? Math.exp(-(((dist - r - 0.0025) / 0.005) ** 2)) : rel.y > -r * 0.55 ? 0.6 * Math.exp(-(((dist - r - 0.001) / 0.0022) ** 2)) : 0;
        lids = Math.max(lids, w * across);
      }
    }
    let hands = 0;
    let feet = 0;
    for (const s of sides) {
      const facing = s.palmNormal && nor ? smooth(0.2, 0.7, n.dot(s.palmNormal)) : 0;
      hands = Math.max(hands, Math.min(1, weightOf(s.tips, v) * 1.3) * (0.4 + 0.6 * facing));
      hands = Math.max(hands, weightOf(s.palm, v) * facing);
      if (nor) feet = Math.max(feet, weightOf(s.foot, v) * smooth(0.35, 0.8, -n.y));
    }
    const unit = (x: number) => Math.min(1, Math.max(0, x));
    out[v * 4] = unit(lips);
    out[v * 4 + 1] = unit(lids);
    out[v * 4 + 2] = unit(hands);
    out[v * 4 + 3] = 1 - unit(feet);
    bare[v] = unit(bareFace);
  }
  geo.setAttribute(REGION_ATTRIBUTE, new BufferAttribute(out, 4));
  geo.setAttribute(FACE_REGION_ATTRIBUTE, new BufferAttribute(bare, 1));
  return out;
}

/**
 * Where the body's own head is hidden when a head of another kind is worn
 * (a vanara's, Phase 13.5): the skin that moves with the head bone, from
 * where the head bone carries half of it (the band round the neck the worn
 * head's collar covers). Stored once on the geometry as `akritiHide`; each
 * figure's skin material decides whether to hide it.
 */
export function addHideWeights(body: SkinnedMesh, binding: RigBinding): void {
  const geo = body.geometry;
  if (geo.getAttribute(HIDE_WEIGHTS)) return;
  const si = geo.getAttribute('skinIndex');
  const sw = geo.getAttribute('skinWeight');
  const n = geo.getAttribute('position').count;
  const out = new Float32Array(n);
  const head = body.skeleton.bones.indexOf(binding.bones.get('head')!);
  if (si && sw && head >= 0)
    for (let i = 0; i < n; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === head) w += sw.getComponent(i, k);
      // A narrow ramp, so the line is clean between vertices: a little above the half-way weight, where the
      // head form's collar (built to cover from below the half-way line up) always covers it.
      out[i] = Math.min(1, Math.max(0, (w - 0.58) / 0.16));
    }
  geo.setAttribute(HIDE_WEIGHTS, new BufferAttribute(out, 1));
}
const HIDE_WEIGHTS = 'akritiHide';
