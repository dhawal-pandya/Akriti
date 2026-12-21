import { HANDS_STORE, openDatabase, requestToPromise, transactionDone } from '../database';
import { savedHandSchema, type SavedHand } from '../handSchemas';

/** The user's saved hand configurations in IndexedDB. Unreadable records are skipped, never deleted. */
export const handRepository = {
  async list(): Promise<SavedHand[]> {
    const db = await openDatabase();
    const tx = db.transaction(HANDS_STORE, 'readonly');
    const records = await requestToPromise(tx.objectStore(HANDS_STORE).getAll() as IDBRequest<unknown[]>);
    return records
      .flatMap((raw) => {
        const r = savedHandSchema.safeParse(raw);
        return r.success ? [r.data] : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  async put(hand: SavedHand): Promise<void> {
    const valid = savedHandSchema.parse(hand);
    const db = await openDatabase();
    const tx = db.transaction(HANDS_STORE, 'readwrite');
    tx.objectStore(HANDS_STORE).put(structuredClone(valid));
    await transactionDone(tx);
  },

  async delete(id: string): Promise<void> {
    const db = await openDatabase();
    const tx = db.transaction(HANDS_STORE, 'readwrite');
    tx.objectStore(HANDS_STORE).delete(id);
    await transactionDone(tx);
  },
};
