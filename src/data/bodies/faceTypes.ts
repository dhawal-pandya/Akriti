import type { ShapeParamId, ShapeValues } from '../../types/bodyShape';
import type { BodyGender } from './bodyTypes';
import { SHAPE_PARAMS } from './shapeParams';

/**
 * Face types (Roadmap 2, Phase 13.7): named faces for women and men, each a
 * set of face slider values (see shapeParams.ts) applied in one step and
 * then editable slider by slider. What each is made of, and from where, is
 * in docs/references/faces.md. A face type sets every one of the face's own
 * sliders (those it does not list go back to their default) and leaves the
 * body, the expression, the colours and the vanara and cut sliders alone.
 */
export interface FaceType {
  id: string;
  name: string;
  gender: BodyGender;
  description: string;
  values: ShapeValues;
}

/** The sliders a face type sets, and Vary nudges: every face slider but the vanara muzzle and the cuts. */
export const FACE_TYPE_SLIDERS: readonly ShapeParamId[] = SHAPE_PARAMS.filter((p) => p.group === 'face' && p.section !== 'cuts').map((p) => p.id);

export const FACE_TYPES: readonly FaceType[] = [
  // Women.
  {
    id: 'cute',
    name: 'Cute',
    gender: 'feminine',
    description: 'A round, short face, large eyes, a small upturned nose, full cheeks',
    values: { age: -0.5, softFace: 0.7, cheeks: 0.9, eyeSize: 0.8, eyeShape: 0.6, eyesOpen: 0.35, noseLength: -0.5, nose: -0.3, noseTip: 0.25, lips: 0.35, mouthWidth: -0.4, chinLength: -0.15, chinWidth: -0.4, jaw: -0.5, faceLength: -0.3, faceWidth: -0.2, forehead: 0.5, browThickness: -0.7, lashes: -0.4 },
  },
  {
    id: 'girlish',
    name: 'Girlish',
    gender: 'feminine',
    description: 'Young and slight: a narrow face, a small nose and chin, fine brows',
    values: { age: -0.8, softFace: 0.7, cheeks: 0.4, eyeSize: 0.5, eyeShape: 0.2, faceWidth: -0.4, faceLength: -0.2, noseLength: -0.4, nose: -0.3, noseTip: 0.3, chinWidth: -0.6, jaw: -0.4, lips: 0.15, browThickness: -0.8, lashes: -0.6 },
  },
  {
    id: 'motherly',
    name: 'Motherly',
    gender: 'feminine',
    description: 'The moon face: soft and full, gentle eyes, a rounded chin',
    values: { softFace: 1, cheeks: 1, faceWidth: 0.2, faceLength: -0.3, chinWidth: 0.2, chinLength: -0.2, jaw: -0.4, eyeShape: -0.2, eyeTilt: -0.35, eyesOpen: -0.2, lips: 0.4, noseLength: -0.2, browThickness: -0.7, lashes: -0.6, age: 0.2 },
  },
  {
    id: 'sultry',
    name: 'Sultry',
    gender: 'feminine',
    description: 'Heavy-lidded almond eyes tilted up, full lips, high cheekbones',
    values: { eyeShape: -0.7, eyeTilt: 0.6, eyesOpen: -0.3, lips: 1, mouthWidth: 0.25, cheekbones: 0.9, cheeks: -0.3, faceLength: 0.2, chinWidth: -0.4, noseBridge: 0.4, softFace: 0.5, lashes: 0.4, browThickness: -0.4 },
  },
  {
    id: 'regal',
    name: 'Regal',
    gender: 'feminine',
    description: 'Long lotus eyes, composed; a high bridge; full lips',
    values: { eyeShape: -0.5, eyeTilt: 0.4, eyesOpen: -0.05, noseBridge: 0.7, noseLength: 0.35, lips: 0.5, cheekbones: 0.6, faceLength: 0.35, faceWidth: -0.2, chinForward: 0.3, forehead: 0.3, softFace: 0.6, browThickness: -0.5 },
  },
  {
    id: 'elder-woman',
    name: 'Elder',
    gender: 'feminine',
    description: 'An old woman’s face, softened; lower lids, fine brows',
    values: { age: 1, softFace: 0.5, eyesOpen: -0.25, cheeks: -0.2, browThickness: -0.6, lashes: -0.7, lips: -0.3 },
  },
  // Men.
  {
    id: 'boyish',
    name: 'Boyish',
    gender: 'masculine',
    description: 'Young: a finer jaw and smoother brow, fuller cheeks, larger eyes',
    values: { age: -0.8, softFace: 0.6, jaw: -0.45, brow: -0.4, cheeks: 0.4, eyeSize: 0.45, eyeShape: 0.2, noseLength: -0.4, noseTip: 0.2, chinLength: -0.3, faceLength: -0.2, browThickness: -0.4 },
  },
  {
    id: 'rugged',
    name: 'Rugged',
    gender: 'masculine',
    description: 'A heavy brow and jaw, a broad square chin, narrower eyes',
    values: { jaw: 1, brow: 0.8, cheekbones: 0.7, chinWidth: 0.8, chinForward: 0.4, nose: 0.4, noseBridge: 0.3, eyesOpen: -0.4, eyeShape: -0.5, cheeks: -0.4, faceWidth: 0.3, lips: -0.3, browThickness: 0.4, age: 0.3 },
  },
  {
    id: 'noble',
    name: 'Noble',
    gender: 'masculine',
    description: 'Lotus eyes, a high bridge and long straight nose, a strong chin',
    values: { noseBridge: 0.9, noseLength: 0.4, chinForward: 0.5, chinLength: 0.3, jaw: 0.4, cheekbones: 0.5, eyeShape: -0.7, eyeTilt: 0.3, faceLength: 0.35, faceWidth: -0.15, forehead: 0.5, lips: 0.25 },
  },
  {
    id: 'broad',
    name: 'Broad-faced',
    gender: 'masculine',
    description: 'Wide cheeks and jaw, a broad nose and mouth, a shorter face',
    values: { faceWidth: 1, jaw: 0.8, cheeks: 0.5, chinWidth: 0.8, nose: 0.7, mouthWidth: 0.5, faceLength: -0.4, noseLength: -0.3, noseBridge: -0.3, lips: 0.4, eyeSpacing: 0.3 },
  },
  {
    id: 'soft-round',
    name: 'Soft and round',
    gender: 'masculine',
    description: 'The soft face: full cheeks, a short chin, rounder eyes',
    values: { softFace: 1, cheeks: 1, faceWidth: 0.6, faceLength: -0.4, jaw: -0.3, chinLength: -0.4, chinWidth: 0.3, eyeShape: 0.4, eyeSize: 0.15, noseTip: 0.3, lips: 0.4, brow: -0.4, browThickness: -0.4 },
  },
  {
    id: 'ascetic',
    name: 'Lean ascetic',
    gender: 'masculine',
    description: 'Hollow cheeks, a long narrow face, lowered meditative eyes',
    values: { cheeks: -0.5, cheekbones: 0.8, faceLength: 0.7, faceWidth: -0.6, eyeShape: -0.8, eyesOpen: -0.5, noseLength: 0.4, noseBridge: 0.6, lips: -0.5, chinWidth: -0.4, jaw: -0.2, age: 0.4 },
  },
  {
    id: 'sage',
    name: 'Elder sage',
    gender: 'masculine',
    description: 'Old: heavy lids and brows, a high forehead (add a beard for a rishi)',
    values: { age: 1, eyesOpen: -0.4, brow: 0.5, browThickness: 0.5, forehead: 0.4, faceLength: 0.3, noseBridge: 0.4, cheeks: -0.2 },
  },
];

export const FACE_TYPE_MAP: ReadonlyMap<string, FaceType> = new Map(FACE_TYPES.map((t) => [t.id, t]));

/** The face sliders of a shape (the vanara muzzle and the cuts aside). */
export function faceValuesOf(values: ShapeValues | undefined): ShapeValues {
  return Object.fromEntries(FACE_TYPE_SLIDERS.filter((id) => values?.[id] !== undefined).map((id) => [id, values![id]!]));
}

/** A shape's values with its face set to a type's (every face slider the type leaves out back to its default). */
export function withFaceValues(values: ShapeValues | undefined, face: ShapeValues): ShapeValues {
  const out: ShapeValues = { ...(values ?? {}) };
  for (const id of FACE_TYPE_SLIDERS) delete out[id];
  return { ...out, ...face };
}

/** A small, repeatable random sequence (mulberry32). */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How far Vary nudges a slider each way, as a share of its range's half-width; Age nudges less. */
export const VARY = { share: 0.14, age: 0.06 };

/**
 * Vary (Phase 13.7): the face's sliders each nudged a little, the same for
 * the same seed, so a crowd of one look does not look cloned. Within each
 * slider's range; the muzzle and the cuts stay.
 */
export function variedFace(values: ShapeValues | undefined, seed: number): ShapeValues {
  const next = random(seed);
  const out: ShapeValues = { ...(values ?? {}) };
  for (const p of SHAPE_PARAMS) {
    if (!FACE_TYPE_SLIDERS.includes(p.id)) continue;
    const reach = p.id === 'age' ? VARY.age : VARY.share * ((p.max - p.min) / 2);
    const v = (out[p.id] ?? p.default) + (next() * 2 - 1) * reach;
    out[p.id] = Math.round(Math.min(p.max, Math.max(p.min, v)) * 1000) / 1000;
  }
  return out;
}
