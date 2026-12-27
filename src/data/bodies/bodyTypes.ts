import type { ShapeValues } from '../../types/bodyShape';

/**
 * Built-in body types (Phase 5.5): named shapes on the two stock bodies. The
 * stock bodies themselves are the "Superhero" type. Values are slider values
 * (see shapeParams.ts); anything not listed stays at its default. Where men's
 * and women's builds differ (where weight settles, how broad a strong build
 * gets), a type has its own values per base body.
 */
export type BodyGender = 'masculine' | 'feminine';

export interface BodyType {
  id: string;
  name: string;
  description: string;
  /** A build for one base body only (Phase 13.7: petite, curvy and full-figured women; portly and slight men). */
  gender?: BodyGender;
  /** Values per base body; `common` applies to both. */
  common: ShapeValues;
  masculine?: ShapeValues;
  feminine?: ShapeValues;
}

export const BODY_TYPES: readonly BodyType[] = [
  // The sculpt as it comes, its muscle lines sharp on either body.
  { id: 'superhero', name: 'Superhero', description: 'The stock body: tall, broad and defined', common: {}, feminine: { definition: 1 } },
  {
    id: 'lean',
    name: 'Lean',
    description: 'Slim and long, little muscle',
    common: { weight: -0.5, muscleArms: -0.4, muscleTorso: -0.4, muscleLegs: -0.3, chest: -0.4, waist: -0.4, shoulderWidth: 0.94 },
  },
  {
    id: 'average',
    name: 'Average',
    description: 'An everyday build, a little soft',
    common: { weight: 0.3, muscleArms: -0.3, muscleTorso: -0.4, muscleLegs: -0.2, waist: 0.3, belly: 0.15, shoulderWidth: 0.95, height: 0.97 },
    // Weight settles more on the belly on the masculine body, on the hips on the feminine.
    masculine: { belly: 0.25 },
    feminine: { hipWidth: 1.05, belly: 0.1 },
  },
  {
    id: 'soft',
    name: 'Soft',
    description: 'Soft: the muscles smoothed away, a gentle face (rounder jaw, open eyes, finer brows)',
    // Phase 13.7 (your request: the goddesses in soft forms; "most of the softness comes from the facial
    // features … for the body we can just smoothen the muscles"; "let go of this instinct to make the hips
    // too wide"): the body's muscles eased and their lines gone, a woman's hips a touch narrower than the
    // stock body's; the face soft (its planes smoothed, the jaw rounder, the eyes a little more open, the
    // brows and the lash line finer).
    common: { definition: -1, muscleArms: -0.5, muscleTorso: -0.5, muscleLegs: -0.4, muscleShoulders: -0.5, muscleUpperArms: -0.4, muscleForearms: -0.3, muscleThighs: -0.2, muscleCalves: -0.3, neckThickness: -0.3, softFace: 0.7, eyesOpen: 0.2, browThickness: -0.3 },
    feminine: { hipWidth: 0.95, softFace: 1, eyesOpen: 0.35, browThickness: -0.8, lashes: -0.6 },
  },
  {
    id: 'athletic',
    name: 'Athletic',
    description: 'A runner or dancer: toned, light',
    common: { weight: -0.2, muscleArms: 0.3, muscleLegs: 0.5, muscleTorso: 0.2, waist: -0.3 },
    masculine: { shoulderWidth: 1.04 },
    // Toned: most of the sculpt's definition back.
    feminine: { muscleLegs: 0.6, hipWidth: 1.03, definition: 0.8 },
  },
  {
    id: 'muscular',
    name: 'Muscular',
    description: 'A wrestler: heavy muscle, broad shoulders',
    common: { muscleArms: 1, muscleTorso: 1, muscleLegs: 0.8, weight: 0.2, chest: 0.6, shoulderWidth: 1.1, neckLength: 0.9 },
    // A strong woman's build: broad but not a man's frame.
    feminine: { muscleTorso: 0.8, chest: 0.3, shoulderWidth: 1.06, neckLength: 0.95, muscleLegs: 0.9, definition: 1 },
  },
  {
    id: 'mighty',
    name: 'Mighty',
    description: 'More muscle than Muscular, a bull neck and a deep chest: the vanaras, Bhima',
    // Every muscle slider near its top, the shoulders and neck thickened: past what the Muscular wrestler carries.
    common: { muscleArms: 1, muscleTorso: 1, muscleLegs: 1, weight: 0.3, chest: 0.85, shoulderWidth: 1.16, neckLength: 0.85, neckThickness: 0.8, muscleShoulders: 0.8, muscleUpperArms: 0.7, muscleForearms: 0.6, muscleThighs: 0.7, muscleCalves: 0.5 },
    feminine: { chest: 0.4, shoulderWidth: 1.09, neckLength: 0.92, neckThickness: 0.5, muscleTorso: 0.85, definition: 1 },
  },
  {
    id: 'heavy',
    name: 'Heavy',
    description: 'A large, heavy body with a belly',
    common: { weight: 1, belly: 0.7, waist: 0.8, chest: 0.3, hipWidth: 1.08, muscleArms: -0.2, muscleTorso: -0.3 },
    masculine: { belly: 0.85, hipWidth: 1.04 },
    feminine: { belly: 0.5, hipWidth: 1.14, chest: 0.5, waist: 0.6 },
  },
  // Phase 13.7 (your request: cute and motherly women, men who don't all look alike): softer builds, each on its own
  // body. The hips kept modest (your note: "let go of this instinct to make the hips too wide").
  {
    id: 'petite',
    name: 'Petite',
    gender: 'feminine',
    description: 'Small and slight: shorter, a narrow frame, small hands and feet',
    common: { height: 0.92, headSize: 1.03, shoulderWidth: 0.93, chest: -0.3, waist: -0.3, hipWidth: 0.94, weight: -0.2, bust: -0.2, muscleArms: -0.4, muscleTorso: -0.4, muscleLegs: -0.3, neckLength: 0.95, neckThickness: -0.3, handSize: 0.92, footSize: 0.9 },
  },
  {
    id: 'curvy',
    name: 'Curvy',
    gender: 'feminine',
    description: 'A full bust and hips, a narrow waist, soft',
    common: { weight: 0.15, bust: 0.7, glutes: 0.5, hipWidth: 1.05, waist: -0.4, chest: 0.1, muscleArms: -0.3, muscleTorso: -0.4, muscleLegs: -0.1, muscleThighs: 0.2, definition: -0.5 },
  },
  {
    id: 'full-figured',
    name: 'Full-figured',
    gender: 'feminine',
    description: 'Heavier and soft all over: a full bust, hips and belly',
    common: { weight: 0.7, bust: 1, glutes: 0.7, hipWidth: 1.08, waist: 0.4, belly: 0.35, chest: 0.3, muscleArms: -0.2, muscleTorso: -0.3, neckThickness: 0.2, definition: -1 },
  },
  {
    id: 'portly',
    name: 'Portly',
    gender: 'masculine',
    description: 'A pot belly and a soft, heavy middle: the comfortable merchant, the priest',
    common: { weight: 0.7, belly: 1, waist: 1, chest: 0.2, hipWidth: 1.06, shoulderWidth: 0.97, muscleArms: -0.4, muscleTorso: -0.5, muscleLegs: -0.3, muscleShoulders: -0.3, neckThickness: 0.3, definition: -1 },
  },
  {
    id: 'slight',
    name: 'Slight',
    gender: 'masculine',
    description: 'Narrow and light: thin arms, a narrow chest',
    common: { height: 0.96, weight: -0.5, shoulderWidth: 0.92, chest: -0.6, waist: -0.4, muscleArms: -0.5, muscleTorso: -0.5, muscleLegs: -0.5, muscleShoulders: -0.5, muscleUpperArms: -0.4, muscleForearms: -0.3, muscleThighs: -0.3, muscleCalves: -0.3, neckThickness: -0.5, handSize: 0.95, definition: -0.8 },
  },
  {
    id: 'elder',
    name: 'Elder',
    description: 'Older: softer, a little shorter, less muscle',
    common: { height: 0.96, weight: 0.25, belly: 0.35, muscleArms: -0.5, muscleTorso: -0.5, muscleLegs: -0.4, chest: -0.3, neckLength: 0.92, shoulderWidth: 0.95 },
    masculine: { belly: 0.45 },
    feminine: { hipWidth: 1.04 },
  },
  {
    id: 'youthful',
    name: 'Youthful',
    description: 'Young and slight: shorter, a larger head',
    common: { height: 0.92, headSize: 1.07, weight: -0.2, muscleArms: -0.4, muscleTorso: -0.5, muscleLegs: -0.3, shoulderWidth: 0.92, handSize: 0.94, chest: -0.3 },
  },
  {
    id: 'dwarf',
    name: 'Dwarf',
    description: 'Short, thick limbs, a large head and a round belly: the ganas, Vamana, Apasmara',
    // The bronzes' ganas and Apasmara: a squat body, legs and arms about three quarters of a man's, a pot belly, a heavy neck.
    common: { height: 0.9, legLength: 0.7, armLength: 0.74, headSize: 1.25, neckLength: 0.78, neckThickness: 0.7, shoulderWidth: 0.96, handSize: 0.92, footSize: 0.92, weight: 0.6, belly: 0.75, waist: 0.9, chest: 0.3, muscleTorso: -0.5, muscleArms: 0.3, muscleLegs: 0.4 },
    feminine: { hipWidth: 1.06, bust: -0.2 },
  },
];

export const BODY_TYPE_MAP = new Map(BODY_TYPES.map((t) => [t.id, t]));

/** The types listed on a base body: every type but those for the other body only. */
export function bodyTypesFor(gender: BodyGender): BodyType[] {
  return BODY_TYPES.filter((t) => !t.gender || t.gender === gender);
}

/** A type's slider values on a base body. */
export function bodyTypeValues(type: BodyType, gender: BodyGender): ShapeValues {
  return { ...type.common, ...(type[gender] ?? {}) };
}

/** Masculine for ubc-male, feminine for ubc-female (and anything built on them). */
export function genderOf(bodyModelId: string): BodyGender {
  return bodyModelId.startsWith('ubc-female') ? 'feminine' : 'masculine';
}

/**
 * How soft each body is at its own default, Muscle definition 0 (Roadmap 2,
 * Phase 13.7): the feminine sculpt's drawn muscle lines are mostly smoothed
 * away, so a woman starts soft; the stock, defined look is a build to pick
 * (Athletic, Superhero, Muscular, Mighty). The masculine body keeps its sculpt.
 */
export const BASE_SOFTNESS: Readonly<Record<BodyGender, number>> = { feminine: 0.75, masculine: 0 };

export function bodySoftness(bodyModelId: string): number {
  return BASE_SOFTNESS[genderOf(bodyModelId)];
}
