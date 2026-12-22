import { DEFAULT_BODY_MODEL_ID } from '../../data/models/bodyModels';
import { CANONICAL_RIG_ID, POSE_FORMAT, POSE_VERSION, PROJECT_FORMAT, PROJECT_VERSION, type PoseDocument, type ProjectDocument } from '../../persistence/schemas';
import { useFigureStore } from '../../store/figureStore';
import { useProjectStore } from '../../store/projectStore';
import { DEFAULT_CAMERA, useWorkspaceStore } from '../../store/workspaceStore';
import { STILL_AIR } from '../../types/figure';
import { defaultHairFor } from '../../data/assets/hairStyles';
import { IDENTITY_TRANSFORM } from '../../types/figure';
import { measureFigureContacts } from '../posing/contactActions';
import { plainPose } from '../posing/poseOps';

/**
 * Conversion between live stores and portable documents. Documents are plain
 * JSON (no three.js / React objects) and fully describe the composition.
 */

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const nowIso = () => new Date().toISOString();

/** Snapshot of the current composition as a project document. */
export function captureProject(): ProjectDocument {
  const p = useProjectStore.getState();
  const f = useFigureStore.getState();
  const w = useWorkspaceStore.getState();
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    id: p.id,
    name: p.name,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    figures: [
      {
        id: p.figureId,
        bodyModelId: f.bodyModelId,
        skin: structuredClone(f.skin),
        shape: structuredClone(f.shape),
        transform: structuredClone(f.transform),
        pose: { joints: plainPose(f.pose), hips: [...f.hips] },
        limbs: f.limbs.map((l) => ({ ...structuredClone(l), pose: plainPose(l.pose) })),
        attachments: structuredClone(f.attachments),
      },
    ],
    scene: { showGrid: w.showGrid, materialMode: w.materialMode, objects: structuredClone(f.sceneObjects), wind: { ...f.wind } },
    camera: structuredClone(w.camera),
  };
}

/** The default hair for a body, as an attachment (new figures are not bald). */
export function defaultHair(bodyModelId: string): ProjectDocument['figures'][0]['attachments'][0] {
  return { id: createId(), assetId: defaultHairFor(bodyModelId), target: { jointId: 'head' }, transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 }, visible: true };
}

/** A blank project document (rest pose, default body with its default hair, default scene). */
export function blankProject(name = 'Untitled project'): ProjectDocument {
  const t = nowIso();
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    id: createId(),
    name,
    createdAt: t,
    updatedAt: t,
    figures: [{ id: createId(), bodyModelId: DEFAULT_BODY_MODEL_ID, skin: null, shape: null, transform: structuredClone(IDENTITY_TRANSFORM) as ProjectDocument['figures'][0]['transform'], pose: { joints: {}, hips: [0, 0, 0] }, limbs: [], attachments: [defaultHair(DEFAULT_BODY_MODEL_ID)] }],
    scene: { showGrid: true, materialMode: 'clay', objects: [], wind: { ...STILL_AIR } },
    camera: structuredClone(DEFAULT_CAMERA),
  };
}

/**
 * Writes a document into the stores. `restoreCamera: false` re-frames the
 * figure instead (new projects). Callers handle history and autosave.
 */
export function loadIntoStores(doc: ProjectDocument, options: { persisted: boolean; restoreCamera: boolean }): void {
  const figure = doc.figures[0]!;
  const f = useFigureStore.getState();
  f.setBodyModel(figure.bodyModelId);
  useFigureStore.setState({
    pose: structuredClone(figure.pose.joints),
    hips: [...figure.pose.hips],
    transform: structuredClone(figure.transform),
    limbs: structuredClone(figure.limbs),
    attachments: structuredClone(figure.attachments),
    sceneObjects: structuredClone(doc.scene.objects),
    skin: structuredClone(figure.skin),
    shape: structuredClone(figure.shape),
    wind: { ...doc.scene.wind },
  });
  const w = useWorkspaceStore.getState();
  useWorkspaceStore.setState({ showGrid: doc.scene.showGrid, materialMode: doc.scene.materialMode, selection: null });
  if (options.restoreCamera) w.requestCamera(doc.camera);
  else w.requestCameraReset();
  useProjectStore.setState({
    id: doc.id,
    name: doc.name,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    figureId: figure.id,
    persisted: options.persisted,
    status: options.persisted ? 'saved' : 'new',
    statusMessage: null,
  });
}

export function capturePose(): PoseDocument {
  const f = useFigureStore.getState();
  const measured = measureFigureContacts();
  return {
    format: POSE_FORMAT,
    version: POSE_VERSION,
    rig: CANONICAL_RIG_ID,
    name: useProjectStore.getState().name,
    sourceBodyModelId: f.bodyModelId,
    pose: { joints: plainPose(f.pose), hips: [...f.hips] },
    ...(f.limbs.length ? { limbPoses: Object.fromEntries(f.limbs.map((l) => [l.id, plainPose(l.pose)])) } : {}),
    // Measured on the displayed body, so the pose can re-make them on another body.
    ...(measured ? { contacts: measured.contacts, grounded: measured.grounded } : {}),
  };
}
