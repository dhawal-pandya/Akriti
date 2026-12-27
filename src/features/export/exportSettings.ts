import { create } from 'zustand';

/**
 * Image export settings (Settings → Export). A device preference in
 * LocalStorage (`akriti.export`), remembered between visits; never part of a
 * project.
 */
export type ImageSize = 'x1' | 'x2' | 'x4' | '1080' | '4k';
export type ImageShape = 'screen' | 'square' | 'portrait' | 'landscape';
export type ImageBackground = 'scene' | 'transparent';
/** The 3D model: fixed shapes as posed, or the figures with their skeletons (post-roadmap review #14). */
export type ModelKind = 'posed' | 'rigged';

export interface ExportSettings {
  size: ImageSize;
  shape: ImageShape;
  background: ImageBackground;
  /** With a transparent background: keep the figures' shadows on the floor. */
  shadows: boolean;
  model: ModelKind;
}

export const DEFAULT_EXPORT: ExportSettings = { size: 'x2', shape: 'screen', background: 'scene', shadows: true, model: 'posed' };

export const IMAGE_SIZES: { id: ImageSize; label: string }[] = [
  { id: 'x1', label: 'Screen' },
  { id: 'x2', label: '×2' },
  { id: 'x4', label: '×4' },
  { id: '1080', label: 'HD' },
  { id: '4k', label: '4K' },
];

export const IMAGE_SHAPES: { id: ImageShape; label: string }[] = [
  { id: 'screen', label: 'As on screen' },
  { id: 'square', label: 'Square' },
  { id: 'portrait', label: 'Portrait' },
  { id: 'landscape', label: 'Landscape' },
];

/** Width ÷ height of each shape (portrait 4:5, landscape 16:9). */
const SHAPE_ASPECT: Record<Exclude<ImageShape, 'screen'>, number> = { square: 1, portrait: 4 / 5, landscape: 16 / 9 };

/** The longest edge of the fixed sizes, in pixels. */
const FIXED_LONG_EDGE: Partial<Record<ImageSize, number>> = { '1080': 1920, '4k': 3840 };
const SCREEN_MULTIPLE: Partial<Record<ImageSize, number>> = { x1: 1, x2: 2, x4: 4 };

/** Never more pixels than this (about 8K × 4K), whatever the GPU allows: memory on phones. */
export const MAX_PIXELS = 33_177_600;

export interface ImageDimensions {
  width: number;
  height: number;
  /** The size asked for did not fit the device and was made smaller. */
  reduced: boolean;
}

/**
 * The pixel size of an exported image: the shape gives the proportions, the
 * size the longest edge (a multiple of the viewport's size in drawing pixels,
 * as sharp as the screen shows it, or HD / 4K).
 * Kept within the GPU's largest texture and MAX_PIXELS.
 */
export function imageDimensions(settings: Pick<ExportSettings, 'size' | 'shape'>, screen: { width: number; height: number }, maxSide = 8192): ImageDimensions {
  const sw = Math.max(1, screen.width);
  const sh = Math.max(1, screen.height);
  const aspect = settings.shape === 'screen' ? sw / sh : SHAPE_ASPECT[settings.shape];
  const long = FIXED_LONG_EDGE[settings.size] ?? Math.max(sw, sh) * (SCREEN_MULTIPLE[settings.size] ?? 1);
  let width = aspect >= 1 ? long : long * aspect;
  let height = aspect >= 1 ? long / aspect : long;
  let reduced = false;
  const fit = Math.min(1, maxSide / Math.max(width, height), Math.sqrt(MAX_PIXELS / (width * height)));
  if (fit < 1) {
    width *= fit;
    height *= fit;
    reduced = true;
  }
  return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)), reduced };
}

const KEY = 'akriti.export';
const SIZES = IMAGE_SIZES.map((s) => s.id);
const SHAPES = IMAGE_SHAPES.map((s) => s.id);

function read(): ExportSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<ExportSettings>;
    return {
      size: raw.size && SIZES.includes(raw.size) ? raw.size : DEFAULT_EXPORT.size,
      shape: raw.shape && SHAPES.includes(raw.shape) ? raw.shape : DEFAULT_EXPORT.shape,
      background: raw.background === 'transparent' ? 'transparent' : 'scene',
      shadows: raw.shadows !== false,
      model: raw.model === 'rigged' ? 'rigged' : 'posed',
    };
  } catch {
    return { ...DEFAULT_EXPORT };
  }
}

interface ExportSettingsState {
  settings: ExportSettings;
  set: <K extends keyof ExportSettings>(key: K, value: ExportSettings[K]) => void;
}

export const useExportSettings = create<ExportSettingsState>()((set, get) => ({
  settings: read(),
  set: (key, value) => {
    const settings = { ...get().settings, [key]: value };
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      /* storage unavailable: applies for this session */
    }
    set({ settings });
  },
}));
