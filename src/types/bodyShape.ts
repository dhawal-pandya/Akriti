/**
 * A figure's body shape (Phase 5.5): values for the shape sliders on top of
 * its base body (`bodyModelId`). Missing values are at their default. Plain
 * data: the rig is never changed by it, only bone lengths, sizes and the
 * generated mass shapes (see `engine/rigging/bodyShape.ts`).
 */
export type ShapeParamId =
  | 'height'
  | 'headSize'
  | 'neckLength'
  | 'shoulderWidth'
  | 'chest'
  | 'waist'
  | 'hipWidth'
  | 'armLength'
  | 'handSize'
  | 'legLength'
  | 'footSize'
  | 'muscleArms'
  | 'muscleTorso'
  | 'muscleLegs'
  | 'weight'
  | 'belly'
  | 'muscleShoulders'
  | 'muscleUpperArms'
  | 'muscleForearms'
  | 'muscleThighs'
  | 'muscleCalves'
  | 'neckThickness'
  | 'bust'
  | 'glutes'
  | 'muzzle'
  | 'brow'
  | 'jaw'
  | 'nose'
  | 'cheeks'
  | 'noseCut'
  | 'earsCut'
  | 'softFace'
  | 'eyesOpen'
  | 'browThickness'
  | 'lashes'
  | 'definition';

export type ShapeValues = Partial<Record<ShapeParamId, number>>;

export interface BodyShape {
  /** The body type it started from (a built-in type id), if any; informational. */
  type: string | null;
  values: ShapeValues;
}
