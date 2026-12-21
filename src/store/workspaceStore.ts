import { create } from 'zustand';

export type Theme = 'light' | 'dark';
export type MaterialMode = 'clay' | 'textured';
/** unsupported: no WebGL; lost: context lost at runtime; failed: renderer threw. */
export type RendererStatus = 'ok' | 'unsupported' | 'lost' | 'failed';

export interface CameraState {
  position: [number, number, number];
  target: [number, number, number];
}

/** Initial camera before the viewport has measured itself and framed the figure. */
export const DEFAULT_CAMERA: CameraState = {
  position: [0.6, 1.35, 3.6],
  target: [0, 0.95, 0],
};

/** Default three-quarter-ish front view direction (target → camera). */
export const DEFAULT_VIEW_DIRECTION: [number, number, number] = [0.16, 0.1, 1];
export const CAMERA_FOV_DEG = 35;

const THEME_KEY = 'akriti.theme';

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function applyThemeClass(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

interface WorkspaceState {
  theme: Theme;
  materialMode: MaterialMode;
  showSkeleton: boolean;
  showGrid: boolean;
  inspectorOpen: boolean;
  /** Last settled camera state (updated when an orbit/pan/zoom gesture ends). */
  camera: CameraState;
  /** Incremented to ask the viewport to return the camera to its default. */
  cameraResetToken: number;
  rendererStatus: RendererStatus;

  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
  setMaterialMode: (m: MaterialMode) => void;
  toggleSkeleton: () => void;
  toggleGrid: () => void;
  setInspectorOpen: (open: boolean) => void;
  setCamera: (c: CameraState) => void;
  requestCameraReset: () => void;
  setRendererStatus: (s: RendererStatus) => void;
}

export const useWorkspaceStore = create<WorkspaceState>()((set, get) => ({
  theme: readTheme(),
  materialMode: 'clay',
  showSkeleton: false,
  showGrid: true,
  inspectorOpen: false,
  camera: DEFAULT_CAMERA,
  cameraResetToken: 0,
  rendererStatus: 'ok',

  setTheme: (theme) => {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* storage unavailable (private mode) — theme still applies for this session */
    }
    applyThemeClass(theme);
    set({ theme });
  },
  toggleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
  setMaterialMode: (materialMode) => set({ materialMode }),
  toggleSkeleton: () => set((s) => ({ showSkeleton: !s.showSkeleton })),
  toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
  setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
  setCamera: (camera) => set({ camera }),
  requestCameraReset: () => set((s) => ({ cameraResetToken: s.cameraResetToken + 1 })),
  setRendererStatus: (rendererStatus) => set({ rendererStatus }),
}));
