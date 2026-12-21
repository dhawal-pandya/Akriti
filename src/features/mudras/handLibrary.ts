import { create } from 'zustand';
import { downloadJson } from '../../export/download';
import { HAND_FORMAT, HAND_VERSION, parseHandLibrary, type HandLibraryDocument, type SavedHand } from '../../persistence/handSchemas';
import { handRepository } from '../../persistence/repositories/handRepository';
import { readHand, type HandRef } from '../posing/handActions';
import { createId, nowIso } from '../projects/projectDocument';

/**
 * "My hands": hand configurations the user saved, kept in IndexedDB and
 * portable as an `akriti.hands` JSON file. Saved hands are side-less, so any
 * of them applies to any hand.
 */

interface HandLibraryState {
  hands: SavedHand[];
  loaded: boolean;
  error: string | null;
}

export const useHandLibrary = create<HandLibraryState>()(() => ({ hands: [], loaded: false, error: null }));

const message = (e: unknown) => (e instanceof Error ? e.message : 'Unknown error');

export async function refreshHands(): Promise<void> {
  try {
    useHandLibrary.setState({ hands: await handRepository.list(), loaded: true, error: null });
  } catch (e) {
    useHandLibrary.setState({ loaded: true, error: message(e) });
  }
}

/** Saves the hand's current fingers and wrist under `name`. */
export async function saveHand(hand: HandRef, name: string): Promise<SavedHand> {
  const saved: SavedHand = { id: createId(), name: name.trim().slice(0, 80) || 'My hand', shape: readHand(hand), createdAt: nowIso() };
  await handRepository.put(saved);
  await refreshHands();
  return saved;
}

export async function deleteHand(id: string): Promise<void> {
  await handRepository.delete(id);
  await refreshHands();
}

export function handLibraryDocument(hands: SavedHand[]): HandLibraryDocument {
  return { format: HAND_FORMAT, version: HAND_VERSION, hands: structuredClone(hands) };
}

export function exportHands(): void {
  downloadJson('akriti-hands.json', handLibraryDocument(useHandLibrary.getState().hands));
}

/**
 * Adds the hands of an `akriti.hands` file to the library. Hands already
 * present (same id) are skipped, so importing twice duplicates nothing.
 * Returns how many were added.
 */
export async function importHands(text: string): Promise<number> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('The file is not valid JSON.');
  }
  const doc = parseHandLibrary(raw);
  const existing = new Set((await handRepository.list()).map((h) => h.id));
  let added = 0;
  for (const h of doc.hands) {
    if (existing.has(h.id)) continue;
    await handRepository.put(h);
    added++;
  }
  await refreshHands();
  return added;
}
