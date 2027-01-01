import { create } from 'zustand';
import type { FigureData, FigureEntry } from '../types/figure';
import type { FigureLink } from '../types/link';
import type { CrowdGroup } from '../types/crowd';

/**
 * The figures of a composition (Phase 6, ADR 0014). One figure is active: its
 * data lives in the figure store, where every editor, pose action and the undo
 * history already work. The other figures are parked here as plain records and
 * swap in when selected. Rendering reads both, so every figure is always shown.
 */
interface CompositionState {
  /** All figures in display order (the active one included). */
  figures: FigureEntry[];
  activeId: string;
  /** Data of every figure except the active one. */
  parked: Record<string, FigureData>;
  /** Contacts between figures (Phase 6.5): only between figures listed here. */
  links: FigureLink[];
  /** Crowds of light copies of these figures (Phase 15.9). */
  crowd: CrowdGroup[];
}

const initialId = 'figure-1';

export const useCompositionStore = create<CompositionState>()(() => ({
  figures: [{ id: initialId, name: 'Figure 1' }],
  activeId: initialId,
  parked: {},
  links: [],
  crowd: [],
}));

/** True while the active figure is being swapped (no change to the work: autosave ignores it). */
export const figureSwap = { active: false };

/** The editable figure fields of the figure store (plain data). */
export function pickFigureData(s: FigureData): FigureData {
  return {
    bodyModelId: s.bodyModelId,
    pose: s.pose,
    hips: s.hips,
    transform: s.transform,
    limbs: s.limbs,
    attachments: s.attachments,
    skin: s.skin,
    shape: s.shape,
    face: s.face,
    colours: s.colours,
    garments: s.garments,
  };
}

/**
 * Practical limits: five figures added by hand on a laptop or desktop (post-roadmap review #16,
 * 28 Dec 2026; three from 2026-12-22), one on a phone.
 */
export const MAX_FIGURES = 5;
export const MAX_FIGURES_PHONE = 1;

/** A phone: touch first and a small screen (tablets count as large screens). */
export function isPhone(): boolean {
  try {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    return coarse && Math.min(window.screen.width, window.screen.height) < 600;
  } catch {
    return false;
  }
}

/** How many figures this device may create (projects with more are kept whole). */
export function figureLimit(): number {
  return isPhone() ? MAX_FIGURES_PHONE : MAX_FIGURES;
}

/**
 * How many figures a preset scene this device lists may have (user decision
 * 2026-12-27): as many as the scene needs on a laptop or desktop; a phone
 * still lists only one-figure scenes.
 */
export function presetLimit(): number {
  return isPhone() ? MAX_FIGURES_PHONE : Infinity;
}
