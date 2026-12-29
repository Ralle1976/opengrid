// The small IndexedDB helpers the session store is built on: one database,
// one object store, one key. Every connection is closed as soon as it was used.

export function getIndexedDbFactory(): IDBFactory | null {
  try {
    if (typeof indexedDB !== 'undefined') return indexedDB;
  } catch {
    // IndexedDB access blocked
  }
  return null;
}

export function openSessionDb(
  idb: IDBFactory,
  dbName: string,
  storeName: string
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = idb.open(dbName, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(storeName)) {
        db.createObjectStore(storeName);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      // A deletion waits for every open connection to close. This one gives
      // up its handle at once, so a wipe is not held up by an idle connection.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

/** The names of the databases this origin holds, or `null` when enumeration is unavailable. */
export async function idbDatabaseNames(idb: IDBFactory): Promise<string[] | null> {
  if (typeof idb.databases !== 'function') return null;
  try {
    const names = await idb.databases();
    if (!Array.isArray(names)) return null;
    return names.map((entry) => entry.name ?? '');
  } catch {
    return null;
  }
}

/**
 * The whole database goes away, entries and all; a later save opens it again.
 *
 * A deletion that another connection holds up is not a deletion: the request
 * waits for that connection to close and then goes through. The promise ends
 * when the database is really gone, or - when another tab holds it open - when
 * its entries have gone out from under that tab; the empty database follows
 * once the last connection closes.
 */
export function deleteSessionDb(idb: IDBFactory, dbName: string, storeName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = idb.deleteDatabase(dbName);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to delete IndexedDB database'));
    req.onblocked = () => {
      void clearStore(idb, dbName, storeName).then(resolve, reject);
    };
  });
}

/** Empties the one store of the database while other connections still hold it open. */
async function clearStore(idb: IDBFactory, dbName: string, storeName: string): Promise<void> {
  const db = await openSessionDb(idb, dbName, storeName);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB clear failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB clear failed'));
    });
  } finally {
    db.close();
  }
}

export async function idbGet<T>(
  idb: IDBFactory,
  dbName: string,
  storeName: string,
  key: string
): Promise<T | null> {
  const db = await openSessionDb(idb, dbName, storeName);
  try {
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB get failed'));
    });
  } finally {
    db.close();
  }
}

export async function idbPut<T>(
  idb: IDBFactory,
  dbName: string,
  storeName: string,
  key: string,
  value: T
): Promise<void> {
  const db = await openSessionDb(idb, dbName, storeName);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('IndexedDB put failed'));
    });
  } finally {
    db.close();
  }
}

export async function idbDelete(
  idb: IDBFactory,
  dbName: string,
  storeName: string,
  key: string
): Promise<void> {
  const db = await openSessionDb(idb, dbName, storeName);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('IndexedDB delete failed'));
    });
  } finally {
    db.close();
  }
}

/**
 * Opens an existing database without creating an empty one if it does not exist yet.
 * Aborting the initial upgrade transaction prevents IndexedDB from persisting a brand-new DB.
 */
function openExistingSessionDb(idb: IDBFactory, dbName: string, storeName: string): Promise<IDBDatabase | null> {
  return new Promise((resolve, reject) => {
    let created = false;
    const req = idb.open(dbName);
    req.onupgradeneeded = () => {
      created = true;
      try {
        req.transaction?.abort();
      } catch {
        // Fallback if transaction abort is unavailable in a mocked environment.
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      if (created) {
        db.close();
        void deleteSessionDb(idb, dbName, storeName).catch(() => undefined);
        resolve(null);
        return;
      }
      resolve(db);
    };
    req.onerror = () => {
      if (created) {
        resolve(null);
        return;
      }
      reject(req.error ?? new Error('Failed to open IndexedDB'));
    };
  });
}

/**
 * Removes one entry of the database, and leaves the database as it is.
 *
 * When `indexedDB.databases()` is supported, a database confirmed absent is never opened.
 * When enumeration is unavailable or throws, the existing database is opened without
 * creating a new one so stale session data is still removed cleanly.
 */
export async function idbDeleteEntry(
  idb: IDBFactory,
  dbName: string,
  storeName: string,
  key: string
): Promise<void> {
  const names = await idbDatabaseNames(idb);
  if (names !== null) {
    if (!names.includes(dbName)) return;
    await idbDelete(idb, dbName, storeName, key);
    return;
  }
  const db = await openExistingSessionDb(idb, dbName, storeName);
  if (!db) return;
  try {
    if (!db.objectStoreNames.contains(storeName)) return;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('IndexedDB delete failed'));
    });
  } finally {
    db.close();
  }
}
