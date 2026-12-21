import { openDatabase, PROJECTS_STORE, requestToPromise, transactionDone } from '../database';
import { DocumentError, parseProjectDocument } from '../migrations';
import type { ProjectDocument } from '../schemas';

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  /** The stored record could not be read; it is kept (never silently deleted). */
  damaged?: string;
}

/** Saved projects in IndexedDB, one record per project document. */
export const projectRepository = {
  async list(): Promise<ProjectSummary[]> {
    const db = await openDatabase();
    const tx = db.transaction(PROJECTS_STORE, 'readonly');
    const records = await requestToPromise(tx.objectStore(PROJECTS_STORE).getAll() as IDBRequest<unknown[]>);
    const out: ProjectSummary[] = records.map((raw) => {
      const r = (raw ?? {}) as Record<string, unknown>;
      const id = typeof r.id === 'string' ? r.id : '?';
      try {
        const doc = parseProjectDocument(raw);
        return { id: doc.id, name: doc.name, updatedAt: doc.updatedAt };
      } catch (e) {
        return {
          id,
          name: typeof r.name === 'string' ? r.name : 'Unreadable project',
          updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : '',
          damaged: e instanceof Error ? e.message : 'Unreadable',
        };
      }
    });
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  /** Returns null when absent; throws DocumentError when present but unreadable. */
  async get(id: string): Promise<ProjectDocument | null> {
    const db = await openDatabase();
    const tx = db.transaction(PROJECTS_STORE, 'readonly');
    const raw = await requestToPromise(tx.objectStore(PROJECTS_STORE).get(id) as IDBRequest<unknown>);
    if (raw === undefined) return null;
    return parseProjectDocument(raw);
  },

  async getRaw(id: string): Promise<unknown> {
    const db = await openDatabase();
    const tx = db.transaction(PROJECTS_STORE, 'readonly');
    return requestToPromise(tx.objectStore(PROJECTS_STORE).get(id) as IDBRequest<unknown>);
  },

  async exists(id: string): Promise<boolean> {
    const db = await openDatabase();
    const tx = db.transaction(PROJECTS_STORE, 'readonly');
    return (await requestToPromise(tx.objectStore(PROJECTS_STORE).count(id))) > 0;
  },

  async put(doc: ProjectDocument): Promise<void> {
    // Validate before writing: storage never holds a document we can't read back.
    parseProjectDocument(doc);
    const db = await openDatabase();
    const tx = db.transaction(PROJECTS_STORE, 'readwrite');
    tx.objectStore(PROJECTS_STORE).put(structuredClone(doc));
    await transactionDone(tx);
  },

  async delete(id: string): Promise<void> {
    const db = await openDatabase();
    const tx = db.transaction(PROJECTS_STORE, 'readwrite');
    tx.objectStore(PROJECTS_STORE).delete(id);
    await transactionDone(tx);
  },
};

export { DocumentError };
