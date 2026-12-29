import type { LocalSessionStore, SuiteSidecar, WorkbookSnapshot } from '../core/sessionStore';
import { WorkbookEngine } from '../engine/workbookEngine';
import { copyChart } from '../engine/chartFormat';
import type { FormulaLocale } from '../engine/formulaLocale';
import { copyPivot } from '../engine/pivot/pivotDefinition';
import type { CellAddress, CellRange, ParsedDefinedName, SheetMeta } from '../types/grid';
import { refusalReason } from './useNotice';

export interface WorkbookView {
  sheets: SheetMeta[];
  activeSheetIndex: number;
  activeCell: CellAddress;
  selection: CellRange;
  /** How many cells that were formulas until the load are kept as text now, for their formulas reach out of the workbook. */
  keptCells?: number;
}

export type WorkbookCursor = Pick<WorkbookView, 'activeSheetIndex' | 'activeCell' | 'selection'>;

export interface WorkbookStart {
  engine: WorkbookEngine;
  title: string;
  view: WorkbookView;
  savedSession: SuiteSidecar<WorkbookSnapshot> | null;
  notice: string | null;
}

export const SAMPLE_TITLE = 'Q4 Operating Ledger';

export function defaultWorkbookTitle(locale: FormulaLocale): string {
  return locale === 'de' ? 'Neue Arbeitsmappe' : 'Untitled Workbook';
}

export const ORIGIN: CellAddress = { row: 0, col: 0 };
// The sample ledger opens on its first total on desktop; on narrow screens start on Category (col A) so labels stay visible.
const SAMPLE_CELL: CellAddress = { row: 2, col: 3 };
const SAMPLE_CELL_NARROW: CellAddress = { row: 2, col: 0 };

function initialSampleCell(): CellAddress {
  if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerWidth <= 640) {
    return SAMPLE_CELL_NARROW;
  }
  return SAMPLE_CELL;
}

/** One field of a saved value; the data comes from storage, so nothing in it is trusted to be there. */
function field(value: unknown, key: string): unknown {
  return value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined;
}

function toIndex(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}

/** Reads a saved cell address; anything but two non-negative whole numbers falls back to `fallback`. */
function toCell(value: unknown, fallback: CellAddress): CellAddress {
  const row = toIndex(field(value, 'row'));
  const col = toIndex(field(value, 'col'));
  return row === null || col === null ? fallback : { row, col };
}

/** The cell moved onto the sheet's grid; rows and columns that do not exist are not selectable. */
export function clampToSheet(addr: CellAddress, sheet: SheetMeta): CellAddress {
  return {
    row: Math.max(0, Math.min(addr.row, sheet.rows - 1)),
    col: Math.max(0, Math.min(addr.col, sheet.cols - 1)),
  };
}

/** The first non-hidden sheet index, falling back to 0 when none is visible. */
export function firstVisibleSheetIndex(sheets: SheetMeta[]): number {
  const index = sheets.findIndex((sheet) => !sheet.hidden);
  return index >= 0 ? index : 0;
}

/** A workbook that was just loaded, before anything is selected: first visible sheet, cursor on A1. */
export function startOfWorkbook(sheets: SheetMeta[]): WorkbookView {
  return {
    sheets,
    activeSheetIndex: firstVisibleSheetIndex(sheets),
    activeCell: ORIGIN,
    selection: { start: ORIGIN, end: ORIGIN },
  };
}

export function openEmptyWorkbook(engine: WorkbookEngine): WorkbookView {
  return {
    sheets: engine.initEmpty('Sheet1'),
    activeSheetIndex: 0,
    activeCell: ORIGIN,
    selection: { start: ORIGIN, end: ORIGIN },
  };
}

export function openSampleWorkbook(engine: WorkbookEngine): WorkbookView {
  const cell = initialSampleCell();
  return {
    sheets: engine.loadSampleLedger(),
    activeSheetIndex: 0,
    activeCell: cell,
    selection: { start: cell, end: cell },
  };
}

/**
 * Loads a saved workbook and puts the cursor back where it was; throws when the saved
 * data is unusable. A name the copy carried that the workbook cannot make sense of is
 * left out: the copy is this app's own, so there is nobody to tell.
 */
export function restoreSnapshot(engine: WorkbookEngine, snapshot: WorkbookSnapshot): WorkbookView {
  if (!snapshot || !Array.isArray(snapshot.sheets) || snapshot.sheets.length === 0) {
    throw new Error('The saved workbook has no sheets.');
  }
  const names = Array.isArray(snapshot.definedNames) ? snapshot.definedNames : undefined;
  const loaded = engine.loadWorkbook(snapshot.sheets, names);
  const sheets = loaded.sheets;
  const requested = Math.min(toIndex(snapshot.activeSheetIndex) ?? 0, sheets.length - 1);
  const activeSheetIndex = sheets[requested]?.hidden ? firstVisibleSheetIndex(sheets) : requested;
  const sheet = sheets[activeSheetIndex];
  const activeCell = clampToSheet(toCell(snapshot.activeCell, ORIGIN), sheet);
  return {
    sheets,
    activeSheetIndex,
    activeCell,
    selection: {
      start: clampToSheet(toCell(field(snapshot.selection, 'start'), activeCell), sheet),
      end: clampToSheet(toCell(field(snapshot.selection, 'end'), activeCell), sheet),
    },
    // A formula typed into the grid that reaches out of the workbook comes back as text; the view says how many.
    ...(loaded.keptCells > 0 ? { keptCells: loaded.keptCells } : {}),
  };
}

/** What the app opens with: the saved workbook, or a clean empty sheet if none exists or cannot be read. */
export function openAtStart(
  sessionStore: LocalSessionStore<WorkbookSnapshot>,
  locale: FormulaLocale
): WorkbookStart {
  const engine = new WorkbookEngine(locale);
  const savedSession = sessionStore.loadSync();
  const cleanEmpty = (notice: string | null): WorkbookStart => ({
    engine,
    savedSession,
    title: defaultWorkbookTitle(locale),
    view: openEmptyWorkbook(engine),
    notice,
  });
  if (!savedSession) return cleanEmpty(null);
  try {
    return {
      engine,
      savedSession,
      title: savedSession.title,
      view: restoreSnapshot(engine, savedSession.payload),
      notice: null,
    };
  } catch (error) {
    return cleanEmpty(
      `The saved workbook could not be opened: ${refusalReason(error)} An empty workbook is open instead; the saved data is kept until you change this workbook.`
    );
  }
}

/**
 * A start without the user's go-ahead for keeping a copy leaves nothing behind: what an
 * earlier version stored is thrown away before the workbench is used.
 */
export function discardStoredWorkbookAtStart(sessionStore: LocalSessionStore<WorkbookSnapshot>): void {
  void sessionStore.discardStoredIfNotKept().catch(() => undefined);
}

/** The names of the workbook the way a saved copy carries them: the sheet of a local name by its place. */
function namesOf(engine: WorkbookEngine): ParsedDefinedName[] | undefined {
  const names = engine.names.list().map(({ name, expression, sheetIndex, comment }) => ({
    name,
    expression,
    ...(sheetIndex === undefined ? {} : { sheetIndex }),
    ...(comment ? { comment } : {}),
  }));
  return names.length > 0 ? names : undefined;
}

/** Everything the session store needs to bring the workbook back later. */
export function snapshotOfWorkbook(engine: WorkbookEngine, cursor: WorkbookCursor): WorkbookSnapshot {
  return {
    sheets: engine.getSheets().map((sheet, index) => {
      const textCells = engine.extractTextCells(index);
      return {
        name: sheet.name,
        data: engine.extractSheetMatrix(index, true),
        colWidths: { ...sheet.colWidths },
        rowHeights: sheet.rowHeights ? { ...sheet.rowHeights } : undefined,
        styles: { ...sheet.styles },
        frozenRows: sheet.frozenRows,
        frozenCols: sheet.frozenCols,
        merges: sheet.merges.map((m) => ({ ...m })),
        filter: sheet.filter
          ? { ...sheet.filter, columns: sheet.filter.columns.map((c) => ({ ...c, values: [...c.values] })) }
          : undefined,
        hiddenRows: sheet.hiddenRows ? [...sheet.hiddenRows] : undefined,
        hiddenCols: sheet.hiddenCols ? [...sheet.hiddenCols] : undefined,
        conditionalFormats: sheet.conditionalFormats?.map((rule) => ({ ...rule })),
        charts: sheet.charts?.map(copyChart),
        pageSetup: sheet.pageSetup ? { ...sheet.pageSetup, area: sheet.pageSetup.area && { ...sheet.pageSetup.area } } : undefined,
        // Without it the copy would bring the table of a pivot back as plain values, with no refresh to offer.
        pivot: sheet.pivot ? copyPivot(sheet.pivot) : undefined,
        validations: sheet.validations?.map((rule) => ({ ...rule })),
        comments: sheet.comments ? { ...sheet.comments } : undefined,
        hyperlinks: sheet.hyperlinks ? { ...sheet.hyperlinks } : undefined,
        protection: sheet.protection ? { ...sheet.protection } : undefined,
        ...(sheet.hidden ? { hidden: sheet.hidden } : {}),
        ...(textCells.length > 0 ? { textCells } : {}),
      };
    }),
    definedNames: namesOf(engine),
    activeSheetIndex: cursor.activeSheetIndex,
    activeCell: cursor.activeCell,
    selection: cursor.selection,
  };
}
