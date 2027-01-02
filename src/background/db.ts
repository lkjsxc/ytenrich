// IndexedDB owned by the background. All row upgrades run inside the schema transaction.
import { BASES, storeOf } from './origin.ts';
import { upgradeOrigins } from './origin-upgrade.ts';

const DB_NAME = 'ytenrich';
const DB_VERSION = 5;
export const VIDEOS = 'videos';
export const OPENS = 'opens';
export const DAYS = 'days';
export const CHANNELS = 'channels';

const SCHEMA: Record<string, { keyPath: string; indexes: readonly string[] }> = {
  [VIDEOS]: { keyPath: 'id', indexes: ['seen', 'opened', 'lastSeen', 'openedAt', 'channel'] },
  [DAYS]: { keyPath: 'day', indexes: [] },
  [CHANNELS]: { keyPath: 'name', indexes: ['seen', 'opened', 'lastSeen'] },
};

let dbPromise: Promise<IDBDatabase> | undefined;

export function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      const tx = req.transaction as IDBTransaction;
      for (const [name, def] of Object.entries(SCHEMA)) {
        const store = db.objectStoreNames.contains(name)
          ? tx.objectStore(name)
          : db.createObjectStore(name, { keyPath: def.keyPath });
        for (const i of def.indexes) if (!store.indexNames.contains(i)) store.createIndex(i, i);
      }
      if (!db.objectStoreNames.contains(OPENS)) {
        const opens = db.createObjectStore(OPENS, { keyPath: 'id' });
        opens.createIndex('time', ['time', 'id']);
        opens.createIndex('video', ['video', 'time', 'id']);
      }
      for (const name of BASES) {
        const store = db.createObjectStore(storeOf(name, 'music'), {
          keyPath: name === 'days' ? 'day' : name === 'channels' ? 'name' : 'id',
        });
        if (name === 'opens') {
          store.createIndex('time', ['time', 'id']);
          store.createIndex('video', ['video', 'time', 'id']);
        } else for (const index of SCHEMA[name]?.indexes ?? []) store.createIndex(index, index);
      }
      if (e.oldVersion > 0) upgradeOrigins(tx, e.oldVersion);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).catch((error) => {
    dbPromise = undefined;
    throw error;
  });
  return dbPromise;
}

export function done<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function complete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

/** Iterate a cursor; `visit` returns false to stop. */
export function walk(
  source: IDBObjectStore | IDBIndex,
  range: IDBKeyRange | null,
  dir: IDBCursorDirection,
  visit: (cursor: IDBCursorWithValue) => boolean,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = source.openCursor(range, dir);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor || !visit(cursor)) return resolve();
      cursor.continue();
    };
  });
}
