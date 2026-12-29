import type {
  AutoFilter,
  CellAddress,
  CellComment,
  CellHyperlink,
  CellRange,
  CellStyle,
  ConditionalFormatRule,
  MergeRect,
  PageSetup,
  ParsedDefinedName,
  RawCellValue,
  SheetProtection,
  ValidationRule,
} from '../types/grid';
import type { SheetChart } from '../types/chart';
import type { PivotDefinition } from '../types/pivot';
import { currentWipeGeneration, isKeepEnabled } from './keepSetting';
import {
  getIndexedDbFactory,
  idbDeleteEntry,
  idbGet,
  idbPut,
} from './idbStorage';

export interface SuiteSidecar<TPayload> {
  app: string;
  schemaVersion: number;
  title: string;
  updatedAt: string;
  payload: TPayload;
}

export interface SheetSnapshot {
  name: string;
  data: RawCellValue[][];
  colWidths: Record<number, number>;
  /** The heights the user gave rows by hand; absent in snapshots written before rows could be sized. */
  rowHeights?: Record<number, number>;
  styles: Record<string, CellStyle>;
  frozenRows?: number;
  frozenCols?: number;
  /** The merged blocks; absent in snapshots written before merging existed. */
  merges?: MergeRect[];
  /** The auto-filter; absent in snapshots written before filtering existed. */
  filter?: AutoFilter;
  /** The rows hidden by hand; absent in snapshots written before manual hiding existed. */
  hiddenRows?: number[];
  /** The columns hidden by hand; absent in snapshots written before manual hiding existed. */
  hiddenCols?: number[];
  /** The conditional formatting rules; absent in snapshots written before they existed. */
  conditionalFormats?: ConditionalFormatRule[];
  /** The charts; absent in snapshots written before they existed. */
  charts?: SheetChart[];
  /** How the sheet goes onto the paper; absent in snapshots written before the page setup existed. */
  pageSetup?: PageSetup;
  /** The definition of the pivot that writes into the sheet; absent where the sheet is no target of one. */
  pivot?: PivotDefinition;
  /** The rules that hold a value given to a cell; absent in snapshots written before they existed. */
  validations?: ValidationRule[];
  /** The notes and the links of the cells, keyed "row:col"; absent where no cell carries one. */
  comments?: Record<string, CellComment>;
  hyperlinks?: Record<string, CellHyperlink>;
  /** The lock of the sheet; absent where the sheet is open. */
  protection?: SheetProtection;
  /** Sheet visibility; absent means visible. */
  hidden?: 'hidden' | 'veryHidden';
  /** Cell keys ("row:col") stored as explicit text literals (leading apostrophe in the engine). */
  textCells?: string[];
}

export interface WorkbookSnapshot {
  sheets: SheetSnapshot[];
  /** The defined names; absent in snapshots written before names existed. */
  definedNames?: ParsedDefinedName[];
  activeSheetIndex: number;
  activeCell: CellAddress;
  selection: CellRange;
}

export interface LocalSessionStoreOptions {
  app: string;
  schemaVersion: number;
  storageKey: string;
  dbName?: string;
  storeName?: string;
}

export interface LocalSessionStore<TPayload> {
  save: (title: string, payload: TPayload) => Promise<void>;
  load: () => Promise<SuiteSidecar<TPayload> | null>;
  loadSync: () => SuiteSidecar<TPayload> | null;
  clear: () => Promise<void>;
  /** The stored copy goes away unless the user asked for a local one. */
  discardStoredIfNotKept: () => Promise<void>;
}

function isValidSidecar<TPayload>(
  candidate: unknown,
  app: string,
  schemaVersion: number
): candidate is SuiteSidecar<TPayload> {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Record<string, unknown>;
  return (
    obj.app === app &&
    obj.schemaVersion === schemaVersion &&
    typeof obj.title === 'string' &&
    typeof obj.updatedAt === 'string' &&
    obj.payload !== undefined &&
    obj.payload !== null
  );
}

function getLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Storage access blocked
  }
  return null;
}

export function createLocalSessionStore<TPayload>(
  options: LocalSessionStoreOptions
): LocalSessionStore<TPayload> {
  const {
    app,
    schemaVersion,
    storageKey,
    dbName = 'open-suite-session',
    storeName = 'sessions',
  } = options;

  const loadSync = (): SuiteSidecar<TPayload> | null => {
    // Without the user's go-ahead a stored workbook is not even read, let alone shown.
    if (!isKeepEnabled()) return null;
    const ls = getLocalStorage();
    if (!ls) return null;
    try {
      const raw = ls.getItem(storageKey);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      return isValidSidecar<TPayload>(parsed, app, schemaVersion) ? parsed : null;
    } catch {
      return null;
    }
  };

  const save = async (title: string, payload: TPayload): Promise<void> => {
    // Nothing of the workbook reaches the browser's storage without the user's go-ahead.
    if (!isKeepEnabled()) return;
    const envelope: SuiteSidecar<TPayload> = {
      app,
      schemaVersion,
      title,
      updatedAt: new Date().toISOString(),
      payload,
    };

    const ls = getLocalStorage();
    if (ls) {
      try {
        ls.setItem(storageKey, JSON.stringify(envelope));
      } catch {
        // Ignore quota or storage errors; IndexedDB still handles large payloads
      }
    }

    const idb = getIndexedDbFactory();
    if (idb) {
      const generation = currentWipeGeneration();
      try {
        await idbPut(idb, dbName, storeName, storageKey, envelope);
        // The copy was thrown away in this tab or another while this write was on its way:
        // what it wrote goes again, so the wipe is not undone from behind.
        if (generation !== currentWipeGeneration() || !isKeepEnabled()) {
          await idbDeleteEntry(idb, dbName, storeName, storageKey);
        }
      } catch {
        // Fallback to localStorage already completed
      }
    }
  };

  const load = async (): Promise<SuiteSidecar<TPayload> | null> => {
    if (!isKeepEnabled()) return null;
    const lsResult = loadSync();
    const idb = getIndexedDbFactory();
    if (!idb) return lsResult;

    try {
      const rawIdb = await idbGet<unknown>(idb, dbName, storeName, storageKey);
      const idbResult = isValidSidecar<TPayload>(rawIdb, app, schemaVersion) ? rawIdb : null;
      if (idbResult && lsResult) {
        return idbResult.updatedAt >= lsResult.updatedAt ? idbResult : lsResult;
      }
      return idbResult ?? lsResult;
    } catch {
      return lsResult;
    }
  };

  const clear = async (): Promise<void> => {
    const ls = getLocalStorage();
    if (ls) {
      try {
        ls.removeItem(storageKey);
      } catch {
        // Ignore storage errors
      }
    }

    // Deleting is always allowed; only writing is gated. The entry of a keep
    // that was turned off is still there, and it goes away with the rest.
    const idb = getIndexedDbFactory();
    if (idb) {
      try {
        await idbDeleteEntry(idb, dbName, storeName, storageKey);
      } catch {
        // Ignore IndexedDB errors
      }
    }
  };

  const discardStoredIfNotKept = async (): Promise<void> => {
    // Copies left behind by earlier versions, or by a keep that was turned off,
    // go away before the workbench is used. Only the entry of this store is
    // removed: a start of this app does not touch what another app keeps.
    if (isKeepEnabled()) return;
    await clear();
  };

  return { save, load, loadSync, clear, discardStoredIfNotKept };
}

export const OPENGRID_SESSION_KEY = 'opengrid:workbook:v1';
export const OPENGRID_DB_NAME = 'open-suite-session';

export function createWorkbookSessionStore(): LocalSessionStore<WorkbookSnapshot> {
  return createLocalSessionStore<WorkbookSnapshot>({
    app: 'opengrid',
    schemaVersion: 1,
    storageKey: OPENGRID_SESSION_KEY,
    dbName: OPENGRID_DB_NAME,
  });
}
