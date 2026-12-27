import { Quaternion, Vector3, type SkinnedMesh } from 'three';
import type { BodyProbe } from '../rigging/bodyProbe';
import type { Pose } from '../../types/pose';
import { RING_STATIONS, RING_STATION_IDS, type RingStation, type RingStationSpec } from '../../data/assets/ringFits';

/** Joints whose skin the garlands and hair drape against (torso, neck, head, shoulders, hips). */
export const DRAPE_JOINTS = ['pelvis', 'spine1', 'spine2', 'spine3', 'neck', 'head', 'clavicle.L', 'clavicle.R', 'upperArm.L', 'upperArm.R', 'thigh.L', 'thigh.R'];

/** Finger and palm joints of the left hand that close round a held shaft. */
export const GRIP_GROUPS = ['hand', 'index1', 'index2', 'index3', 'middle1', 'middle2', 'middle3', 'ring1', 'ring2', 'ring3', 'pinky1', 'pinky2', 'pinky3', 'thumb1', 'thumb2', 'thumb3'];

export type V3 = [number, number, number];

/**
 * Everything the fitters need from a body, as plain arrays (structured-clone
 * safe, so it can be posted to a Web Worker). Measured on the rest pose,
 * except `grip`, measured with the hand closed in the body's Grip shape.
 */
export interface FitInput {
  /** Rest positions of the joints the fitters use, in spine3 units (figure space divided by spine3's shape size). */
  joints: { spine3: V3; neck: V3; head: V3 };
  /** Head size relative to the chest's (a reshaped head): skull data is in head units, the skin field in chest units. */
  headScale: number;
  /** Torso skin around the neck: [px, py, pz, nx, ny, nz] per point; positions relative to spine3. */
  surface: Float64Array;
  /** Head and neck skin (weight ≥ 0.3), relative to the head joint. */
  headVerts: Float64Array;
  /** Head skin (weight ≥ 0.5), relative to the head joint. */
  headCore: Float64Array;
  /** The neck's skin (Phase 13.5): triangles, each corner [x, y, z, head weight], relative to the head joint, head units. */
  neckTris: Float64Array;
  /** Left hand, in the hand frame: the palm centre and index tip at rest, and the closed Grip's skin per joint. */
  hand: { palm: V3; tip: V3; grip: Record<string, Float64Array> };
  /** The skin's cross-section at each ring station (Phase 11), in the station joint's frame and units. */
  rings: Record<RingStation, { points: Float64Array; centre: V3; axis: V3; ref: V3 }>;
  /** The skin's triangles about the face and throat (Phase 11 beards), 9 numbers each, relative to the head joint, head units. */
  faceTris: Float64Array;
  /** The torso's skin triangles (Phase 11 marks), 9 numbers each, relative to spine3, chest units; and the heights to measure. */
  torso: { tris: Float64Array; from: number; to: number };
  /** The left eyeball (Phase 13.5): its centre relative to the head joint and its radius, head units; null without eyeballs. */
  eye: { centre: V3; radius: number } | null;
}

const flat = (vs: readonly Vector3[], origin: Vector3) => {
  const out = new Float64Array(vs.length * 3);
  vs.forEach((v, i) => {
    out[i * 3] = v.x - origin.x;
    out[i * 3 + 1] = v.y - origin.y;
    out[i * 3 + 2] = v.z - origin.z;
  });
  return out;
};
const v3 = (v: Vector3): V3 => [v.x, v.y, v.z];

/** The torso skin garlands and hair drape against (rest pose), relative to spine3: see `FitInput.surface`. */
export function drapeSurface(probe: BodyProbe, chestSize = 1): Float64Array {
  probe.set({}, [0, 0, 0]);
  const spine3 = probe.pos('spine3');
  const pts = DRAPE_JOINTS.flatMap((j) => probe.restSurfaceOf(j, 0.2));
  const surface = new Float64Array(pts.length * 6);
  const k = 1 / chestSize;
  pts.forEach((s, i) => {
    surface.set([(s.p.x - spine3.x) * k, (s.p.y - spine3.y) * k, (s.p.z - spine3.z) * k, s.n.x, s.n.y, s.n.z], i * 6);
  });
  return surface;
}

/**
 * The skin's cross-section across a bone at a ring station: where the body's
 * triangles (those skinned to the station's parts) cut the plane through the
 * station, square to the bone. In the joint's frame (figure axes, origin at
 * the joint), divided by the joint's shape size. The probe must be at rest.
 */
export function ringSection(probe: BodyProbe, station: RingStation, size = 1): FitInput['rings'][RingStation] {
  const spec: RingStationSpec = RING_STATIONS[station];
  const j = probe.pos(spec.joint);
  const c = probe.pos(spec.child);
  // Square to the bone, or to the figure's up (level), or tilted from level, high on the left.
  const tilt = ((spec.tilt ?? 0) * Math.PI) / 180;
  const axis = spec.tilt != null ? new Vector3(-Math.sin(tilt), Math.cos(tilt), 0) : spec.level ? new Vector3(0, 1, 0) : c.clone().sub(j).normalize();
  const centre = j.clone().lerp(c, spec.t);
  const ref = new Vector3(0, 0, 1).addScaledVector(axis, -axis.z);
  if (ref.lengthSq() < 1e-6) ref.set(0, 1, 0).addScaledVector(axis, -axis.y);
  ref.normalize();
  const indices = [...new Set(spec.parts.flatMap((part) => probe.vertexIndices(part, 0.05)))];
  const at = new Map<number, Vector3>();
  probe.vertices(indices).forEach((v, i) => at.set(indices[i]!, v));
  const index = probe.body.geometry.getIndex();
  const pts: Vector3[] = [];
  const side = (v: Vector3) => v.clone().sub(centre).dot(axis);
  if (index)
    for (let t = 0; t < index.count; t += 3) {
      const tri = [index.getX(t), index.getX(t + 1), index.getX(t + 2)].map((v) => at.get(v));
      if (tri.some((v) => !v)) continue;
      const d = tri.map((v) => side(v!));
      for (let e = 0; e < 3; e++) {
        const a = d[e]!;
        const b = d[(e + 1) % 3]!;
        if ((a < 0) === (b < 0)) continue;
        pts.push(tri[e]!.clone().lerp(tri[(e + 1) % 3]!, a / (a - b)));
      }
    }
  const k = 1 / size;
  return {
    points: flat(pts.map((p) => p.clone().sub(j).multiplyScalar(k)), new Vector3()),
    centre: v3(centre.clone().sub(j).multiplyScalar(k)),
    axis: v3(axis),
    ref: v3(ref),
  };
}

/** The skin's triangles about the face and throat (rest pose), relative to the head joint, divided by `size`. */
export function faceTriangles(probe: BodyProbe, size = 1): Float64Array {
  const head = probe.pos('head');
  const indices = [...new Set(['head', 'neck'].flatMap((part) => probe.vertexIndices(part, 0.05)))];
  const at = new Map<number, Vector3>();
  probe.vertices(indices).forEach((v, i) => at.set(indices[i]!, v.clone().sub(head).divideScalar(size)));
  const index = probe.body.geometry.getIndex();
  const out: number[] = [];
  if (index)
    for (let t = 0; t < index.count; t += 3) {
      const tri = [index.getX(t), index.getX(t + 1), index.getX(t + 2)].map((v) => at.get(v));
      if (tri.some((v) => !v)) continue;
      // The front of the head and the throat: not the back of the skull, nor above the brows.
      if (tri.every((v) => v!.z < -0.05) || tri.every((v) => v!.y > 0.2)) continue;
      for (const v of tri) out.push(v!.x, v!.y, v!.z);
    }
  return Float64Array.from(out);
}

/**
 * The neck's skin at rest (Phase 13.5), from under the skull down to the
 * shoulders' slope, relative to the head joint and divided by `size`: each
 * triangle's corners as [x, y, z, head weight].
 */
export function neckTriangles(probe: BodyProbe, size = 1): Float64Array {
  const head = probe.pos('head');
  const indices = [...new Set(['head', 'neck', 'spine3', 'clavicle.L', 'clavicle.R'].flatMap((part) => probe.vertexIndices(part, 0.05)))];
  const at = new Map<number, Vector3>();
  probe.vertices(indices).forEach((v, i) => at.set(indices[i]!, v.clone().sub(head).divideScalar(size)));
  const bone = probe.body.skeleton.bones.indexOf(probe.binding.bones.get('head')!);
  const si = probe.body.geometry.getAttribute('skinIndex');
  const sw = probe.body.geometry.getAttribute('skinWeight');
  const weight = (v: number) => {
    let w = 0;
    for (let k = 0; k < 4; k++) if (si.getComponent(v, k) === bone) w += sw.getComponent(v, k);
    return w;
  };
  const index = probe.body.geometry.getIndex();
  const out: number[] = [];
  if (index)
    for (let t = 0; t < index.count; t += 3) {
      const ids = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
      const tri = ids.map((v) => at.get(v));
      if (tri.some((v) => !v)) continue;
      // Within the rings' heights, and the neck rather than the shoulders.
      if (tri.every((v) => v!.y > 0.07 || v!.y < -0.08) || tri.some((v) => Math.hypot(v!.x, v!.z + 0.012) > 0.15)) continue;
      tri.forEach((v, k) => out.push(v!.x, v!.y, v!.z, weight(ids[k]!)));
    }
  return Float64Array.from(out);
}

/** The torso's skin (pelvis to the base of the neck, not the arms) at rest, relative to spine3, divided by `size`. */
export function torsoTriangles(probe: BodyProbe, size = 1): FitInput['torso'] {
  const spine3 = probe.pos('spine3');
  const parts = ['pelvis', 'spine1', 'spine2', 'spine3', 'clavicle.L', 'clavicle.R', 'neck'];
  const indices = [...new Set(parts.flatMap((part) => probe.vertexIndices(part, 0.3)))];
  const at = new Map<number, Vector3>();
  probe.vertices(indices).forEach((v, i) => at.set(indices[i]!, v.clone().sub(spine3).divideScalar(size)));
  const index = probe.body.geometry.getIndex();
  const out: number[] = [];
  if (index)
    for (let t = 0; t < index.count; t += 3) {
      const tri = [index.getX(t), index.getX(t + 1), index.getX(t + 2)].map((v) => at.get(v));
      if (tri.some((v) => !v)) continue;
      for (const v of tri) out.push(v!.x, v!.y, v!.z);
    }
  const rel = (id: string) => (probe.pos(id).y - spine3.y) / size;
  return { tris: Float64Array.from(out), from: rel('spine1'), to: rel('neck') + 0.01 };
}

/**
 * Reads the fitting input off a body (the probe's skeleton is left in the rest
 * pose). `gripPose` closes the left hand round a shaft (the body's Grip shape).
 */
export function extractFitInput(probe: BodyProbe, gripPose: Pose): FitInput {
  probe.set({}, [0, 0, 0]);
  // Fits are stored in the units of the bone their items hang from (a resized
  // head scales its hair and crown itself), so measurements are divided by
  // that bone's shape size: 1 on a stock body.
  const sizeOf = (id: string) => {
    const s = new Vector3();
    const s0 = new Vector3();
    probe.boneMatrix(id).decompose(new Vector3(), new Quaternion(), s);
    probe.binding.restInRoot.get(id)!.decompose(new Vector3(), new Quaternion(), s0);
    return s.x / s0.x;
  };
  const chestSize = sizeOf('spine3');
  const headSize = sizeOf('head');
  const handSize = sizeOf('hand.L');
  const spine3 = probe.pos('spine3');
  const neck = probe.pos('neck');
  const head = probe.pos('head');
  const surface = drapeSurface(probe, chestSize);
  const inHead = (vs: Vector3[]) => vs.map((v) => v.clone().sub(head).divideScalar(headSize));
  const headVerts = flat(inHead([...probe.vertsOf('head', 0.3), ...probe.vertsOf('neck', 0.3)]), new Vector3());
  const headCore = flat(inHead(probe.vertsOf('head', 0.5)), new Vector3());

  // The hand frame: figure axes carried by the hand bone's motion from rest.
  const restQ = new Quaternion();
  probe.binding.restInRoot.get('hand.L')!.decompose(new Vector3(), restQ, new Vector3());
  const toHand = () => {
    const q = new Quaternion();
    probe.boneMatrix('hand.L').decompose(new Vector3(), q, new Vector3());
    return q.multiply(restQ.clone().invert()).invert();
  };
  const inHand = (p: Vector3, o: Vector3, q: Quaternion) => p.clone().sub(o).applyQuaternion(q).divideScalar(handSize);
  let q = toHand();
  let o = probe.pos('hand.L');
  const palm = v3(inHand(probe.palm('L').surface, o, q));
  // The index fingertip: its skin point furthest along the finger (+X in the left hand's frame).
  const tip = v3(probe.vertsOf('index3.L', 0.5).map((v) => inHand(v, o, q)).reduce((a, b) => (b.x > a.x ? b : a)));

  probe.set(gripPose, [0, 0, 0]);
  q = toHand();
  o = probe.pos('hand.L');
  const grip: Record<string, Float64Array> = {};
  for (const g of GRIP_GROUPS) grip[g] = flat(probe.vertsOf(`${g}.L`, 0.5).map((v) => inHand(v, o, q)), new Vector3());
  probe.set({}, [0, 0, 0]);
  const rings = Object.fromEntries(RING_STATION_IDS.map((st) => [st, ringSection(probe, st, sizeOf(RING_STATIONS[st].joint))])) as FitInput['rings'];
  const inChest = (v: Vector3) => v3(v.clone().divideScalar(chestSize));
  const faceTris = faceTriangles(probe, headSize);
  const neckTris = neckTriangles(probe, headSize);
  const torso = torsoTriangles(probe, chestSize);
  const eye = leftEye(probe, head, headSize);
  return { joints: { spine3: inChest(spine3), neck: inChest(neck), head: inChest(head) }, headScale: headSize / chestSize, surface, headVerts, headCore, neckTris, hand: { palm, tip, grip }, rings, faceTris, torso, eye };
}

/**
 * The left eyeball at rest: the smallest of the body's skinned meshes (the
 * eyeballs; the brows and lashes are larger), its part left of the middle.
 */
function leftEye(probe: BodyProbe, head: Vector3, size: number): FitInput['eye'] {
  const count = (m: SkinnedMesh) => m.geometry.getAttribute('position').count;
  const eyes = probe.meshes.filter((m) => m !== probe.body).sort((a, b) => count(a) - count(b))[0];
  if (!eyes) return null;
  const toFigure = probe.figureToWorld().invert().multiply(eyes.matrixWorld);
  const lo = new Vector3(Infinity, Infinity, Infinity);
  const hi = new Vector3(-Infinity, -Infinity, -Infinity);
  const v = new Vector3();
  for (let i = 0; i < count(eyes); i++) {
    eyes.getVertexPosition(i, v).applyMatrix4(toFigure);
    if (v.x <= 0) continue;
    lo.min(v);
    hi.max(v);
  }
  if (!Number.isFinite(lo.x)) return null;
  const centre = lo.clone().add(hi).multiplyScalar(0.5).sub(head).divideScalar(size);
  return { centre: v3(centre), radius: (hi.y - lo.y) / 2 / size };
}

