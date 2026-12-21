import { create } from 'zustand';
import { DEFAULT_BODY_MODEL_ID, getBodyModel } from '../data/models/bodyModels';
import type { RigReport } from '../engine/rigging/rigBinding';
import type { Pose } from '../types/pose';

export type ModelStatus = 'loading' | 'ready' | 'error';

/**
 * Source of truth for the (single, in Phase 0) figure. The 3D scene reads
 * from this store and never writes pose data back into it.
 */
interface FigureState {
  bodyModelId: string;
  pose: Pose;
  modelStatus: ModelStatus;
  modelError: string | null;
  rigReport: RigReport | null;

  setBodyModel: (id: string) => void;
  setPose: (pose: Pose) => void;
  resetPose: () => void;

  /** Called by the renderer to report load results. */
  reportModelLoading: () => void;
  reportModelReady: (report: RigReport) => void;
  reportModelError: (message: string) => void;
}

export const useFigureStore = create<FigureState>()((set) => ({
  bodyModelId: DEFAULT_BODY_MODEL_ID,
  pose: {},
  modelStatus: 'loading',
  modelError: null,
  rigReport: null,

  setBodyModel: (id) => {
    if (!getBodyModel(id)) throw new Error(`Unknown body model: ${id}`);
    set((s) => (s.bodyModelId === id ? s : { bodyModelId: id, modelStatus: 'loading', modelError: null, rigReport: null }));
  },
  setPose: (pose) => set({ pose: structuredClone(pose) }),
  resetPose: () => set({ pose: {} }),

  reportModelLoading: () => set({ modelStatus: 'loading', modelError: null }),
  reportModelReady: (report) => set({ modelStatus: 'ready', rigReport: report, modelError: null }),
  reportModelError: (message) => set({ modelStatus: 'error', modelError: message }),
}));
