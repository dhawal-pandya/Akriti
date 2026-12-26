import type { Vec3 } from '../../types/pose';
import type { SkullFit } from './skullFits';
import type { EarFit, RingFit, RingStation } from './ringFits';
import type { FaceFit } from './faceFits';
import type { TorsoFit } from './torsoFits';

/**
 * Fits measured in the browser (Phase 5.3) for bodies without stored fits,
 * such as a sculpted body (Phase 5.5). Keyed by body key: a stock body's id,
 * or `<bodyModelId>~<shape>` for a reshaped one. The lookups (`skullFit`,
 * `garlandPath`, `hairFall`, hand points) use these first, then the stored
 * fits for the key, then those of its base body. Runtime only: projects store
 * the shape, never the fits, which are measured again when it loads.
 */
export interface MeasuredFits {
  skull: SkullFit;
  garlands: Record<string, number[]>;
  hairFall: number[][];
  hand: { grip: Vec3; palm: Vec3; tip: Vec3 };
  rings?: Record<RingStation, RingFit>;
  ears?: EarFit;
  face?: FaceFit;
  torso?: TorsoFit;
}

const measured = new Map<string, MeasuredFits>();
const listeners = new Set<(bodyKey: string) => void>();

export function setMeasuredFits(bodyKey: string, fits: MeasuredFits | null): void {
  if (fits) measured.set(bodyKey, fits);
  else measured.delete(bodyKey);
  for (const l of listeners) l(bodyKey);
}

export function measuredFits(bodyKey: string | undefined): MeasuredFits | undefined {
  return bodyKey ? measured.get(bodyKey) : undefined;
}

/** Called when fits for a body arrive (items on that body rebuild). */
export function onMeasuredFits(listener: (bodyKey: string) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The stock body a body key is built on (`ubc-male~…` → `ubc-male`). */
export function baseBodyId(bodyKey: string | undefined): string {
  return (bodyKey ?? '').split('~')[0]!;
}
