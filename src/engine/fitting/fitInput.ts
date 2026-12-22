import { Quaternion, Vector3 } from 'three';
import type { BodyProbe } from '../rigging/bodyProbe';
import type { Pose } from '../../types/pose';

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
  /** Left hand, in the hand frame: the palm centre and index tip at rest, and the closed Grip's skin per joint. */
  hand: { palm: V3; tip: V3; grip: Record<string, Float64Array> };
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
  const inChest = (v: Vector3) => v3(v.clone().divideScalar(chestSize));
  return { joints: { spine3: inChest(spine3), neck: inChest(neck), head: inChest(head) }, headScale: headSize / chestSize, surface, headVerts, headCore, hand: { palm, tip, grip } };
}

