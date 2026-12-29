import { describe, expect, it, vi } from 'vitest';
import { deleteSessionDb } from './idbStorage';

/** A database another tab holds open: every request answers, but a deletion never comes through. */
function heldDatabase() {
  const clear = vi.fn();
  const request = () => {
    const req: Record<string, unknown> = {};
    return req as { onsuccess?: () => void; onerror?: () => void; onblocked?: () => void };
  };
  const db = {
    close: vi.fn(),
    objectStoreNames: { contains: () => true },
    transaction: () => {
      const tx: Record<string, unknown> = { objectStore: () => ({ clear }) };
      setTimeout(() => (tx.oncomplete as (() => void) | undefined)?.(), 0);
      return tx as { objectStore: (name: string) => { clear: () => void }; oncomplete?: () => void; onerror?: () => void; onabort?: () => void };
    },
  };
  const idb = {
    open: () => {
      const req = request();
      Object.assign(req, { result: db });
      setTimeout(() => req.onsuccess?.(), 0);
      return req;
    },
    deleteDatabase: () => {
      const req = request();
      setTimeout(() => req.onblocked?.(), 0);
      return req;
    },
  } as unknown as IDBFactory;
  return { idb, clear };
}

describe('deleting the session database', () => {
  it('goes through at once when nothing holds the database', async () => {
    const req: { onsuccess?: () => void; onerror?: () => void; onblocked?: () => void } = {};
    const idb = {
      deleteDatabase: () => {
        setTimeout(() => req.onsuccess?.(), 0);
        return req;
      },
    } as unknown as IDBFactory;
    await expect(deleteSessionDb(idb, 'open-suite-session', 'sessions')).resolves.toBeUndefined();
  });

  it('empties the store under the tab that holds it instead of waiting for it', async () => {
    const { idb, clear } = heldDatabase();
    await expect(deleteSessionDb(idb, 'open-suite-session', 'sessions')).resolves.toBeUndefined();
    expect(clear).toHaveBeenCalledWith();
  });
});
