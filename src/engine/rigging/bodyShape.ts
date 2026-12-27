import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Matrix3, Matrix4, Vector3, type Bone, type Object3D, type SkinnedMesh } from 'three';
import { shapeValue } from '../../data/bodies/shapeParams';
import type { ShapeValues } from '../../types/bodyShape';
import type { CanonicalJointId } from './canonicalRig';
import { lowestSkinnedPoint } from './grounding';
import { applyPose, type RigBinding } from './rigBinding';
import { FACE_FEATURES, FEATURE_MORPHS, featureMorph, type FeatureMorph } from './faceFeatures';

/**
 * The shape engine (Phase 5.5, ADR 0012). A body shape never touches the rig
 * or the joint angles:
 *  - sizes scale a bone uniformly (head, hands, feet; the pelvis for height),
 *    so everything below it grows with it and joint angles stay valid;
 *  - lengths move a joint along its parent bone (neck, shoulders, arms, legs,
 *    hips);
 *  - mass blends morph targets generated here, once per mesh, from the skin
 *    weights: muscle, weight, belly, chest, waist and hips displace the skin
 *    along its (position-averaged) normals, on the GPU.
 * After a change the rest pose is re-grounded: the hips' rest height moves so
 * the feet still stand on the floor.
 */

/** Mass morphs inflate the skin along its normals. */
export const MASS_MORPHS = ['muscleArms', 'muscleTorso', 'muscleLegs', 'weight', 'belly', 'chest', 'waist', 'hips', 'muscleShoulders', 'muscleUpperArms', 'muscleForearms', 'muscleThighs', 'muscleCalves', 'neckThickness', 'bust', 'glutes'] as const;
/**
 * Stretch morphs move with the length sliders: as a slider moves a segment's
 * end joint, the segment's own skin stretches evenly along it (without them a
 * shorter limb would crumple at the joint).
 */
export const STRETCH_MORPHS = ['lenNeck', 'lenShoulder', 'lenArm', 'lenLeg', 'hipSpread'] as const;
/**
 * The soft body (Roadmap 2, Phase 13.7): the sculpt's own relief (the drawn
 * lines of abs, shoulders and arms) smoothed away over the torso, arms and
 * legs, its volume kept; the face, hands and feet untouched.
 */
export const SOFT_MORPHS = ['soft'] as const;
export const SHAPE_MORPHS = [...MASS_MORPHS, ...STRETCH_MORPHS, ...SOFT_MORPHS] as const;
export type ShapeMorph = (typeof SHAPE_MORPHS)[number];
type MassMorph = (typeof MASS_MORPHS)[number];
type StretchMorph = (typeof STRETCH_MORPHS)[number];

/** Each length slider's joints (their parent segment stretches) and the morph that stretches it. */
const STRETCHES: { joints: string[]; morph: StretchMorph; lateral?: boolean }[] = [
  { joints: ['head'], morph: 'lenNeck' },
  { joints: ['upperArm.L', 'upperArm.R'], morph: 'lenShoulder' },
  { joints: ['forearm.L', 'forearm.R', 'hand.L', 'hand.R'], morph: 'lenArm' },
  { joints: ['shin.L', 'shin.R', 'foot.L', 'foot.R'], morph: 'lenLeg' },
  // Hip width moves the hip joints sideways only (in figure space).
  { joints: ['thigh.L', 'thigh.R'], morph: 'hipSpread', lateral: true },
];
const MORPH_PREFIX = 'akriti:';
/** Where the body's muscle definition can soften (1: torso, arms and legs; 0: face, hands, feet), a body-mesh attribute. */
export const DEFINE_ATTRIBUTE = 'akritiDefine';

const SIDES = ['L', 'R'] as const;

export interface ShapeRig {
  root: Object3D;
  binding: RigBinding;
  meshes: SkinnedMesh[];
  /** Each bone's loaded position and scale, restored before a shape is applied. */
  original: Map<Bone, { position: Vector3; scale: Vector3 }>;
  hipsRest: Vector3 | null;
  /** Lowest skin point of the stock body at rest (figure space). */
  lowestAtRest: number;
  /** Thigh joints: their parent's figure-from-local linear map at rest (hip width moves them sideways in figure space). */
  thighLinear: Map<string, Matrix3>;
  /** The shape last applied: each joint's own uniform size factor (1 when unscaled). */
  sizes: Map<CanonicalJointId, number>;
  /** Morph influences last applied, by morph (the face features' too). */
  influences: Record<ShapeMorph | FeatureMorph, number>;
  /** How soft the body is at its own default (Definition 0): the feminine body starts soft. */
  softness: number;
}

/** Records the loaded skeleton and adds the generated mass morphs to the body meshes. Call once, at rest. */
export function prepareShapeRig(root: Object3D, binding: RigBinding, meshes: SkinnedMesh[], body: SkinnedMesh | null, softness = 0): ShapeRig {
  applyPose(binding, {});
  root.updateMatrixWorld(true);
  const original = new Map<Bone, { position: Vector3; scale: Vector3 }>();
  for (const bone of binding.bones.values()) original.set(bone, { position: bone.position.clone(), scale: bone.scale.clone() });
  const toFigure = new Matrix4();
  if (root.parent) toFigure.copy(root.parent.matrixWorld).invert();
  const thighLinear = new Map<string, Matrix3>();
  for (const s of SIDES) {
    const thigh = binding.bones.get(`thigh.${s}`);
    if (!thigh?.parent) continue;
    thighLinear.set(`thigh.${s}`, new Matrix3().setFromMatrix4(new Matrix4().multiplyMatrices(toFigure, thigh.parent.matrixWorld)));
  }
  if (body) addShapeMorphs(body, binding, toFigure);
  return {
    root,
    binding,
    meshes,
    original,
    hipsRest: binding.hips?.restPosition.clone() ?? null,
    lowestAtRest: lowestSkinnedPoint(root, meshes),
    thighLinear,
    sizes: new Map(),
    influences: Object.fromEntries([...SHAPE_MORPHS, ...FEATURE_MORPHS].map((m) => [m, 0])) as Record<ShapeMorph | FeatureMorph, number>,
    softness,
  };
}

/**
 * The soft morph's strength: `softness` at Definition 0 (the body's own),
 * down to none (the stock sculpt) at +1 and up to fully smoothed at −1.
 */
export function softInfluence(definition: number, softness: number): number {
  const s = definition >= 0 ? softness * (1 - definition) : softness + (1 - softness) * -definition;
  return Math.min(1, Math.max(0, s));
}

/** How each slider drives the morphs, on a body of `softness` (see `softInfluence`). */
export function morphInfluences(values: ShapeValues, softness = 0): Record<ShapeMorph | FeatureMorph, number> {
  const v = (id: Parameters<typeof shapeValue>[1]) => shapeValue(values, id);
  return {
    soft: softInfluence(v('definition'), softness),
    // The face features (faceFeatures.ts), straight from their sliders.
    ...(Object.fromEntries(FACE_FEATURES.map((f) => [featureMorph(f), v(f)])) as Record<FeatureMorph, number>),
    muscleArms: v('muscleArms'),
    muscleTorso: v('muscleTorso'),
    muscleLegs: v('muscleLegs'),
    weight: v('weight'),
    belly: v('belly'),
    chest: v('chest'),
    waist: v('waist'),
    muscleShoulders: v('muscleShoulders'),
    muscleUpperArms: v('muscleUpperArms'),
    muscleForearms: v('muscleForearms'),
    muscleThighs: v('muscleThighs'),
    muscleCalves: v('muscleCalves'),
    neckThickness: v('neckThickness'),
    bust: v('bust'),
    glutes: v('glutes'),
    // Wider hips also fill out the pelvis (the joints alone would only part the legs).
    hips: (v('hipWidth') - 1) / 0.25,
    lenNeck: v('neckLength') - 1,
    lenShoulder: v('shoulderWidth') - 1,
    lenArm: v('armLength') - 1,
    lenLeg: v('legLength') - 1,
    hipSpread: v('hipWidth') - 1,
  };
}

/** Each joint's own size factor for a shape (the joints that scale; everything else is 1). */
export function shapeSizes(values: ShapeValues): Map<CanonicalJointId, number> {
  const sizes = new Map<CanonicalJointId, number>();
  const set = (id: string, f: number) => f !== 1 && sizes.set(id as CanonicalJointId, f);
  set('pelvis', shapeValue(values, 'height'));
  set('head', shapeValue(values, 'headSize'));
  for (const s of SIDES) {
    set(`hand.${s}`, shapeValue(values, 'handSize'));
    set(`foot.${s}`, shapeValue(values, 'footSize'));
  }
  return sizes;
}

/**
 * Applies a shape to the skeleton and meshes (idempotent: starts from the
 * loaded skeleton every time). Leaves the skeleton in its rest pose; the
 * caller re-applies the figure's pose.
 */
export function applyBodyShape(rig: ShapeRig, values: ShapeValues): void {
  const { binding } = rig;
  for (const [bone, o] of rig.original) {
    bone.position.copy(o.position);
    bone.scale.copy(o.scale);
  }
  if (binding.hips && rig.hipsRest) binding.hips.restPosition.copy(rig.hipsRest);

  const lengthen = (id: string, f: number) => {
    const bone = binding.bones.get(id);
    if (bone && f !== 1) bone.position.multiplyScalar(f);
  };
  lengthen('head', shapeValue(values, 'neckLength'));
  for (const s of SIDES) {
    lengthen(`upperArm.${s}`, shapeValue(values, 'shoulderWidth'));
    lengthen(`forearm.${s}`, shapeValue(values, 'armLength'));
    lengthen(`hand.${s}`, shapeValue(values, 'armLength'));
    lengthen(`shin.${s}`, shapeValue(values, 'legLength'));
    lengthen(`foot.${s}`, shapeValue(values, 'legLength'));
    // Hip width: the hip joints move sideways (in figure space) from the pelvis.
    const thigh = binding.bones.get(`thigh.${s}`);
    const linear = rig.thighLinear.get(`thigh.${s}`);
    const f = shapeValue(values, 'hipWidth');
    if (thigh && linear && f !== 1) {
      const fig = thigh.position.clone().applyMatrix3(linear);
      fig.x *= f;
      thigh.position.copy(fig.applyMatrix3(linear.clone().invert()));
    }
  }
  rig.sizes = shapeSizes(values);
  for (const [id, f] of rig.sizes) binding.bones.get(id)?.scale.multiplyScalar(f);

  rig.influences = morphInfluences(values, rig.softness);
  for (const mesh of rig.meshes) setShapeMorphs(mesh, rig.influences);

  // Re-ground the rest pose: the lowest skin point stays where the stock body's was.
  applyPose(binding, {});
  rig.root.updateMatrixWorld(true);
  const low = lowestSkinnedPoint(rig.root, rig.meshes);
  if (binding.hips && Math.abs(low - rig.lowestAtRest) > 1e-6) {
    const shift = new Vector3(0, rig.lowestAtRest - low, 0).applyMatrix3(binding.hips.figureToParent);
    binding.hips.restPosition.add(shift);
    applyPose(binding, {});
    rig.root.updateMatrixWorld(true);
  }
}

/** The combined shape size of a joint and everything above it (held items divide by it to keep their size). */
export function cumulativeSize(rig: ShapeRig | null, jointId: string): number {
  if (!rig) return 1;
  let s = 1;
  const bone = rig.binding.bones.get(jointId as CanonicalJointId);
  for (let o: Object3D | null = bone ?? null; o; o = o.parent) {
    const id = rig.binding.jointOfBone.get(o as Bone);
    if (id) s *= rig.sizes.get(id) ?? 1;
  }
  return s;
}

/** Sets the generated morphs' influences on a mesh (a body or an extra arm cut from it). */
export function setShapeMorphs(mesh: SkinnedMesh, influences: Record<ShapeMorph | FeatureMorph, number>): void {
  const dict = mesh.morphTargetDictionary;
  const inf = mesh.morphTargetInfluences;
  if (!dict || !inf) return;
  for (const m of [...SHAPE_MORPHS, ...FEATURE_MORPHS]) {
    const i = dict[MORPH_PREFIX + m];
    if (i !== undefined) inf[i] = influences[m];
  }
}

// ---------------------------------------------------------------------------
// Morph generation

const bulge = (t: number) => Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.7);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Displacement per morph, in figure metres along the (averaged) skin normal, at influence 1. */
function morphDisplacements(
  p: Vector3,
  n: Vector3,
  w: (id: string) => number,
  along: (from: string, to: string, side: string) => number,
  joints: Map<string, Vector3>,
  marks: Landmarks,
): Record<MassMorph, Vector3 | number> {
  const side = p.x >= 0 ? 'L' : 'R';
  const arm =
    w(`upperArm.${side}`) * (bulge(along('upperArm', 'forearm', side)) + 0.6 * smooth(0.3, 0, along('upperArm', 'forearm', side))) +
    w(`forearm.${side}`) * 0.75 * bulge(Math.min(1, along('forearm', 'hand', side) * 1.4));
  const front = n.z > 0 ? 1.2 : 0.9;
  const torso = w('spine3') * front + w(`clavicle.${side}`) * 0.9 + w('spine2') * 0.5 + w('neck') * 0.35;
  const calf = n.z < 0 ? 1.3 : 0.7;
  const legs = w(`thigh.${side}`) * bulge(along('thigh', 'shin', side)) + w(`shin.${side}`) * calf * bulge(Math.min(1, along('shin', 'foot', side) * 1.6));
  const fat =
    w('pelvis') * 1 +
    w('spine1') * 1 +
    w('spine2') * 0.75 +
    w('spine3') * 0.5 +
    w('neck') * 0.35 +
    w(`clavicle.${side}`) * 0.4 +
    w(`upperArm.${side}`) * 0.6 +
    w(`forearm.${side}`) * 0.3 +
    w(`thigh.${side}`) * 0.85 +
    w(`shin.${side}`) * 0.35;
  // Belly: the front of the lower torso, round the navel.
  const pelvis = joints.get('pelvis')!;
  const spine1 = joints.get('spine1')!;
  const navelY = pelvis.y + (spine1.y - pelvis.y) * 0.75;
  const core = Math.min(1, w('pelvis') + w('spine1') + w('spine2'));
  const g = Math.exp(-(((p.y - navelY) / 0.11) ** 2) - (p.x / 0.13) ** 2) * smooth(-0.2, 0.5, n.z) * core;
  const bellyDir = n.clone().multiplyScalar(0.4).add(new Vector3(0, -0.15, 0.6)).normalize().multiplyScalar(0.1 * g);
  // Muscle by area, split along the same segments as the overall sliders.
  const tUpper = along('upperArm', 'forearm', side);
  const deltoid = w(`upperArm.${side}`) * smooth(0.5, 0.05, tUpper) + 0.35 * w(`clavicle.${side}`) * smooth(-0.2, 0.3, n.y);
  const upperArm = w(`upperArm.${side}`) * bulge(tUpper) * smooth(0.15, 0.35, tUpper);
  const forearm = w(`forearm.${side}`) * bulge(Math.min(1, along('forearm', 'hand', side) * 1.4));
  const thigh = w(`thigh.${side}`) * bulge(along('thigh', 'shin', side));
  const calfMass = w(`shin.${side}`) * calf * bulge(Math.min(1, along('shin', 'foot', side) * 1.6));
  // Bust and glutes: round the apex measured on this mesh (the front-most point
  // of the chest, the back-most of the seat, each side), facing out of the body.
  const blob = (apex: Vector3 | undefined, rx: number, ry: number, facing: number) =>
    apex ? Math.exp(-(((p.x - apex.x) / rx) ** 2) - (((p.y - apex.y) / ry) ** 2)) * smooth(0.05, 0.6, facing) : 0;
  const bustG = blob(marks.bust[side], 0.075, 0.07, n.z) * Math.min(1, w('spine3') + w('spine2') + w(`clavicle.${side}`));
  const gluteG = blob(marks.glute[side], 0.085, 0.095, -n.z) * Math.min(1, w('pelvis') + w(`thigh.${side}`));
  const sx = side === 'L' ? 1 : -1;
  const bustDir = new Vector3(sx * 0.18, -0.22, 1).normalize().multiplyScalar(0.05 * bustG);
  const gluteDir = new Vector3(sx * 0.12, 0.12, -1).normalize().multiplyScalar(0.04 * gluteG);
  return {
    muscleShoulders: 0.018 * deltoid,
    muscleUpperArms: 0.014 * upperArm,
    muscleForearms: 0.015 * forearm,
    muscleThighs: 0.017 * thigh,
    muscleCalves: 0.015 * calfMass,
    neckThickness: 0.016 * w('neck'),
    bust: bustDir,
    glutes: gluteDir,
    muscleArms: 0.012 * arm,
    muscleTorso: 0.013 * torso,
    muscleLegs: 0.015 * legs,
    weight: 0.032 * fat,
    belly: bellyDir,
    chest: 0.02 * (w('spine3') + 0.6 * w('spine2') + 0.3 * w(`clavicle.${side}`)),
    waist: 0.025 * (w('spine1') + 0.4 * w('spine2') + 0.4 * w('pelvis')),
    hips: 0.018 * (w('pelvis') + 0.5 * w(`thigh.${side}`) * (1 - Math.min(1, along('thigh', 'shin', side)))),
  };
}

/** Laplacian passes over the mass displacements (each pass blends half of the neighbours' mean). */
const SMOOTH_PASSES = 10;

/** Points measured on the mesh at rest that the curve morphs centre on, per side. */
interface Landmarks {
  bust: Partial<Record<'L' | 'R', Vector3>>;
  glute: Partial<Record<'L' | 'R', Vector3>>;
}
/** Mass fades out within about this distance (m) of the crotch. */
const CROTCH_RADIUS = 0.07;

/** Smooths a per-vertex vector field over the welded surface; duplicates of a position stay equal. */
function smoothField(field: Float32Array, weld: Int32Array, neighbours: Set<number>[], passes: number): void {
  const n = neighbours.length;
  let cur = new Float32Array(n * 3);
  const seen = new Uint8Array(n);
  for (let i = 0; i < weld.length; i++) {
    const id = weld[i]!;
    if (seen[id]) continue;
    seen[id] = 1;
    cur[id * 3] = field[i * 3]!;
    cur[id * 3 + 1] = field[i * 3 + 1]!;
    cur[id * 3 + 2] = field[i * 3 + 2]!;
  }
  let next = new Float32Array(n * 3);
  for (let pass = 0; pass < passes; pass++) {
    for (let v = 0; v < n; v++) {
      const ns = neighbours[v]!;
      let x = 0;
      let y = 0;
      let z = 0;
      for (const u of ns) {
        x += cur[u * 3]!;
        y += cur[u * 3 + 1]!;
        z += cur[u * 3 + 2]!;
      }
      const k = ns.size ? 0.5 / ns.size : 0;
      const keep = ns.size ? 0.5 : 1;
      next[v * 3] = cur[v * 3]! * keep + x * k;
      next[v * 3 + 1] = cur[v * 3 + 1]! * keep + y * k;
      next[v * 3 + 2] = cur[v * 3 + 2]! * keep + z * k;
    }
    [cur, next] = [next, cur];
  }
  for (let i = 0; i < weld.length; i++) {
    const id = weld[i]!;
    field[i * 3] = cur[id * 3]!;
    field[i * 3 + 1] = cur[id * 3 + 1]!;
    field[i * 3 + 2] = cur[id * 3 + 2]!;
  }
}

/** Taubin passes for the soft body: enough to take out the sculpt's muscle lines, not the body's forms. */
const SOFT_PASSES = 24;

/** Taubin smoothing of welded positions in place: each pass pulls towards the neighbours' mean, then pushes back out. */
function taubin(at: Float32Array, neighbours: Set<number>[], passes: number): void {
  const n = neighbours.length;
  const next = new Float32Array(n * 3);
  const step = (f: number) => {
    for (let v = 0; v < n; v++) {
      const ns = neighbours[v]!;
      if (!ns.size) {
        next[v * 3] = at[v * 3]!;
        next[v * 3 + 1] = at[v * 3 + 1]!;
        next[v * 3 + 2] = at[v * 3 + 2]!;
        continue;
      }
      let x = 0;
      let y = 0;
      let z = 0;
      for (const u of ns) {
        x += at[u * 3]!;
        y += at[u * 3 + 1]!;
        z += at[u * 3 + 2]!;
      }
      const k = 1 / ns.size;
      next[v * 3] = at[v * 3]! + f * (x * k - at[v * 3]!);
      next[v * 3 + 1] = at[v * 3 + 1]! + f * (y * k - at[v * 3 + 1]!);
      next[v * 3 + 2] = at[v * 3 + 2]! + f * (z * k - at[v * 3 + 2]!);
    }
    at.set(next);
  };
  for (let i = 0; i < passes; i++) {
    step(0.5);
    step(-0.53);
  }
}

function addShapeMorphs(mesh: SkinnedMesh, binding: RigBinding, toFigure: Matrix4): void {
  const geo = mesh.geometry;
  if (geo.userData.akritiShapeMorphs) {
    mesh.updateMorphTargets();
    return;
  }
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const si = geo.getAttribute('skinIndex');
  const sw = geo.getAttribute('skinWeight');
  if (!pos || !nor || !si || !sw) return;
  const count = pos.count;
  const M = new Matrix4().multiplyMatrices(toFigure, mesh.matrixWorld);
  const N = new Matrix3().getNormalMatrix(M);
  const toGeo = new Matrix3().setFromMatrix4(M).invert();

  const jointOfIndex = mesh.skeleton.bones.map((b) => binding.jointOfBone.get(b) ?? null);
  const joints = new Map<string, Vector3>();
  for (const [id, bone] of binding.bones) joints.set(id, new Vector3().setFromMatrixPosition(bone.matrixWorld).applyMatrix4(toFigure));

  // Normals averaged over vertices sharing a position, so seams do not tear.
  const keyOf = (i: number) => `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
  const sum = new Map<string, Vector3>();
  const nv = new Vector3();
  for (let i = 0; i < count; i++) {
    const k = keyOf(i);
    let acc = sum.get(k);
    if (!acc) sum.set(k, (acc = new Vector3()));
    acc.add(nv.fromBufferAttribute(nor, i).applyMatrix3(N).normalize());
  }

  // Figure-space displacements per morph, converted to geometry space at the end.
  const fig = Object.fromEntries(SHAPE_MORPHS.map((m) => [m, new Float32Array(count * 3)])) as Record<ShapeMorph, Float32Array>;
  const p = new Vector3();
  const d = new Vector3();
  const weights = new Map<string, number>();
  const w = (id: string) => weights.get(id) ?? 0;
  const along = (from: string, to: string, side: string) => {
    const a = joints.get(`${from}.${side}`);
    const b = joints.get(`${to}.${side}`);
    if (!a || !b) return 0;
    const ab = b.clone().sub(a);
    return p.clone().sub(a).dot(ab) / Math.max(1e-9, ab.lengthSq());
  };
  // The crotch: the lowest midline point of the pelvis skin. Mass fades out
  // round it, where the inner thighs meet and inflating them would fold the
  // narrow crease between them.
  const pelvisIndex = mesh.skeleton.bones.findIndex((b) => binding.jointOfBone.get(b) === 'pelvis');
  const crotch = new Vector3(0, Infinity, 0);
  for (let i = 0; i < count; i++) {
    let wp = 0;
    for (let k = 0; k < si.itemSize; k++) if (si.getComponent(i, k) === pelvisIndex) wp += sw.getComponent(i, k);
    if (wp < 0.3) continue;
    p.fromBufferAttribute(pos, i).applyMatrix4(M);
    if (Math.abs(p.x) < 0.015 && p.y < crotch.y) crotch.copy(p);
  }
  // Landmarks: the front-most chest skin and the back-most seat skin, each side.
  const marks: Landmarks = { bust: {}, glute: {} };
  const thighY = joints.get('thigh.L')?.y ?? 0.9;
  const pelvisY = joints.get('pelvis')?.y ?? 1;
  for (let i = 0; i < count; i++) {
    weights.clear();
    for (let k = 0; k < si.itemSize; k++) {
      const id = jointOfIndex[si.getComponent(i, k)];
      if (id) weights.set(id, (weights.get(id) ?? 0) + sw.getComponent(i, k));
    }
    p.fromBufferAttribute(pos, i).applyMatrix4(M);
    const ax = Math.abs(p.x);
    const side = p.x >= 0 ? 'L' : 'R';
    if (ax > 0.03 && ax < 0.16 && w('spine3') + w('spine2') >= 0.5) {
      const b = marks.bust[side];
      if (!b || p.z > b.z) marks.bust[side] = p.clone();
    }
    if (ax > 0.03 && ax < 0.17 && p.y > thighY - 0.14 && p.y < pelvisY + 0.04 && w('pelvis') + w(`thigh.${side}`) >= 0.5) {
      const g = marks.glute[side];
      if (!g || p.z < g.z) marks.glute[side] = p.clone();
    }
  }
  const keep = new Float32Array(count);
  const crotchFade = (q: Vector3) => (Number.isFinite(crotch.y) ? 1 - 0.9 * Math.exp(-(q.distanceToSquared(crotch) / CROTCH_RADIUS ** 2)) : 1);

  for (let i = 0; i < count; i++) {
    weights.clear();
    for (let k = 0; k < si.itemSize; k++) {
      const id = jointOfIndex[si.getComponent(i, k)];
      const wt = sw.getComponent(i, k);
      if (id && wt > 0) weights.set(id, (weights.get(id) ?? 0) + wt);
    }
    p.fromBufferAttribute(pos, i).applyMatrix4(M);
    // The soft morph keeps off the face, the hands and the feet.
    let held = 0;
    for (const [id, wt] of weights) if (id === 'head' || /^(hand|thumb|index|middle|ring|pinky|foot|toes)/.test(id)) held += wt;
    keep[i] = Math.max(0, 1 - held);
    const n = sum.get(keyOf(i))!.clone().normalize();
    const disp = morphDisplacements(p, n, w, along, joints, marks);
    const fade = crotchFade(p);
    for (const m of MASS_MORPHS) {
      const v = disp[m];
      if (typeof v === 'number') d.copy(n).multiplyScalar(v);
      else d.copy(v);
      d.multiplyScalar(fade).toArray(fig[m], i * 3);
    }
  }

  // Smooth the mass displacements over the welded surface: in creases (the
  // crotch, under the chin) neighbouring normals point different ways, and
  // pushing each vertex along its own normal would fold the skin over.
  const weld = new Int32Array(count);
  const welded = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    const k = keyOf(i);
    let id = welded.get(k);
    if (id === undefined) welded.set(k, (id = welded.size));
    weld[i] = id;
  }
  const neighbours = Array.from({ length: welded.size }, () => new Set<number>());
  const index = geo.getIndex();
  const corners = index ? index.count : count;
  for (let t = 0; t + 2 < corners; t += 3) {
    const c = [0, 1, 2].map((k) => weld[index ? index.getX(t + k) : t + k]!);
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) neighbours[c[a]!]!.add(c[b]!);
  }
  for (const m of MASS_MORPHS) smoothField(fig[m], weld, neighbours, SMOOTH_PASSES);

  // Stretch morphs: the segment's own skin (its bone and unmapped helpers such
  // as twist bones) moves with the end joint in proportion to how far along
  // the segment it lies.
  const skelIndex = new Map(mesh.skeleton.bones.map((b, i) => [b, i]));
  for (const { joints: ends, morph, lateral } of STRETCHES) {
    for (const end of ends) {
      const C = binding.bones.get(end as CanonicalJointId);
      const B = C?.parent as Bone | null | undefined;
      if (!C || !B || !(B as Bone).isBone) continue;
      const group = new Set<number>();
      for (const [bone, bi] of skelIndex) {
        for (let o: Object3D | null = bone; o; o = o.parent) {
          if (o === B) {
            group.add(bi);
            break;
          }
          if (o === C || binding.jointOfBone.has(o as Bone)) break;
        }
      }
      const b = new Vector3().setFromMatrixPosition(B.matrixWorld).applyMatrix4(toFigure);
      const seg = new Vector3().setFromMatrixPosition(C.matrixWorld).applyMatrix4(toFigure).sub(b);
      const delta = lateral ? new Vector3(seg.x, 0, 0) : seg.clone();
      const len2 = Math.max(1e-9, seg.lengthSq());
      const arr = fig[morph];
      for (let i = 0; i < count; i++) {
        let wg = 0;
        for (let k = 0; k < si.itemSize; k++) if (group.has(si.getComponent(i, k))) wg += sw.getComponent(i, k);
        if (wg <= 0) continue;
        p.fromBufferAttribute(pos, i).applyMatrix4(M);
        const t = Math.min(1, Math.max(0, p.sub(b).dot(seg) / len2));
        arr[i * 3] = arr[i * 3]! + delta.x * wg * t;
        arr[i * 3 + 1] = arr[i * 3 + 1]! + delta.y * wg * t;
        arr[i * 3 + 2] = arr[i * 3 + 2]! + delta.z * wg * t;
      }
    }
  }

  // The soft morph: the surface smoothed (Taubin: a shrinking pass, then an
  // inflating one, so the volume stays), as a displacement, faded out over
  // the face, hands and feet.
  {
    const nw = welded.size;
    const at = new Float32Array(nw * 3);
    const mask = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(M).toArray(at, weld[i]! * 3);
      mask[i * 3] = keep[i]!;
    }
    const rest = at.slice();
    taubin(at, neighbours, SOFT_PASSES);
    smoothField(mask, weld, neighbours, SMOOTH_PASSES);
    const arr = fig.soft;
    const define = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const id = weld[i]! * 3;
      const k = mask[i * 3]!;
      define[i] = k;
      // Only in and out along the normal: sliding over the surface would drag the skin's texture with it.
      const n = sum.get(keyOf(i))!.clone().normalize();
      const along = ((at[id]! - rest[id]!) * n.x + (at[id + 1]! - rest[id + 1]!) * n.y + (at[id + 2]! - rest[id + 2]!) * n.z) * k;
      n.multiplyScalar(along).toArray(arr, i * 3);
    }
    geo.setAttribute(DEFINE_ATTRIBUTE, new BufferAttribute(define, 1));
  }

  const out = Object.fromEntries(
    SHAPE_MORPHS.map((m) => {
      const a = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) d.fromArray(fig[m], i * 3).applyMatrix3(toGeo).toArray(a, i * 3);
      return [m, a];
    }),
  ) as Record<ShapeMorph, Float32Array>;

  // Normal deltas: the change in computed normals, so lighting follows the new shape.
  const computed = (offset: Float32Array | null) => {
    const g = new BufferGeometry();
    const a = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) a[i] = (pos.array as ArrayLike<number>)[i]! + (offset ? offset[i]! : 0);
    g.setAttribute('position', new BufferAttribute(a, 3));
    if (geo.index) g.setIndex(geo.index);
    g.computeVertexNormals();
    return g.getAttribute('normal').array as Float32Array;
  };
  const base = computed(null);
  const positions = (geo.morphAttributes.position ??= []);
  const normals = (geo.morphAttributes.normal ??= []);
  for (const m of SHAPE_MORPHS) {
    const shaped = computed(out[m]);
    const dn = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) dn[i] = shaped[i]! - base[i]!;
    const pa = new Float32BufferAttribute(out[m], 3);
    pa.name = MORPH_PREFIX + m;
    const na = new Float32BufferAttribute(dn, 3);
    na.name = MORPH_PREFIX + m;
    positions.push(pa);
    normals.push(na);
  }
  // Pad normal morphs for any morphs the file already had (three needs both lists to line up).
  while (normals.length < positions.length) normals.unshift(new Float32BufferAttribute(new Float32Array(count * 3), 3));
  geo.morphTargetsRelative = true;
  geo.userData.akritiShapeMorphs = true;
  mesh.updateMorphTargets();
}

/** The slider ids that drive each engine operation (for docs and tests). */
export const SHAPE_OPERATIONS = {
  sizes: ['height', 'headSize', 'handSize', 'footSize'],
  lengths: ['neckLength', 'shoulderWidth', 'armLength', 'legLength', 'hipWidth'],
  mass: ['muscleArms', 'muscleTorso', 'muscleLegs', 'weight', 'belly', 'chest', 'waist', 'muscleShoulders', 'muscleUpperArms', 'muscleForearms', 'muscleThighs', 'muscleCalves', 'neckThickness', 'bust', 'glutes'],
  features: ['muzzle', 'brow', 'jaw', 'nose', 'cheeks', 'noseCut', 'earsCut'],
  soft: ['definition'],
} as const;
