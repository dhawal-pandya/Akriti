import { BODIES_STORE, openDatabase, requestToPromise, transactionDone } from '../database';
import { savedBodySchema, type SavedBody } from '../bodySchemas';

/** The user's saved body shapes in IndexedDB. Unreadable records are skipped, never deleted. */
export const bodyRepository = {
  async list(): Promise<SavedBody[]> {
    const db = await openDatabase();
    const tx = db.transaction(BODIES_STORE, 'readonly');
    const records = await requestToPromise(tx.objectStore(BODIES_STORE).getAll() as IDBRequest<unknown[]>);
    return records
      .flatMap((raw) => {
        const r = savedBodySchema.safeParse(raw);
        return r.success ? [r.data] : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  async put(body: SavedBody): Promise<void> {
    const valid = savedBodySchema.parse(body);
    const db = await openDatabase();
    const tx = db.transaction(BODIES_STORE, 'readwrite');
    tx.objectStore(BODIES_STORE).put(structuredClone(valid));
    await transactionDone(tx);
  },

  async delete(id: string): Promise<void> {
    const db = await openDatabase();
    const tx = db.transaction(BODIES_STORE, 'readwrite');
    tx.objectStore(BODIES_STORE).delete(id);
    await transactionDone(tx);
  },
};
