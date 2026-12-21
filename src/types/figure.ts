/** Whole-figure placement in the scene. Rotation in degrees (XYZ), position in metres. */
export interface FigureTransform {
  position: [number, number, number];
  rotation: [number, number, number];
}

export const IDENTITY_TRANSFORM: Readonly<FigureTransform> = Object.freeze({
  position: [0, 0, 0] as [number, number, number],
  rotation: [0, 0, 0] as [number, number, number],
});
