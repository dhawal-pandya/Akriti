import type { Finish } from '../engine/materials/finishes';
import { create } from 'zustand';
import type { CameraViewId } from '../engine/camera/views';
import type { CanonicalJointId } from '../engine/rigging/canonicalRig';

export type Theme = 'light' | 'dark';
export type MaterialMode = 'clay' | 'textured';
/** unsupported: no WebGL; lost: context lost at runtime; failed: renderer threw. */
export type RendererStatus = 'ok' | 'unsupported' | 'lost' | 'failed';
/**
 * camera: one-finger drag orbits; no gizmo.
 * edit: gizmo shown; one-finger drag only manipulates (touch); two fingers move the camera.
 */
export type InteractionMode = 'camera' | 'edit';
export type GizmoSpace = 'local' | 'world';
/** Where the joint rotation handle is drawn: in a corner panel (the body shows only a marker) or on the body. */
export type GizmoPlacement = 'corner' | 'body';
export type FigureGizmoMode = 'translate' | 'rotate';
/** Item gizmo: move, rotate or resize (uniform). */
export type ItemGizmoMode = 'translate' | 'rotate' | 'scale';
export type LibraryTab = 'body' | 'poses' | 'items' | 'scene';
/** Sub-sections of the Body tab. */
export type BodySection = 'type' | 'shape' | 'face' | 'hair' | 'arms' | 'heads' | 'hands' | 'skin';
/** Scene tab: the scene being built, or ready-made scenes to start from (6.5). */
export type SettingsTab = 'project' | 'export' | 'view' | 'defaults';
export type SceneSection = 'new' | 'presets' | 'set' | 'crowd';
export type Projection = 'perspective' | 'orthographic';
/** shadow: an invisible floor that catches shadows; solid: a visible floor; none: no floor. */
export type FloorStyle = 'shadow' | 'solid' | 'none';
export type LightingPresetId = 'studio' | 'soft' | 'dramatic' | 'rim' | 'warm' | 'pandal' | 'sun' | 'top' | 'flat';

/** Measurement and angle guides drawn over the scene (view aids, not part of the work). */
export interface Guides {
  /** Tap two points to measure the distance between them. */
  measure: boolean;
  /** The angle at the selected joint. */
  angles: boolean;
  /** Each figure's height beside it. */
  heights: boolean;
}

/** A joint of the base rig (no `limbId`) or of an additional arm; the whole figure; or an attached item. */
export type Selection =
  | { kind: 'joint'; jointId: CanonicalJointId; limbId?: string }
  | { kind: 'figure' }
  | { kind: 'attachment'; id: string }
  | null;

export interface CameraState {
  position: [number, number, number];
  target: [number, number, number];
  /** Orthographic view (Phase 6); absent = perspective. */
  projection?: 'orthographic';
  /** Orthographic zoom (pixels per metre); only with an orthographic projection. */
  zoom?: number;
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
const GIZMO_PLACEMENT_KEY = 'akriti.gizmoPlacement';
const HAIR_QUALITY_KEY = 'akriti.hairQuality';
const LIGHT_DRAWING_KEY = 'akriti.lightDrawing';

/** How hair and flowing items are drawn (Phase 5.8): strand counts, or solid shapes without drape. */
export type HairQualityPref = 'low' | 'medium' | 'high' | 'solid';

/** The mode the app opens in (Settings → Defaults). */
function startMode(): InteractionMode {
  try {
    return (JSON.parse(localStorage.getItem('akriti.defaults') ?? '{}') as { startMode?: string }).startMode === 'edit' ? 'edit' : 'camera';
  } catch {
    return 'camera';
  }
}

function readHairQuality(): HairQualityPref {
  try {
    const saved = localStorage.getItem(HAIR_QUALITY_KEY);
    if (saved === 'low' || saved === 'medium' || saved === 'high' || saved === 'solid') return saved;
    // Phones and touch tablets: fewer strands.
    return window.matchMedia?.('(pointer: coarse)').matches ? 'low' : 'medium';
  } catch {
    return 'medium';
  }
}

/** Light drawing (post-roadmap review #13): saved on the device, off unless chosen. */
function readLightDrawing(): boolean {
  try {
    return localStorage.getItem(LIGHT_DRAWING_KEY) === 'on';
  } catch {
    return false;
  }
}

function readGizmoPlacement(): GizmoPlacement {
  try {
    return localStorage.getItem(GIZMO_PLACEMENT_KEY) === 'body' ? 'body' : 'corner';
  } catch {
    return 'corner';
  }
}

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

const sameCamera = (a: CameraState, b: CameraState) =>
  a.position.every((v, i) => v === b.position[i]) && a.target.every((v, i) => v === b.target[i]) && a.projection === b.projection && a.zoom === b.zoom;

/** Phone-sized layout (matches Tailwind's `md` breakpoint). */
export function isNarrow(): boolean {
  try {
    return !window.matchMedia('(min-width: 768px)').matches;
  } catch {
    return false;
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
  /** An image or model is being exported: grid, guides, gizmos and selection marks are hidden. */
  capturing: boolean;
  inspectorOpen: boolean;
  mode: InteractionMode;
  selection: Selection;
  gizmoSpace: GizmoSpace;
  gizmoPlacement: GizmoPlacement;
  figureGizmoMode: FigureGizmoMode;
  itemGizmoMode: ItemGizmoMode;
  /** Anatomical joint limits on/off (off allows any rotation for artistic poses). */
  limitsEnabled: boolean;
  hairQuality: HairQualityPref;
  setHairQuality: (q: HairQualityPref) => void;
  /** For older phones: one pixel per screen pixel, no shadows or item reflections, the least hair. */
  lightDrawing: boolean;
  setLightDrawing: (on: boolean) => void;
  /** Last settled camera state (updated once camera motion stops). */
  camera: CameraState;
  /** Incremented to ask the viewport to frame the figure from the default angle. */
  cameraResetToken: number;
  /** A pending request to move the camera to a named view. */
  viewRequest: { view: CameraViewId; token: number } | null;
  /** A pending request to restore an exact camera state (opening a project). */
  cameraRequest: { state: CameraState; token: number } | null;
  /** Centre the orbit on a world point (a tapped body part), or on the whole figure (null), keeping the viewing distance. */
  focusRequest: { target: [number, number, number] | null; token: number } | null;
  /** Library panel — poses, arms, items (left sidebar on desktop, sheet on mobile). */
  libraryOpen: boolean;
  libraryTab: LibraryTab;
  rendererStatus: RendererStatus;
  /** Figures moved together with the active one (Phase 6 multi-figure selection). */
  figureGroup: string[];
  /** Scene look (saved with the project). */
  lighting: LightingPresetId;
  /** Light strength multiplier (0.4–1.6). */
  lightIntensity: number;
  /** Background colour; null = the theme's own. */
  background: string | null;
  floor: FloorStyle;
  /** The whole composition as it is, or as a bronze or stone murti (Phase 9). */
  finish: Finish;
  /** The projection asked for; the camera rig follows it. */
  projection: Projection;
  guides: Guides;
  /** Points placed with the measure tool (world, metres): at most two. */
  measurePoints: [number, number, number][];

  setFigureGroup: (ids: string[]) => void;
  setLighting: (id: LightingPresetId) => void;
  setLightIntensity: (k: number) => void;
  setBackground: (colour: string | null) => void;
  setFloor: (floor: FloorStyle) => void;
  setFinish: (finish: Finish) => void;
  setShowGrid: (on: boolean) => void;
  setCapturing: (on: boolean) => void;
  setProjection: (p: Projection) => void;
  setGuide: (key: keyof Guides, on: boolean) => void;
  addMeasurePoint: (p: [number, number, number]) => void;
  clearMeasure: () => void;

  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
  setMaterialMode: (m: MaterialMode) => void;
  toggleSkeleton: () => void;
  toggleGrid: () => void;
  setInspectorOpen: (open: boolean) => void;
  setMode: (m: InteractionMode) => void;
  toggleMode: () => void;
  /** Selects from a panel: switches to Edit mode and shows the inspector. */
  select: (s: Selection) => void;
  /** Selects from a tap in the viewport: in Camera mode it only marks the part (no inspector). */
  pick: (s: Selection) => void;
  bodySection: BodySection;
  setBodySection: (s: BodySection) => void;
  sceneSection: SceneSection;
  setSceneSection: (s: SceneSection) => void;
  /** Opens the library on Scene → Presets (from Settings → Project). */
  showScenePresets: () => void;
  settingsOpen: false | SettingsTab;
  openSettings: (tab?: SettingsTab) => void;
  closeSettings: () => void;
  setGizmoSpace: (s: GizmoSpace) => void;
  setGizmoPlacement: (p: GizmoPlacement) => void;
  setFigureGizmoMode: (m: FigureGizmoMode) => void;
  setItemGizmoMode: (m: ItemGizmoMode) => void;
  setLimitsEnabled: (on: boolean) => void;
  setCamera: (c: CameraState) => void;
  requestCameraReset: () => void;
  requestView: (view: CameraViewId) => void;
  requestFocus: (target: [number, number, number] | null) => void;
  requestCamera: (state: CameraState) => void;
  setLibraryOpen: (open: boolean) => void;
  setLibraryTab: (tab: LibraryTab) => void;
  setRendererStatus: (s: RendererStatus) => void;
}

export const useWorkspaceStore = create<WorkspaceState>()((set, get) => ({
  theme: readTheme(),
  materialMode: 'clay',
  showSkeleton: false,
  showGrid: true,
  capturing: false,
  inspectorOpen: startMode() === 'edit' && !isNarrow(),
  mode: startMode(),
  selection: null,
  gizmoSpace: 'local',
  gizmoPlacement: readGizmoPlacement(),
  figureGizmoMode: 'translate',
  itemGizmoMode: 'translate',
  limitsEnabled: true,
  hairQuality: readHairQuality(),
  lightDrawing: readLightDrawing(),
  camera: DEFAULT_CAMERA,
  cameraResetToken: 0,
  viewRequest: null,
  cameraRequest: null,
  focusRequest: null,
  libraryOpen: false,
  libraryTab: 'poses',
  bodySection: 'type',
  sceneSection: 'new',
  settingsOpen: false,
  rendererStatus: 'ok',
  figureGroup: [],
  lighting: 'studio',
  lightIntensity: 1,
  background: null,
  floor: 'shadow',
  finish: 'natural',
  projection: 'perspective',
  guides: { measure: false, angles: false, heights: false },
  measurePoints: [],

  setFigureGroup: (figureGroup) => set((s) => (s.figureGroup.length === 0 && figureGroup.length === 0 ? s : { figureGroup })),
  setLighting: (lighting) => set({ lighting }),
  setLightIntensity: (k) => set({ lightIntensity: Math.min(1.6, Math.max(0.4, Math.round(k * 100) / 100)) }),
  setBackground: (background) => set({ background: background && /^#[0-9a-f]{6}$/i.test(background) ? background.toLowerCase() : null }),
  setFloor: (floor) => set({ floor }),
  setFinish: (finish) => set({ finish }),
  setShowGrid: (showGrid) => set({ showGrid }),
  setCapturing: (capturing) => set({ capturing }),
  setProjection: (projection) => set({ projection }),
  setGuide: (key, on) => set((s) => ({ guides: { ...s.guides, [key]: on }, ...(key === 'measure' && !on ? { measurePoints: [] } : {}) })),
  addMeasurePoint: (p) => set((s) => ({ measurePoints: s.measurePoints.length >= 2 ? [p] : [...s.measurePoints, p] })),
  clearMeasure: () => set({ measurePoints: [] }),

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
  // On narrow screens only one sheet is shown at a time, so the viewport stays dominant.
  setInspectorOpen: (inspectorOpen) => set(inspectorOpen && isNarrow() ? { inspectorOpen, libraryOpen: false } : { inspectorOpen }),
  setLibraryOpen: (libraryOpen) => set(libraryOpen && isNarrow() ? { libraryOpen, inspectorOpen: false } : { libraryOpen }),
  setLibraryTab: (libraryTab) => set({ libraryTab }),
  // The inspector belongs to Edit mode: it opens with it and closes in Camera mode.
  setMode: (mode) => set(mode === 'edit' ? { mode, inspectorOpen: true, ...(isNarrow() ? { libraryOpen: false } : {}) } : { mode, inspectorOpen: false }),
  toggleMode: () => get().setMode(get().mode === 'edit' ? 'camera' : 'edit'),
  setBodySection: (bodySection) => set({ bodySection }),
  setSceneSection: (sceneSection) => set({ sceneSection }),
  showScenePresets: () =>
    set({ settingsOpen: false, libraryOpen: true, libraryTab: 'scene', sceneSection: 'presets', ...(isNarrow() ? { inspectorOpen: false } : {}) }),
  openSettings: (tab) => set((s) => ({ settingsOpen: tab ?? (s.settingsOpen || 'project') })),
  closeSettings: () => set({ settingsOpen: false }),
  // Selecting something opens the inspector so its controls are reachable.
  // Choosing something to edit opens Edit mode and its inspector. A selection other than
  // the whole figure ends a multi-figure selection.
  select: (selection) =>
    set((s) => ({
      ...(selection ? { selection, mode: 'edit' as const, inspectorOpen: true, ...(isNarrow() ? { libraryOpen: false } : {}) } : { selection }),
      ...(selection?.kind !== 'figure' && s.figureGroup.length ? { figureGroup: [] } : {}),
    })),
  pick: (selection) => {
    if (get().mode === 'edit') get().select(selection);
    else set((s) => ({ selection, ...(selection?.kind !== 'figure' && s.figureGroup.length ? { figureGroup: [] } : {}) }));
  },
  setGizmoSpace: (gizmoSpace) => set({ gizmoSpace }),
  setGizmoPlacement: (gizmoPlacement) => {
    try {
      localStorage.setItem(GIZMO_PLACEMENT_KEY, gizmoPlacement);
    } catch {
      /* storage unavailable — applies for this session */
    }
    set({ gizmoPlacement });
  },
  setFigureGizmoMode: (figureGizmoMode) => set({ figureGizmoMode }),
  setItemGizmoMode: (itemGizmoMode) => set({ itemGizmoMode }),
  setLimitsEnabled: (limitsEnabled) => set({ limitsEnabled }),
  setHairQuality: (hairQuality) => {
    try {
      localStorage.setItem(HAIR_QUALITY_KEY, hairQuality);
    } catch {
      /* storage unavailable — applies for this session */
    }
    set({ hairQuality });
  },
  setLightDrawing: (lightDrawing) => {
    try {
      localStorage.setItem(LIGHT_DRAWING_KEY, lightDrawing ? 'on' : 'off');
    } catch {
      /* storage unavailable — applies for this session */
    }
    set({ lightDrawing });
  },
  setCamera: (camera) =>
    set((s) => (sameCamera(s.camera, camera) ? s : { camera })),
  requestCameraReset: () => set((s) => ({ cameraResetToken: s.cameraResetToken + 1 })),
  requestView: (view) => set((s) => ({ viewRequest: { view, token: (s.viewRequest?.token ?? 0) + 1 } })),
  requestFocus: (target) => set((s) => ({ focusRequest: { target, token: (s.focusRequest?.token ?? 0) + 1 } })),
  requestCamera: (state) => set((s) => ({ camera: state, cameraRequest: { state, token: (s.cameraRequest?.token ?? 0) + 1 } })),
  setRendererStatus: (rendererStatus) => set({ rendererStatus }),
}));
