import type { BodyShape, ShapeParamId, ShapeValues } from '../../types/bodyShape';

/**
 * The shape sliders (Phase 5.5). Sizes scale a body part uniformly; lengths
 * move a joint along its parent bone; mass values blend shapes generated from
 * the mesh's skin weights. Ranges keep the mesh clean (tested at both ends).
 */
export type ShapeGroup = 'proportions' | 'mass' | 'areas' | 'curves' | 'face';

export interface ShapeParam {
  id: ShapeParamId;
  label: string;
  group: ShapeGroup;
  min: number;
  max: number;
  default: number;
  /** How the value reads: a multiplier ("×1.10") or an amount ("+40%"). */
  unit: 'times' | 'amount';
  hint: string;
  /** Face sliders (Phase 13.7): where in Body → Face they are listed. */
  section?: FaceSection;
}

/** The parts of Body → Face → Features (Phase 13.7). */
export type FaceSection = 'age' | 'shape' | 'eyes' | 'nose' | 'mouth' | 'chin' | 'cuts';
export const FACE_SECTIONS: readonly { id: FaceSection; label: string }[] = [
  { id: 'age', label: 'Age' },
  { id: 'shape', label: 'Face shape' },
  { id: 'eyes', label: 'Eyes and brows' },
  { id: 'nose', label: 'Nose' },
  { id: 'mouth', label: 'Mouth and cheeks' },
  { id: 'chin', label: 'Jaw and chin' },
  { id: 'cuts', label: 'Vanara, and cuts' },
];

export const SHAPE_PARAMS: readonly ShapeParam[] = [
  { id: 'height', label: 'Height', group: 'proportions', min: 0.85, max: 1.15, default: 1, unit: 'times', hint: 'The whole body, in proportion' },
  { id: 'headSize', label: 'Head size', group: 'proportions', min: 0.8, max: 1.3, default: 1, unit: 'times', hint: 'Hair and crowns follow the head' },
  { id: 'neckLength', label: 'Neck length', group: 'proportions', min: 0.75, max: 1.4, default: 1, unit: 'times', hint: '' },
  { id: 'shoulderWidth', label: 'Shoulder width', group: 'proportions', min: 0.85, max: 1.25, default: 1, unit: 'times', hint: '' },
  { id: 'chest', label: 'Chest', group: 'proportions', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Narrower ← → broader' },
  { id: 'waist', label: 'Waist', group: 'proportions', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Slimmer ← → thicker' },
  { id: 'hipWidth', label: 'Hip width', group: 'proportions', min: 0.92, max: 1.25, default: 1, unit: 'times', hint: '' },
  { id: 'armLength', label: 'Arm length', group: 'proportions', min: 0.7, max: 1.35, default: 1, unit: 'times', hint: 'Extra arms follow' },
  { id: 'handSize', label: 'Hand size', group: 'proportions', min: 0.8, max: 1.4, default: 1, unit: 'times', hint: 'Held items keep their size' },
  { id: 'legLength', label: 'Leg length', group: 'proportions', min: 0.7, max: 1.2, default: 1, unit: 'times', hint: '' },
  { id: 'footSize', label: 'Foot size', group: 'proportions', min: 0.85, max: 1.3, default: 1, unit: 'times', hint: '' },
  { id: 'muscleArms', label: 'Muscle: arms', group: 'mass', min: -0.5, max: 1, default: 0, unit: 'amount', hint: '' },
  { id: 'muscleTorso', label: 'Muscle: chest & back', group: 'mass', min: -0.5, max: 1, default: 0, unit: 'amount', hint: '' },
  { id: 'muscleLegs', label: 'Muscle: legs', group: 'mass', min: -0.5, max: 1, default: 0, unit: 'amount', hint: '' },
  { id: 'weight', label: 'Body weight', group: 'mass', min: -0.6, max: 1, default: 0, unit: 'amount', hint: 'Thinner ← → heavier' },
  { id: 'belly', label: 'Belly', group: 'mass', min: 0, max: 1, default: 0, unit: 'amount', hint: '' },
  { id: 'definition', label: 'Muscle definition', group: 'mass', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Softer ← → sharper. At 0 the body’s own: the feminine body starts soft' },
  // Muscle by area (on top of the overall muscle sliders above).
  { id: 'muscleShoulders', label: 'Shoulders (deltoids)', group: 'areas', min: -0.5, max: 1, default: 0, unit: 'amount', hint: 'The round of the shoulder' },
  { id: 'muscleUpperArms', label: 'Upper arms', group: 'areas', min: -0.5, max: 1, default: 0, unit: 'amount', hint: 'Biceps and triceps' },
  { id: 'muscleForearms', label: 'Forearms', group: 'areas', min: -0.5, max: 1, default: 0, unit: 'amount', hint: '' },
  { id: 'muscleThighs', label: 'Thighs', group: 'areas', min: -0.5, max: 1, default: 0, unit: 'amount', hint: 'Quadriceps and hamstrings' },
  { id: 'muscleCalves', label: 'Calves', group: 'areas', min: -0.5, max: 1, default: 0, unit: 'amount', hint: '' },
  { id: 'neckThickness', label: 'Neck thickness', group: 'areas', min: -0.5, max: 1, default: 0, unit: 'amount', hint: '' },
  // Curves.
  { id: 'bust', label: 'Bust', group: 'curves', min: -0.6, max: 1.5, default: 0, unit: 'amount', hint: 'Smaller ← → fuller' },
  { id: 'glutes', label: 'Glutes', group: 'curves', min: -0.6, max: 1.2, default: 0, unit: 'amount', hint: 'Flatter ← → fuller' },
  // Face features (Roadmap 2, Phases 13.5 and 13.7), shown under Body → Face, by section.
  { id: 'age', label: 'Age', group: 'face', section: 'age', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Younger: fuller and smoother ← → older: the cheeks and jaw settling, deeper folds' },
  { id: 'softFace', label: 'Soft face', group: 'face', section: 'shape', min: 0, max: 1, default: 0, unit: 'amount', hint: 'Sharper planes ← → smoothed, a rounder chin' },
  { id: 'faceLength', label: 'Face length', group: 'face', section: 'shape', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Shorter ← → longer, below the eyes' },
  { id: 'faceWidth', label: 'Face width', group: 'face', section: 'shape', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Narrower ← → broader, cheeks to jaw' },
  { id: 'forehead', label: 'Forehead', group: 'face', section: 'shape', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Lower and flatter ← → higher and rounder' },
  { id: 'eyeSize', label: 'Eye size', group: 'face', section: 'eyes', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Smaller ← → larger' },
  { id: 'eyeShape', label: 'Eye shape', group: 'face', section: 'eyes', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Almond (lotus petal) ← → round' },
  { id: 'eyeTilt', label: 'Eye tilt', group: 'face', section: 'eyes', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Outer corners down ← → up' },
  { id: 'eyeSpacing', label: 'Eye spacing', group: 'face', section: 'eyes', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Closer ← → wider set' },
  { id: 'eyesOpen', label: 'Eyes open', group: 'face', section: 'eyes', min: -0.5, max: 1, default: 0, unit: 'amount', hint: 'Heavier lids ← → wider open' },
  { id: 'brow', label: 'Brow ridge', group: 'face', section: 'eyes', min: -0.5, max: 1, default: 0, unit: 'amount', hint: 'Smoother ← → heavier' },
  { id: 'browThickness', label: 'Brow thickness', group: 'face', section: 'eyes', min: -1, max: 0.5, default: 0, unit: 'amount', hint: 'Thinner ← → heavier' },
  { id: 'lashes', label: 'Lashes', group: 'face', section: 'eyes', min: -1, max: 0.5, default: 0, unit: 'amount', hint: 'Lighter ← → heavier, the wing shorter or longer' },
  { id: 'nose', label: 'Nose width', group: 'face', section: 'nose', min: -0.5, max: 1, default: 0, unit: 'amount', hint: 'Narrower ← → broader' },
  { id: 'noseLength', label: 'Nose length', group: 'face', section: 'nose', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Shorter ← → longer' },
  { id: 'noseBridge', label: 'Nose bridge', group: 'face', section: 'nose', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Flatter ← → higher' },
  { id: 'noseTip', label: 'Nose tip', group: 'face', section: 'nose', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Drooping ← → upturned' },
  { id: 'lips', label: 'Lips', group: 'face', section: 'mouth', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Thinner ← → fuller' },
  { id: 'mouthWidth', label: 'Mouth width', group: 'face', section: 'mouth', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Narrower ← → wider' },
  { id: 'cheeks', label: 'Cheeks', group: 'face', section: 'mouth', min: -0.5, max: 1, default: 0, unit: 'amount', hint: 'Hollower ← → fuller' },
  { id: 'cheekbones', label: 'Cheekbones', group: 'face', section: 'mouth', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Flatter ← → higher and fuller' },
  { id: 'jaw', label: 'Jaw', group: 'face', section: 'chin', min: -0.5, max: 1, default: 0, unit: 'amount', hint: 'Finer ← → broader and heavier' },
  { id: 'chinLength', label: 'Chin length', group: 'face', section: 'chin', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Shorter ← → longer' },
  { id: 'chinForward', label: 'Chin forward', group: 'face', section: 'chin', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Receding ← → jutting' },
  { id: 'chinWidth', label: 'Chin width', group: 'face', section: 'chin', min: -1, max: 1, default: 0, unit: 'amount', hint: 'Pointed ← → broad and square' },
  { id: 'muzzle', label: 'Muzzle', group: 'face', section: 'cuts', min: 0, max: 1, default: 0, unit: 'amount', hint: 'Human ← → a vanara’s muzzle' },
  { id: 'noseCut', label: 'Nose cut off', group: 'face', section: 'cuts', min: 0, max: 1, default: 0, unit: 'amount', hint: 'As Lakshmana cut Shurpanakha’s; the wounds are a mark (Items)' },
  { id: 'earsCut', label: 'Ears cut off', group: 'face', section: 'cuts', min: 0, max: 1, default: 0, unit: 'amount', hint: 'As Lakshmana cut Shurpanakha’s; the wounds are a mark (Items)' },
];

export const SHAPE_PARAM_MAP = new Map(SHAPE_PARAMS.map((p) => [p.id, p]));

const round3 = (v: number) => Math.round(v * 1000) / 1000 + 0;

/** Clamps to each slider's range, rounds, and drops values at their default (so equal shapes compare equal). */
export function normaliseShapeValues(values: ShapeValues | undefined | null): ShapeValues {
  const out: ShapeValues = {};
  if (!values) return out;
  for (const p of SHAPE_PARAMS) {
    const v = values[p.id];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const c = round3(Math.min(p.max, Math.max(p.min, v)));
    if (c !== p.default) out[p.id] = c;
  }
  return out;
}

export function shapeValue(values: ShapeValues | undefined, id: ShapeParamId): number {
  return values?.[id] ?? SHAPE_PARAM_MAP.get(id)!.default;
}

/** A stable key for a shape: '' for the stock body, else the sorted values. */
export function shapeKey(values: ShapeValues | undefined | null): string {
  const n = normaliseShapeValues(values);
  return SHAPE_PARAMS.filter((p) => n[p.id] !== undefined)
    .map((p) => `${p.id}=${n[p.id]}`)
    .join(',');
}

/** The key fits and caches use for a figure: the body id, or `<body>~<shape>` when reshaped. */
export function bodyKeyOf(bodyModelId: string, shape: BodyShape | null | undefined): string {
  const k = shapeKey(shape?.values);
  return k ? `${bodyModelId}~${k}` : bodyModelId;
}

export function sameShape(a: BodyShape | null | undefined, b: BodyShape | null | undefined): boolean {
  return shapeKey(a?.values) === shapeKey(b?.values) && (a?.type ?? null) === (b?.type ?? null);
}

/** null for the stock body (no values and no type). */
export function normaliseShape(shape: BodyShape | null | undefined): BodyShape | null {
  if (!shape) return null;
  const values = normaliseShapeValues(shape.values);
  const type = shape.type ?? null;
  return Object.keys(values).length === 0 && !type ? null : { type, values };
}
