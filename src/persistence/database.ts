/**
 * Minimal promise wrapper over IndexedDB (no dependency). One database,
 * versioned schema upgrades in `upgrade()`. Records are plain JSON-compatible
 * objects:
 *  - v1 `projects`: project documents keyed by project id;
 *  - v2 `hands`: the user's saved hand configurations keyed by id;
 *  - v3 `bodies`: the user's saved body shapes ("My bodies") keyed by id.
 */

export const DB_NAME = 'akriti';
export const DB_VERSION = 3;
export const PROJECTS_STORE = 'projects';
export const HANDS_STORE = 'hands';
export const BODIES_STORE = 'bodies';

let dbPromise: Promise<IDBDatabase> | null = null;

function upgrade(db: IDBDatabase, oldVersion: number) {
  if (oldVersion < 1) {
    const store = db.createObjectStore(PROJECTS_STORE, { keyPath: 'id' });
    store.createIndex('updatedAt', 'updatedAt');
  }
  if (oldVersion < 2) {
    db.createObjectStore(HANDS_STORE, { keyPath: 'id' });
  }
  if (oldVersion < 3) {
    db.createObjectStore(BODIES_STORE, { keyPath: 'id' });
  }
}

export class StorageUnavailableError extends Error {
  constructor(cause?: unknown) {
    super('Saving is not available in this browser session (storage is blocked or full). Export your project to keep it.');
    this.name = 'StorageUnavailableError';
    this.cause = cause;
  }
}

export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new StorageUnavailableError());
      return;
    }
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (e) {
      reject(new StorageUnavailableError(e));
      return;
    }
    request.onupgradeneeded = (e) => upgrade(request.result, e.oldVersion);
    request.onsuccess = () => {
      const db = request.result;
      // Another tab upgrading the schema: step aside rather than block it.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(new StorageUnavailableError(request.error));
    request.onblocked = () => reject(new StorageUnavailableError(new Error('Database upgrade blocked by another tab')));
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

/** For tests: forget the cached connection (and close it). */
export async function closeDatabase(): Promise<void> {
  const p = dbPromise;
  dbPromise = null;
  if (p) (await p.catch(() => null))?.close();
}

export function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
  });
}
