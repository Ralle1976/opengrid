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

/** The names of the databases this origin holds. */
export async function idbDatabaseNames(idb: IDBFactory): Promise<string[]> {
  try {
    const names = await idb.databases();
    return names.map((entry) => entry.name ?? '');
  } catch {
    return [];
  }
}

/**
 * The whole database goes away, entries and all; a later save opens it again.
 *
 * A deletion that another connection holds up is not a deletion: the request
 * waits for that connection to close and then goes through. The promise ends
 * when the database is really gone.
 */
export function deleteSessionDb(idb: IDBFactory, dbName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = idb.deleteDatabase(dbName);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to delete IndexedDB database'));
    // The request stays pending while a connection holds it up: it goes through
    // as soon as that connection closes.
    req.onblocked = () => undefined;
  });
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
 * Removes one entry of the database, and leaves the database as it is.
 *
 * The database is only opened when it is there: opening one that is not there
 * would create it, and a deletion would leave an empty database behind.
 */
export async function idbDeleteEntry(
  idb: IDBFactory,
  dbName: string,
  storeName: string,
  key: string
): Promise<void> {
  if (!(await idbDatabaseNames(idb)).includes(dbName)) return;
  await idbDelete(idb, dbName, storeName, key);
}
