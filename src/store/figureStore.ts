import { create } from 'zustand';
import { DEFAULT_BODY_MODEL_ID, getBodyModel } from '../data/models/bodyModels';
import type { CanonicalJointId } from '../engine/rigging/canonicalRig';
import type { RigReport } from '../engine/rigging/rigBinding';
import { isZeroRotation, type JointRotation, type Pose, type PoseData, type Vec3 } from '../types/pose';
import { IDENTITY_TRANSFORM, type FigureTransform } from '../types/figure';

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
  modelStatus: ModelStatus;
  modelError: string | null;
  rigReport: RigReport | null;

  setBodyModel: (id: string) => void;
  setPose: (pose: Pose) => void;
  /** Replaces joint rotations and hips together (presets, imports, mirror, undo). */
  setPoseData: (data: PoseData) => void;
  setHips: (hips: Vec3) => void;
  /** Rest pose: no joint rotations, hips at rest. */
  resetPose: () => void;
  setJointRotation: (id: CanonicalJointId, rotation: JointRotation) => void;
  resetJoints: (ids: readonly CanonicalJointId[]) => void;
  setTransform: (patch: Partial<FigureTransform>) => void;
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
  modelStatus: 'loading',
  modelError: null,
  rigReport: null,

  setBodyModel: (id) => {
    if (!getBodyModel(id)) throw new Error(`Unknown body model: ${id}`);
    set((s) => (s.bodyModelId === id ? s : { bodyModelId: id, modelStatus: 'loading', modelError: null, rigReport: null }));
  },
  setPose: (pose) => set({ pose: structuredClone(pose) }),
  setPoseData: (data) => set({ pose: structuredClone(data.joints), hips: [...data.hips] }),
  setHips: (hips) => set({ hips: [...hips] }),
  resetPose: () => set({ pose: {}, hips: [0, 0, 0] }),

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

  reportModelLoading: () => set({ modelStatus: 'loading', modelError: null }),
  reportModelReady: (report) => set({ modelStatus: 'ready', rigReport: report, modelError: null }),
  reportModelError: (message) => set({ modelStatus: 'error', modelError: message }),
}));
