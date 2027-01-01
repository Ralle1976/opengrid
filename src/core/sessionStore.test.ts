import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createLocalSessionStore, type WorkbookSnapshot } from './sessionStore';
import {
  OPENGRID_SESSION_KEY,
  discardStoredWorkbookCopy,
  wipeAllSuiteLocalState,
} from './localState';
import { KEEP_SETTING_KEY, setKeepEnabled } from './keepSetting';

describe('createLocalSessionStore', () => {
  const storageKey = 'opengrid:test:session';

  beforeEach(() => {
    window.localStorage.clear();
    // The privacy gates have their own block below; the tests here exercise the mechanics.
    setKeepEnabled(true);
    vi.restoreAllMocks();
  });

  it('saves, loads, and clears a SuiteSidecar envelope via localStorage fallback', async () => {
    const store = createLocalSessionStore<WorkbookSnapshot>({
      app: 'opengrid',
      schemaVersion: 1,
      storageKey,
    });

    const snapshot: WorkbookSnapshot = {
      sheets: [
        {
          name: 'Budget',
          data: [['Item', 100], ['Total', '=B1']],
          colWidths: { 0: 180 },
          styles: { '0:0': { bold: true } },
        },
      ],
      activeSheetIndex: 0,
      activeCell: { row: 1, col: 1 },
      selection: { start: { row: 1, col: 1 }, end: { row: 1, col: 1 } },
    };

    await store.save('My Budget', snapshot);

    const syncLoaded = store.loadSync();
    expect(syncLoaded).not.toBeNull();
    expect(syncLoaded?.app).toBe('opengrid');
    expect(syncLoaded?.schemaVersion).toBe(1);
    expect(syncLoaded?.title).toBe('My Budget');
    expect(syncLoaded?.payload.sheets[0].data[1][1]).toBe('=B1');

    const asyncLoaded = await store.load();
    expect(asyncLoaded?.title).toBe('My Budget');
    expect(asyncLoaded?.payload.activeCell).toEqual({ row: 1, col: 1 });

    await store.clear();
    expect(store.loadSync()).toBeNull();
    expect(await store.load()).toBeNull();
  });

  it('rejects corrupted JSON or mismatched app/schemaVersion', async () => {
    const store = createLocalSessionStore<WorkbookSnapshot>({
      app: 'opengrid',
      schemaVersion: 1,
      storageKey,
    });

    window.localStorage.setItem(storageKey, '{not-valid-json');
    expect(store.loadSync()).toBeNull();

    window.localStorage.setItem(
      storageKey,
      JSON.stringify({ app: 'other-app', schemaVersion: 1, title: 'X', updatedAt: 'now', payload: {} })
    );
    expect(store.loadSync()).toBeNull();

    window.localStorage.setItem(
      storageKey,
      JSON.stringify({ app: 'opengrid', schemaVersion: 99, title: 'X', updatedAt: 'now', payload: {} })
    );
    expect(await store.load()).toBeNull();
  });

  it('does not throw when localStorage.setItem throws QuotaExceededError', async () => {
    const store = createLocalSessionStore<{ count: number }>({
      app: 'opengrid',
      schemaVersion: 1,
      storageKey,
    });

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError', 'QuotaExceededError');
    });

    await expect(store.save('Large Sheet', { count: 42 })).resolves.toBeUndefined();
  });
});


describe('strict opt-in privacy gates', () => {
  const storageKey = 'opengrid:test:session';

  beforeEach(() => {
    // The quota mock of the block above must not reach into these gates.
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('writes nothing while keeping a local copy is off', async () => {
    expect(window.localStorage.getItem(KEEP_SETTING_KEY)).toBeNull();

    const store = createLocalSessionStore<WorkbookSnapshot>({
      app: 'opengrid',
      schemaVersion: 1,
      storageKey,
    });

    await store.save('Confidential Ledger', {
      sheets: [
        { name: 'Secrets', data: [['salary', '42,000']], colWidths: {}, styles: {} },
      ],
      activeSheetIndex: 0,
      activeCell: { row: 0, col: 0 },
      selection: { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
    });

    expect(window.localStorage.getItem(storageKey)).toBeNull();
    expect(store.loadSync()).toBeNull();
    expect(await store.load()).toBeNull();
  });

  it('discards what a previous version left behind once the start finds no go-ahead', async () => {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        app: 'opengrid',
        schemaVersion: 1,
        title: 'Left from an earlier version',
        updatedAt: '2026-12-01T10:00:00.000Z',
        payload: {
          sheets: [
            { name: 'Old', data: [['payroll', 12345]], colWidths: {}, styles: {} },
          ],
          activeSheetIndex: 0,
          activeCell: { row: 0, col: 0 },
          selection: { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
        },
      })
    );
    setKeepEnabled(false);

    const store = createLocalSessionStore<WorkbookSnapshot>({
      app: 'opengrid',
      schemaVersion: 1,
      storageKey,
    });

    expect(store.loadSync()).toBeNull();
    await store.discardStoredIfNotKept();
    expect(window.localStorage.getItem(storageKey)).toBeNull();
  });

  it('wipes every key of the workbench and the session database', async () => {
    window.localStorage.setItem(KEEP_SETTING_KEY, '1');
    window.localStorage.setItem(OPENGRID_SESSION_KEY, '{"left":"over"}');
    window.localStorage.setItem('opengrid:locale', 'de');

    await wipeAllSuiteLocalState();

    expect(window.localStorage.getItem(OPENGRID_SESSION_KEY)).toBeNull();
    expect(window.localStorage.getItem(KEEP_SETTING_KEY)).toBeNull();
    expect(window.localStorage.getItem('opengrid:locale')).toBeNull();
  });

  it('throws the copy of the workbook away, and the lists of the user with it; the language stays', async () => {
    window.localStorage.setItem(OPENGRID_SESSION_KEY, '{"left":"over"}');
    window.localStorage.setItem('opengrid:locale', 'de');
    // A list can be taken from the cells of a sheet, so it is content and not a setting.
    window.localStorage.setItem('opengrid:sortLists', '[["Payroll Alpha","Payroll Beta"]]');

    await discardStoredWorkbookCopy();

    // The copy of the workbook is gone, and so are the lists that may hold its cell values.
    expect(window.localStorage.getItem(OPENGRID_SESSION_KEY)).toBeNull();
    expect(window.localStorage.getItem('opengrid:sortLists')).toBeNull();
    // The language is not the workbook: it stays.
    expect(window.localStorage.getItem('opengrid:locale')).toBe('de');
  });

  it('saves and loads again once the user turned the keep on', async () => {
    setKeepEnabled(true);

    const store = createLocalSessionStore<WorkbookSnapshot>({
      app: 'opengrid',
      schemaVersion: 1,
      storageKey,
    });

    await store.save('Kept Workbook', {
      sheets: [
        { name: 'Ledger', data: [['total', '=A1']], colWidths: {}, styles: {} },
      ],
      activeSheetIndex: 0,
      activeCell: { row: 0, col: 0 },
      selection: { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
    });

    expect(store.loadSync()?.title).toBe('Kept Workbook');
    expect((await store.load())?.title).toBe('Kept Workbook');
  });

  it('still deletes an existing IndexedDB workbook entry when indexedDB.databases() is missing or rejects (#86)', async () => {
    const makeMockIdb = (mode: 'missing' | 'rejects', existing: boolean) => {
      const storeMap = new Map<string, unknown>(existing ? [[storageKey, { saved: true }]] : []);
      let dbCreated = false;
      const factory = {
        ...(mode === 'rejects' ? { databases: () => Promise.reject(new Error('SecurityError')) } : {}),
        open: () => {
          const req: Record<string, unknown> = {};
          const db = {
            objectStoreNames: { contains: (name: string) => existing && name === 'sessions' },
            close: () => undefined,
            transaction: () => ({
              objectStore: () => ({
                delete: (k: string) => {
                  const delReq: Record<string, unknown> = {};
                  storeMap.delete(k);
                  queueMicrotask(() => (delReq.onsuccess as (() => void) | undefined)?.());
                  return delReq;
                },
              }),
            }),
          };
          req.result = db;
          queueMicrotask(() => {
            if (!existing) {
              let aborted = false;
              req.transaction = { abort: () => { aborted = true; } };
              (req.onupgradeneeded as (() => void) | undefined)?.();
              if (aborted) {
                (req.onerror as (() => void) | undefined)?.();
                return;
              }
              dbCreated = true;
            }
            (req.onsuccess as (() => void) | undefined)?.();
          });
          return req;
        },
        deleteDatabase: () => {
          const req: Record<string, unknown> = {};
          queueMicrotask(() => (req.onsuccess as (() => void) | undefined)?.());
          return req;
        },
      } as unknown as IDBFactory;
      return { factory, storeMap, wasCreated: () => dbCreated };
    };

    const originalIdb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
    try {
      for (const mode of ['missing', 'rejects'] as const) {
        const present = makeMockIdb(mode, true);
        Object.defineProperty(globalThis, 'indexedDB', { value: present.factory, configurable: true });
        const store = createLocalSessionStore<WorkbookSnapshot>({
          app: 'opengrid',
          schemaVersion: 1,
          storageKey,
        });
        setKeepEnabled(false);
        await store.discardStoredIfNotKept();
        expect(present.storeMap.has(storageKey)).toBe(false);

        present.storeMap.set(storageKey, { saved: true });
        await store.clear();
        expect(present.storeMap.has(storageKey)).toBe(false);

        // When the DB does not exist yet, aborting onupgradeneeded avoids creating an empty DB.
        const absent = makeMockIdb(mode, false);
        Object.defineProperty(globalThis, 'indexedDB', { value: absent.factory, configurable: true });
        await store.clear();
        expect(absent.wasCreated()).toBe(false);
      }
    } finally {
      if (originalIdb) Object.defineProperty(globalThis, 'indexedDB', originalIdb);
      else Reflect.deleteProperty(globalThis, 'indexedDB');
    }
  });
});
