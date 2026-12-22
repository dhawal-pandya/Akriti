import type { BodyProbe } from '../rigging/bodyProbe';

/**
 * Probes of every figure on screen, by figure id (Phase 6.5): contacts
 * between figures measure one figure and solve another, which may not be the
 * one being edited. Read-only queries like `figureRuntime`: `withProbe` may
 * pose the skeleton freely and puts the stored pose back afterwards.
 */
export interface FigureProbeHandle {
  /** The body key the probe measures (body id, or `<id>~<shape>`). */
  bodyKey: string;
  withProbe<T>(fn: (probe: BodyProbe) => T): T;
}

const probes = new Map<string, FigureProbeHandle>();
const listeners = new Set<(figureId: string) => void>();

export function registerFigureProbe(figureId: string, handle: FigureProbeHandle): () => void {
  probes.set(figureId, handle);
  for (const l of [...listeners]) l(figureId);
  return () => {
    if (probes.get(figureId) === handle) probes.delete(figureId);
  };
}

export function getFigureProbe(figureId: string): FigureProbeHandle | null {
  return probes.get(figureId) ?? null;
}

/** Called whenever a figure's probe (re)appears, e.g. after its body loads. */
export function onFigureProbe(listener: (figureId: string) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
