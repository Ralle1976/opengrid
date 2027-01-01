// What OpenGrid keeps in this browser, and how it goes away again.
//
// The session store is the generic part of the suite; the names below are the
// OpenGrid ones. Three ways of throwing them away: the copy of the workbook
// alone, the workbook and its database, and everything the workbench left here.

import { deleteSessionDb, getIndexedDbFactory, idbDeleteEntry } from './idbStorage';
import { removeSuiteLocalKeys } from './keepSetting';
import { discardOwnLists } from './sortLists';

export const OPENGRID_SESSION_KEY = 'opengrid:workbook:v1';
export const OPENGRID_DB_NAME = 'open-suite-session';
export const OPENGRID_STORE_NAME = 'sessions';

/**
 * The stored copy of the workbook goes away: its entry in localStorage and its
 * entry in the session database, and the lists of the user with them - a list can
 * be taken from the cells of a sheet, so it is content and not a setting. The other
 * settings of the workbench stay as they are, and so does the rest of the database.
 */
export async function discardStoredWorkbookCopy(): Promise<void> {
  discardOwnLists();
  try {
    window.localStorage.removeItem(OPENGRID_SESSION_KEY);
  } catch {
    // Storage blocked; nothing of ours can be there to remove.
  }
  const idb = getIndexedDbFactory();
  if (!idb) return;
  try {
    await idbDeleteEntry(idb, OPENGRID_DB_NAME, OPENGRID_STORE_NAME, OPENGRID_SESSION_KEY);
  } catch {
    // The key is already gone; a blocked deletion leaves it behind for now.
  }
}

/**
 * Everything the workbench kept in this browser goes away: its localStorage keys
 * and the whole session database. Other origins' storage is not touched.
 */
export async function wipeAllSuiteLocalState(): Promise<void> {
  // A list made without a stored copy lives in the page alone; it is content, and goes with the rest.
  discardOwnLists();
  removeSuiteLocalKeys();
  const idb = getIndexedDbFactory();
  if (!idb) return;
  try {
    await deleteSessionDb(idb, OPENGRID_DB_NAME);
  } catch {
    // localStorage is already clean; a blocked deletion leaves an empty database behind.
  }
}
