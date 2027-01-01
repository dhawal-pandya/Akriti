import { creatureRigId, isCreatureBody } from '../../engine/creatures/creatureJoints';
import { DEFAULT_SKIN } from '../../data/defaults/skinTones';
import { DEFAULT_BODY_MODEL_ID } from '../../data/models/bodyModels';
import { startingPose } from '../../data/presets/startingPose';
import { currentDefaults } from '../../store/preferences';
import { CANONICAL_RIG_ID, POSE_FORMAT, POSE_VERSION, PROJECT_FORMAT, PROJECT_VERSION, type PoseDocument, type ProjectDocument } from '../../persistence/schemas';
import { useFigureStore } from '../../store/figureStore';
import { useProjectStore } from '../../store/projectStore';
import { pickFigureData, useCompositionStore } from '../../store/compositionStore';
import type { FigureData } from '../../types/figure';
import { DEFAULT_CAMERA, useWorkspaceStore } from '../../store/workspaceStore';
import { STILL_AIR } from '../../types/figure';
import { defaultHairFor } from '../../data/assets/hairStyles';
import { IDENTITY_TRANSFORM } from '../../types/figure';
import { cancelPendingContacts, measureFigureContacts } from '../posing/contactActions';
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

type FigureDoc = ProjectDocument['figures'][0];

function figureDocument(id: string, name: string, f: FigureData): FigureDoc {
  return {
    id,
    name,
    bodyModelId: f.bodyModelId,
    skin: structuredClone(f.skin),
    shape: structuredClone(f.shape),
    face: f.face ? { ...f.face } : null,
    colours: f.colours ? { ...f.colours } : null,
    garments: structuredClone(f.garments ?? []),
    transform: structuredClone(f.transform),
    pose: { joints: plainPose(f.pose), hips: [...f.hips] },
    limbs: f.limbs.map((l) => ({ ...structuredClone(l), pose: plainPose(l.pose) })),
    attachments: structuredClone(f.attachments),
  };
}

export function figureOfDocument(f: FigureDoc): FigureData {
  return {
    bodyModelId: f.bodyModelId,
    pose: structuredClone(f.pose.joints),
    hips: [...f.pose.hips],
    transform: structuredClone(f.transform),
    limbs: structuredClone(f.limbs),
    attachments: structuredClone(f.attachments),
    skin: structuredClone(f.skin),
    shape: structuredClone(f.shape),
    face: f.face ? { ...f.face } : null,
    colours: f.colours ? { ...f.colours } : null,
    garments: structuredClone(f.garments ?? []),
  };
}

/** Snapshot of the current composition as a project document. */
export function captureProject(): ProjectDocument {
  const p = useProjectStore.getState();
  const f = useFigureStore.getState();
  const w = useWorkspaceStore.getState();
  const c = useCompositionStore.getState();
  const live = pickFigureData(f);
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    id: p.id,
    name: p.name,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    figures: c.figures.flatMap((e) => {
      const data = e.id === c.activeId ? live : c.parked[e.id];
      return data ? [figureDocument(e.id, e.name, data)] : [];
    }),
    scene: {
      showGrid: w.showGrid,
      materialMode: w.materialMode,
      objects: structuredClone(f.sceneObjects),
      wind: { ...f.wind },
      lighting: { preset: w.lighting, intensity: w.lightIntensity },
      background: w.background,
      floor: w.floor,
      finish: w.finish,
      links: structuredClone(c.links),
      crowd: structuredClone(c.crowd),
      set: f.set ? { ...f.set } : null,
    },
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
  // Settings → Defaults: the lighting and floor new projects start with.
  const d = currentDefaults();
  const body = DEFAULT_BODY_MODEL_ID;
  const start = startingPose(body);
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    id: createId(),
    name,
    createdAt: t,
    updatedAt: t,
    figures: [{ id: createId(), name: 'Figure 1', bodyModelId: body, skin: { ...DEFAULT_SKIN }, shape: null, face: null, colours: null, garments: [], transform: structuredClone(IDENTITY_TRANSFORM) as ProjectDocument['figures'][0]['transform'], pose: { joints: plainPose(start.joints), hips: start.hips }, limbs: [], attachments: [defaultHair(body)] }],
    scene: { showGrid: true, materialMode: 'clay', objects: [], wind: { ...STILL_AIR }, lighting: { preset: d.lighting, intensity: 1 }, background: null, floor: d.floor, finish: 'natural', links: [], set: null, crowd: [] },
    camera: structuredClone(DEFAULT_CAMERA),
  };
}

/**
 * Writes a document into the stores. `restoreCamera: false` re-frames the
 * figure instead (new projects). Callers handle history and autosave.
 */
export function loadIntoStores(doc: ProjectDocument, options: { persisted: boolean; restoreCamera: boolean }): void {
  loadComposition(doc, options);
  useProjectStore.setState({
    id: doc.id,
    name: doc.name,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    persisted: options.persisted,
    status: options.persisted ? 'saved' : 'new',
    statusMessage: null,
  });
}

/**
 * Loads a document's composition (figures, contacts, scene look, camera) into
 * the stores, leaving the project itself (id, name, dates) as it is: used to
 * open a project, and to load a starter scene into the current project.
 */
export function loadComposition(doc: ProjectDocument, options: { restoreCamera: boolean }): void {
  const [first, ...rest] = doc.figures;
  const active = figureOfDocument(first!);
  cancelPendingContacts();
  useCompositionStore.setState({
    figures: doc.figures.map((f) => ({ id: f.id, name: f.name })),
    activeId: first!.id,
    parked: Object.fromEntries(rest.map((f) => [f.id, figureOfDocument(f)])),
    links: structuredClone(doc.scene.links ?? []),
    crowd: structuredClone(doc.scene.crowd ?? []),
  });
  const f = useFigureStore.getState();
  f.setBodyModel(active.bodyModelId);
  useFigureStore.setState({
    pose: active.pose,
    hips: active.hips,
    transform: active.transform,
    limbs: active.limbs,
    attachments: active.attachments,
    sceneObjects: structuredClone(doc.scene.objects),
    skin: active.skin,
    shape: active.shape,
    face: active.face,
    colours: active.colours,
    garments: active.garments,
    wind: { ...doc.scene.wind },
    set: doc.scene.set ? { ...doc.scene.set } : null,
  });
  const w = useWorkspaceStore.getState();
  useWorkspaceStore.setState({
    showGrid: doc.scene.showGrid,
    materialMode: doc.scene.materialMode,
    lighting: doc.scene.lighting.preset,
    lightIntensity: doc.scene.lighting.intensity,
    background: doc.scene.background,
    floor: doc.scene.floor,
    finish: doc.scene.finish,
    projection: doc.camera.projection === 'orthographic' ? 'orthographic' : 'perspective',
    selection: null,
    figureGroup: [],
    measurePoints: [],
  });
  if (options.restoreCamera) w.requestCamera(doc.camera);
  else w.requestCameraReset();
}

export function capturePose(): PoseDocument {
  const f = useFigureStore.getState();
  const measured = measureFigureContacts();
  return {
    format: POSE_FORMAT,
    version: POSE_VERSION,
    // A creature's pose is for its species (Phase 14).
    rig: isCreatureBody(f.bodyModelId) ? creatureRigId(f.bodyModelId) : CANONICAL_RIG_ID,
    name: useProjectStore.getState().name,
    sourceBodyModelId: f.bodyModelId,
    pose: { joints: plainPose(f.pose), hips: [...f.hips] },
    ...(f.limbs.length ? { limbPoses: Object.fromEntries(f.limbs.map((l) => [l.id, plainPose(l.pose)])) } : {}),
    // Measured on the displayed body, so the pose can re-make them on another body.
    ...(measured ? { contacts: measured.contacts, grounded: measured.grounded } : {}),
  };
}
