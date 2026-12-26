import { create } from 'zustand';
import type { FloorStyle, InteractionMode, LightingPresetId } from './workspaceStore';

/**
 * Defaults for new projects and for starting the app (Settings → Defaults).
 * A device preference in LocalStorage (`akriti.defaults`), never part of a
 * project: a project always carries its own lighting and floor. (The body is
 * chosen in Body → Type, on the figure itself.)
 */
export interface Defaults {
  lighting: LightingPresetId;
  floor: FloorStyle;
  /** The mode the app opens in. */
  startMode: InteractionMode;
}

export const FACTORY_DEFAULTS: Defaults = { lighting: 'studio', floor: 'shadow', startMode: 'camera' };

const KEY = 'akriti.defaults';
const LIGHTS: readonly LightingPresetId[] = ['studio', 'soft', 'dramatic', 'rim', 'warm', 'pandal', 'sun', 'top', 'flat'];

function read(): Defaults {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Defaults>;
    return {
      lighting: raw.lighting && LIGHTS.includes(raw.lighting) ? raw.lighting : 'studio',
      floor: raw.floor === 'solid' || raw.floor === 'none' ? raw.floor : 'shadow',
      startMode: raw.startMode === 'edit' ? 'edit' : 'camera',
    };
  } catch {
    return { ...FACTORY_DEFAULTS };
  }
}

interface PreferencesState {
  defaults: Defaults;
  setDefault: <K extends keyof Defaults>(key: K, value: Defaults[K]) => void;
  resetDefaults: () => void;
}

function write(d: Defaults) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* storage unavailable: applies for this session */
  }
}

export const usePreferences = create<PreferencesState>()((set, get) => ({
  defaults: read(),
  setDefault: (key, value) => {
    const defaults = { ...get().defaults, [key]: value };
    write(defaults);
    set({ defaults });
  },
  resetDefaults: () => {
    write(FACTORY_DEFAULTS);
    set({ defaults: { ...FACTORY_DEFAULTS } });
  },
}));

export const currentDefaults = (): Defaults => usePreferences.getState().defaults;
