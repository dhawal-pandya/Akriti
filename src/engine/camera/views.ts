import { Euler, MathUtils, Vector3 } from 'three';

/**
 * Named camera views, expressed in FIGURE space (+X = figure's left,
 * +Y = up, +Z = the figure's front). "Left" means looking at the figure's
 * left side. Free orbiting is always available, so there is no "free" preset.
 */
export const CAMERA_VIEWS = [
  { id: 'front', label: 'Front', direction: [0, 0, 1] },
  { id: 'back', label: 'Back', direction: [0, 0, -1] },
  { id: 'left', label: 'Left', direction: [1, 0, 0] },
  { id: 'right', label: 'Right', direction: [-1, 0, 0] },
  { id: 'top', label: 'Top', direction: [0, 1, 0] },
  { id: 'bottom', label: 'Bottom', direction: [0, -1, 0] },
  { id: 'front-left', label: 'Front-left', direction: [1, 0, 1] },
  { id: 'front-right', label: 'Front-right', direction: [-1, 0, 1] },
] as const satisfies readonly { id: string; label: string; direction: readonly [number, number, number] }[];

export type CameraViewId = (typeof CAMERA_VIEWS)[number]['id'];

/**
 * World-space direction (target → camera) for a view, following the figure's
 * own rotation so "Front" always faces the figure. Exactly vertical views are
 * nudged so OrbitControls keeps a defined "up".
 */
export function viewDirection(view: CameraViewId, figureRotationDeg: readonly [number, number, number] = [0, 0, 0]): [number, number, number] {
  const def = CAMERA_VIEWS.find((v) => v.id === view);
  if (!def) throw new Error(`Unknown camera view: ${view}`);
  const d = new Vector3(...def.direction);
  if (Math.abs(d.y) === 1) d.z += 1e-3;
  d.applyEuler(new Euler(...figureRotationDeg.map((r) => MathUtils.degToRad(r)) as [number, number, number], 'XYZ'));
  d.normalize();
  return [d.x, d.y, d.z];
}
