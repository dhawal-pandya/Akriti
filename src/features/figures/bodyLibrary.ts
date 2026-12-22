import { create } from 'zustand';
import { normaliseShape } from '../../data/bodies/shapeParams';
import { downloadJson } from '../../export/download';
import { BODY_FORMAT, BODY_VERSION, parseBodyLibrary, type BodyLibraryDocument, type SavedBody } from '../../persistence/bodySchemas';
import { bodyRepository } from '../../persistence/repositories/bodyRepository';
import { useFigureStore } from '../../store/figureStore';
import { createId, nowIso } from '../projects/projectDocument';

/**
 * "My bodies" (Phase 5.5): body shapes the user saved, kept in IndexedDB and
 * portable as an `akriti.bodies` JSON file. A saved body is slider values
 * only, so it applies to either base body.
 */

interface BodyLibraryState {
  bodies: SavedBody[];
  loaded: boolean;
  error: string | null;
}

export const useBodyLibrary = create<BodyLibraryState>()(() => ({ bodies: [], loaded: false, error: null }));

const message = (e: unknown) => (e instanceof Error ? e.message : 'Unknown error');

export async function refreshBodies(): Promise<void> {
  try {
    useBodyLibrary.setState({ bodies: await bodyRepository.list(), loaded: true, error: null });
  } catch (e) {
    useBodyLibrary.setState({ loaded: true, error: message(e) });
  }
}

/** Saves the figure's current shape under `name`. */
export async function saveBody(name: string): Promise<SavedBody> {
  const shape = normaliseShape(useFigureStore.getState().shape) ?? { type: null, values: {} };
  const saved: SavedBody = { id: createId(), name: name.trim().slice(0, 80) || 'My body', shape: structuredClone(shape), createdAt: nowIso() };
  await bodyRepository.put(saved);
  await refreshBodies();
  return saved;
}

export async function deleteBody(id: string): Promise<void> {
  await bodyRepository.delete(id);
  await refreshBodies();
}

export function bodyLibraryDocument(bodies: SavedBody[]): BodyLibraryDocument {
  return { format: BODY_FORMAT, version: BODY_VERSION, bodies: structuredClone(bodies) };
}

export function exportBodies(): void {
  downloadJson('akriti-bodies.json', bodyLibraryDocument(useBodyLibrary.getState().bodies));
}

/** Adds the bodies of an `akriti.bodies` file; ones already present (same id) are skipped. Returns how many were added. */
export async function importBodies(text: string): Promise<number> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('The file is not valid JSON.');
  }
  const doc = parseBodyLibrary(raw);
  const existing = new Set((await bodyRepository.list()).map((b) => b.id));
  let added = 0;
  for (const b of doc.bodies) {
    if (existing.has(b.id)) continue;
    await bodyRepository.put(b);
    added++;
  }
  await refreshBodies();
  return added;
}
