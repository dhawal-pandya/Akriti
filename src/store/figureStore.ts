import { DEFAULT_SKIN } from '../data/defaults/skinTones';
import type { SceneSet } from '../types/set';
import { create } from 'zustand';
import type { BodyShape } from '../types/bodyShape';
import { normaliseShape, sameShape } from '../data/bodies/shapeParams';
import { DEFAULT_BODY_MODEL_ID, isKnownBody } from '../data/models/bodyModels';
import type { CanonicalJointId } from '../engine/rigging/canonicalRig';
import type { RigReport } from '../engine/rigging/rigBinding';
import { isZeroRotation, type JointRotation, type Pose, type PoseData, type Vec3 } from '../types/pose';
import { IDENTITY_TRANSFORM, type Attachment, type FigureTransform, type LimbAttach, type LimbInstance, type SceneObject, type SkinColour, type Wind, STILL_AIR, type FaceExpression, type BodyColours, type GarmentInstance } from '../types/figure';
import { normaliseSkin } from '../data/defaults/skinTones';
import { normaliseFace } from '../data/defaults/faceExpressions';
import { normaliseColours, sameColours } from '../data/defaults/bodyColours';

export type ModelStatus = 'loading' | 'ready' | 'error';

/**
 * Source of truth for the (single, until Phase 6) figure. The 3D scene reads
 * from this store and never writes pose data back except through actions.
 */
interface FigureState {
  bodyModelId: string;
  pose: Pose;
  /** Hips offset from rest (metres, figure space) — part of the pose, not the placement. */
  hips: Vec3;
  /** Whole-figure placement — never mixed with joint rotations. */
  transform: FigureTransform;
  /** Additional limbs (arms) beyond the base rig, in display order. */
  limbs: LimbInstance[];
  /** Catalogue assets attached to joints (hair, headwear, held objects). */
  attachments: Attachment[];
  /** Items placed in the scene on their own (detached from the body). */
  sceneObjects: SceneObject[];
  /** Skin colour; null = neutral clay / the body's own texture. */
  skin: SkinColour | null;
  /** Body shape on top of the base body (Phase 5.5); null = the stock body. */
  shape: BodyShape | null;
  /** Face expression (Roadmap 2, Phase 9); null = neutral. */
  face: FaceExpression | null;
  colours: BodyColours | null;
  /** Garments worn (Roadmap 2, Phase 10), innermost first. */
  garments: GarmentInstance[];
  /** Wind on hair and flowing items (Phase 5.8); strength 0 = still air. */
  wind: Wind;
  /** The set behind the figures (Phase 15); null, the studio's grey. Part of the scene, undone like it. */
  set: SceneSet | null;
  modelStatus: ModelStatus;
  modelError: string | null;
  rigReport: RigReport | null;

  setBodyModel: (id: string) => void;
  setSkin: (skin: SkinColour | null) => void;
  setShape: (shape: BodyShape | null) => void;
  setFace: (face: FaceExpression | null) => void;
  /** Sets some or all of the colours (null in a field: as modelled). */
  setColours: (colours: Partial<BodyColours> | null) => void;
  setGarments: (garments: GarmentInstance[]) => void;
  setWind: (wind: Wind) => void;
  setSet: (set: SceneSet | null) => void;
  setPose: (pose: Pose) => void;
  /** Replaces joint rotations and hips together (presets, imports, mirror, undo). */
  setPoseData: (data: PoseData) => void;
  setHips: (hips: Vec3) => void;
  /** Rest pose: no joint rotations, hips at rest. */
  resetPose: () => void;
  setJointRotation: (id: CanonicalJointId, rotation: JointRotation) => void;
  resetJoints: (ids: readonly CanonicalJointId[]) => void;
  setTransform: (patch: Partial<FigureTransform>) => void;

  addLimb: (limb: LimbInstance) => void;
  removeLimb: (limbId: string) => void;
  setLimbs: (limbs: LimbInstance[]) => void;
  updateLimbAttach: (limbId: string, patch: Partial<LimbAttach>) => void;
  setLimbVisible: (limbId: string, visible: boolean) => void;
  setLimbJointRotation: (limbId: string, id: CanonicalJointId, rotation: JointRotation) => void;
  resetLimbJoints: (limbId: string, ids: readonly CanonicalJointId[]) => void;

  addAttachment: (attachment: Attachment) => void;
  updateAttachment: (id: string, patch: Partial<Omit<Attachment, 'id'>>) => void;
  removeAttachment: (id: string) => void;
  setAttachments: (attachments: Attachment[]) => void;
  addSceneObject: (object: SceneObject) => void;
  updateSceneObject: (id: string, patch: Partial<Omit<SceneObject, 'id'>>) => void;
  removeSceneObject: (id: string) => void;
  resetTransform: () => void;

  /** Called by the renderer to report load results. */
  reportModelLoading: () => void;
  reportModelReady: (report: RigReport) => void;
  reportModelError: (message: string) => void;
}

export const useFigureStore = create<FigureState>()((set) => ({
  bodyModelId: DEFAULT_BODY_MODEL_ID,
  pose: {},
  hips: [0, 0, 0],
  transform: IDENTITY_TRANSFORM,
  limbs: [],
  attachments: [],
  sceneObjects: [],
  skin: { ...DEFAULT_SKIN },
  shape: null,
  face: null,
  colours: null,
  garments: [],
  wind: STILL_AIR,
  set: null,
  modelStatus: 'loading',
  modelError: null,
  rigReport: null,

  setSkin: (skin) => {
    const next = normaliseSkin(skin);
    set((s) => (JSON.stringify(s.skin) === JSON.stringify(next) ? s : { skin: next }));
  },
  setShape: (shape) => {
    const next = normaliseShape(shape);
    set((s) => (sameShape(s.shape, next) ? s : { shape: next }));
  },
  setFace: (face) => {
    const next = normaliseFace(face);
    set((s) => (s.face?.expression === next?.expression && s.face?.amount === next?.amount ? s : { face: next }));
  },
  setColours: (colours) => {
    set((s) => {
      const next = colours === null ? null : normaliseColours({ ...(s.colours ?? {}), ...colours });
      return sameColours(s.colours, next) ? s : { colours: next };
    });
  },
  setGarments: (garments) => set((s) => (JSON.stringify(s.garments) === JSON.stringify(garments) ? s : { garments: structuredClone(garments) })),
  setSet: (next) => set({ set: next ? { ...next } : null }),
  setWind: (wind) => {
    const next: Wind = { direction: ((Math.round(wind.direction) % 360) + 360) % 360, strength: Math.min(1, Math.max(0, wind.strength)) };
    set((s) => (s.wind.direction === next.direction && s.wind.strength === next.strength ? s : { wind: next }));
  },
  setBodyModel: (id) => {
    if (!isKnownBody(id)) throw new Error(`Unknown body model: ${id}`);
    set((s) => (s.bodyModelId === id ? s : { bodyModelId: id, modelStatus: 'loading', modelError: null, rigReport: null }));
  },
  setPose: (pose) => set({ pose: structuredClone(pose) }),
  setPoseData: (data) => set({ pose: structuredClone(data.joints), hips: [...data.hips] }),
  setHips: (hips) => set({ hips: [...hips] }),
  // Rest pose for every joint, including additional arms (their placement is kept).
  resetPose: () =>
    set((s) => ({ pose: {}, hips: [0, 0, 0], limbs: s.limbs.some((l) => Object.keys(l.pose).length) ? s.limbs.map((l) => ({ ...l, pose: {} })) : s.limbs })),

  setJointRotation: (id, rotation) =>
    set((s) => {
      const pose = { ...s.pose };
      // Keep poses sparse: a joint at rest has no entry.
      if (isZeroRotation(rotation)) delete pose[id];
      else pose[id] = { x: rotation.x, y: rotation.y, z: rotation.z };
      return { pose };
    }),

  resetJoints: (ids) =>
    set((s) => {
      const pose = { ...s.pose };
      for (const id of ids) delete pose[id];
      return { pose };
    }),

  setTransform: (patch) => set((s) => ({ transform: { ...s.transform, ...patch } })),
  resetTransform: () => set({ transform: IDENTITY_TRANSFORM }),

  addLimb: (limb) => set((s) => ({ limbs: [...s.limbs, structuredClone(limb)] })),
  // Removing a limb also removes everything attached to it: no dangling references.
  removeLimb: (limbId) =>
    set((s) => ({
      limbs: s.limbs.filter((l) => l.id !== limbId),
      attachments: s.attachments.some((a) => a.target.limbId === limbId) ? s.attachments.filter((a) => a.target.limbId !== limbId) : s.attachments,
    })),
  setLimbs: (limbs) =>
    set((s) => {
      const ids = new Set(limbs.map((l) => l.id));
      const attachments = s.attachments.filter((a) => !a.target.limbId || ids.has(a.target.limbId));
      return { limbs: structuredClone(limbs), attachments: attachments.length === s.attachments.length ? s.attachments : attachments };
    }),
  updateLimbAttach: (limbId, patch) =>
    set((s) => ({ limbs: s.limbs.map((l) => (l.id === limbId ? { ...l, attach: { ...l.attach, ...patch } } : l)) })),
  setLimbVisible: (limbId, visible) => set((s) => ({ limbs: s.limbs.map((l) => (l.id === limbId ? { ...l, visible } : l)) })),
  setLimbJointRotation: (limbId, id, rotation) =>
    set((s) => ({
      limbs: s.limbs.map((l) => {
        if (l.id !== limbId) return l;
        const pose = { ...l.pose };
        if (isZeroRotation(rotation)) delete pose[id];
        else pose[id] = { x: rotation.x, y: rotation.y, z: rotation.z };
        return { ...l, pose };
      }),
    })),
  resetLimbJoints: (limbId, ids) =>
    set((s) => ({
      limbs: s.limbs.map((l) => {
        if (l.id !== limbId) return l;
        const pose = { ...l.pose };
        for (const id of ids) delete pose[id];
        return { ...l, pose };
      }),
    })),

  addAttachment: (attachment) => set((s) => ({ attachments: [...s.attachments, structuredClone(attachment)] })),
  updateAttachment: (id, patch) => set((s) => ({ attachments: s.attachments.map((a) => (a.id === id ? { ...a, ...structuredClone(patch) } : a)) })),
  removeAttachment: (id) => set((s) => ({ attachments: s.attachments.filter((a) => a.id !== id) })),
  setAttachments: (attachments) => set({ attachments: structuredClone(attachments) }),
  addSceneObject: (object) => set((s) => ({ sceneObjects: [...s.sceneObjects, structuredClone(object)] })),
  updateSceneObject: (id, patch) => set((s) => ({ sceneObjects: s.sceneObjects.map((o) => (o.id === id ? { ...o, ...structuredClone(patch) } : o)) })),
  removeSceneObject: (id) => set((s) => ({ sceneObjects: s.sceneObjects.filter((o) => o.id !== id) })),

  reportModelLoading: () => set({ modelStatus: 'loading', modelError: null }),
  reportModelReady: (report) => set({ modelStatus: 'ready', rigReport: report, modelError: null }),
  reportModelError: (message) => set({ modelStatus: 'error', modelError: message }),
}));
