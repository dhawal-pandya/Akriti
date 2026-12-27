/**
 * Pose lab (tests and authoring, node only): a bundled body with its real
 * skeleton AND skinned mesh, so poses can be measured exactly as the app
 * renders them — joint positions, palm placement and facing, the lowest point
 * of the skin. The measurements themselves live in the engine
 * (`engine/rigging/bodyProbe.ts`) and are shared with the running app.
 *
 * Coordinates are figure space at the figure's rest placement: metres,
 * +X = figure's left, +Y up, +Z = facing direction, floor at y = 0 once grounded.
 */
import { getBodyModel } from '../data/models/bodyModels';
import { createBodyProbe, type BodyProbe } from '../engine/rigging/bodyProbe';
import { bindRig } from '../engine/rigging/rigBinding';
import { UE_MANNEQUIN_MAPPING } from '../engine/rigging/rigMappings';
import { findSkinnedMeshes, loadSkeletonFromGlb } from './glbSkeleton';

export { kneeHeight, lowestOf, skinDistance, soleHeights, type Palm } from '../engine/rigging/bodyProbe';
export { minimise } from '../engine/posing/minimise';

export interface Lab extends BodyProbe {
  bodyId: string;
  /** The loaded scene root (for proportion experiments on the lab's own copy). */
  root: import('three').Object3D;
}

const cache = new Map<string, Promise<Lab>>();

/** The shared lab for a body (cached: tests must leave its skeleton as they found it). */
export function loadLab(bodyId: string): Promise<Lab> {
  let p = cache.get(bodyId);
  if (!p) {
    p = buildLab(bodyId);
    cache.set(bodyId, p);
  }
  return p;
}

/**
 * A private lab, not cached: for tests that change the body's proportions.
 * `adjust` runs on the bound skeleton before measuring starts (e.g. moving a
 * joint along its bone to lengthen a limb, or scaling the head).
 */
export async function buildLab(bodyId: string, adjust?: (binding: import('../engine/rigging/rigBinding').RigBinding) => void): Promise<Lab> {
  const model = getBodyModel(bodyId);
  if (!model) throw new Error(`Unknown body ${bodyId}`);
  const root = await loadSkeletonFromGlb(model.path, { meshes: true });
  const binding = bindRig(root, UE_MANNEQUIN_MAPPING);
  adjust?.(binding);
  const meshes = findSkinnedMeshes(root);
  // The body as the app shows it by default (Phase 13.7): the shape engine on, no slider moved, so the
  // feminine body is soft here as there, and the stored fits are measured on it.
  const { prepareShapeRig, applyBodyShape } = await import('../engine/rigging/bodyShape');
  const { bodySoftness } = await import('../data/bodies/bodyTypes');
  const body = [...meshes].sort((a, b) => b.geometry.getAttribute('position').count - a.geometry.getAttribute('position').count)[0] ?? null;
  applyBodyShape(prepareShapeRig(root, binding, meshes, body, bodySoftness(bodyId)), {});
  return Object.assign(createBodyProbe(root, binding, meshes), { bodyId, root });
}

/**
 * A private lab whose body can be reshaped (Phase 5.5): `reshape(values)`
 * applies a shape with the app's shape engine and returns a fresh probe of
 * the reshaped body (the skeleton left at rest).
 */
export async function buildShapedLab(bodyId: string): Promise<{
  rig: import('../engine/rigging/bodyShape').ShapeRig;
  reshape: (values: import('../types/bodyShape').ShapeValues) => Lab;
}> {
  const { prepareShapeRig, applyBodyShape } = await import('../engine/rigging/bodyShape');
  const model = getBodyModel(bodyId);
  if (!model) throw new Error(`Unknown body ${bodyId}`);
  const root = await loadSkeletonFromGlb(model.path, { meshes: true });
  const binding = bindRig(root, UE_MANNEQUIN_MAPPING);
  const meshes = findSkinnedMeshes(root);
  const body = [...meshes].sort((a, b) => b.geometry.getAttribute('position').count - a.geometry.getAttribute('position').count)[0] ?? null;
  const { bodySoftness } = await import('../data/bodies/bodyTypes');
  const rig = prepareShapeRig(root, binding, meshes, body, bodySoftness(bodyId));
  // The face morphs, as the app adds them: the face feature sliders reshape the head through them.
  const { addFaceMorphs } = await import('../engine/rigging/faceExpressions');
  const { Matrix4 } = await import('three');
  // The node loader keeps mesh names, not materials: the brows by name, the eyes the smallest mesh left.
  const count = (m: { geometry: { getAttribute(n: string): { count: number } } }) => m.geometry.getAttribute('position').count;
  const brows = meshes.find((m) => m !== body && /brow/i.test(m.name)) ?? null;
  const eyes = meshes.filter((m) => m !== body && m !== brows).sort((a, b) => count(a) - count(b))[0] ?? null;
  if (body) addFaceMorphs(body, brows, eyes, binding, new Matrix4());
  return {
    rig,
    reshape(values) {
      applyBodyShape(rig, values);
      return Object.assign(createBodyProbe(root, binding, meshes), { bodyId, root });
    },
  };
}
