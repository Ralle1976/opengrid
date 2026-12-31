import type { HyperFormula } from 'hyperformula';
import {
  applyCells,
  applyMeta,
  captureCells,
  captureSheetCells,
  copyMeta,
  diffCells,
  mergeMetaSteps,
  metaDiffers,
  type CellMap,
  type HistoryEntry,
} from './history';
import { MAX_UNDO_STEPS } from './limits';
import { readNames, reconcileNames, sameNames } from './names';
import type { SheetBook } from './sheetBook';
import type { DefinedName, SheetMeta } from '../types/grid';

/**
 * The undo history of the workbook.
 *
 * Every change the user makes is one step: what the cells held before and after, what
 * the sheet's own meta held before and after, the defined names before and after, and
 * the sheet list itself when sheets were added, removed or renamed. A step is undone by
 * putting the "before" back and redone by putting the "after" back, so a format, a
 * merge, a column width and a row that was inserted are steps of the history as much as
 * a cell that was typed into.
 */

/** What a change of the workbook touches: the cells it writes to, the meta it moves, the names. */
export type Scope =
  | {
      kind: 'cells';
      sheetIndex: number;
      minRow: number;
      maxRow: number;
      minCol: number;
      maxCol: number;
    }
  | { kind: 'sheet'; sheetIndex: number }
  | { kind: 'meta'; sheetIndex: number }
  | { kind: 'names' }
  | { kind: 'workbook' };

/** The state of the workbook a change was measured against. */
interface Captured {
  cells: Map<string, CellMap>;
  meta: Map<string, SheetMeta>;
  sheets: SheetMeta[] | null;
  names: DefinedName[];
}

export class WorkbookHistory {
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** Throws the history away: the workbook it described is gone. */
  public clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }

  /**
   * Runs a change of the workbook and keeps it as one step of the history. A change
   * that was refused changes nothing and lands on no step.
   *
   * `coalesce` names the gesture a change belongs to. The steps of one drag share it,
   * so the step already on the stack takes the new state instead of a second step
   * being added: a column pulled over a hundred pointer moves is one step to undo.
   */
  public record<T>(
    hf: HyperFormula,
    book: SheetBook,
    scope: Scope,
    mutate: () => T,
    coalesce?: string
  ): T {
    const before = capture(hf, book, scope);
    const result = mutate();
    const after = capture(hf, book, scope);
    const entry = buildEntry(before, after);
    if (entry) {
      entry.coalesce = coalesce;
      const top = this.undoStack[this.undoStack.length - 1];
      if (!coalesce || top?.coalesce !== coalesce || !mergeMetaSteps(top, entry)) {
        this.undoStack.push(entry);
        // The history is bounded, so a long session of rapid steps does not grow without end.
        if (this.undoStack.length > MAX_UNDO_STEPS) this.undoStack.shift();
      }
      this.redoStack = [];
    }
    // The formula engine keeps a history of its own, which nobody reads any more.
    hf.clearUndoStack();
    hf.clearRedoStack();
    return result;
  }

  /** Takes the last change back: the cell that was typed into, the format that was set. */
  public undo(hf: HyperFormula, book: SheetBook): void {
    const entry = this.undoStack.pop();
    if (!entry) return;
    applyEntry(hf, book, entry, false);
    this.redoStack.push(entry);
  }

  /** Puts the last change back the way it was. */
  public redo(hf: HyperFormula, book: SheetBook): void {
    const entry = this.redoStack.pop();
    if (!entry) return;
    applyEntry(hf, book, entry, true);
    this.undoStack.push(entry);
  }
}

/** The state of the workbook a change is measured against. */
function capture(hf: HyperFormula, book: SheetBook, scope: Scope): Captured {
  const cells = new Map<string, CellMap>();
  const meta = new Map<string, SheetMeta>();
  const sheets = scope.kind === 'workbook' ? book.live().map(copyMeta) : null;

  if (scope.kind === 'workbook') {
    for (const sheet of book.live()) {
      const id = hf.getSheetId(sheet.name);
      if (id !== undefined) cells.set(sheet.id, captureSheetCells(hf, id));
      meta.set(sheet.id, copyMeta(sheet));
    }
  } else if (scope.kind === 'sheet') {
    const sheet = book.at(scope.sheetIndex);
    const id = sheet ? hf.getSheetId(sheet.name) : undefined;
    if (sheet && id !== undefined) cells.set(sheet.id, captureSheetCells(hf, id));
    if (sheet) meta.set(sheet.id, copyMeta(sheet));
  } else if (scope.kind === 'cells') {
    const sheet = book.at(scope.sheetIndex);
    const id = sheet ? hf.getSheetId(sheet.name) : undefined;
    if (sheet && id !== undefined) {
      cells.set(
        sheet.id,
        captureCells(hf, id, scope.minRow, scope.maxRow, scope.minCol, scope.maxCol)
      );
    }
    if (sheet) meta.set(sheet.id, copyMeta(sheet));
  } else if (scope.kind === 'meta') {
    const sheet = book.at(scope.sheetIndex);
    if (sheet) meta.set(sheet.id, copyMeta(sheet));
  }

  return { cells, meta, sheets, names: readNames(hf, book.live()) };
}

/** The step of the history a change makes: what changed, before and after. */
function buildEntry(before: Captured, after: Captured): HistoryEntry | null {
  const cellDeltas = [];
  for (const [sheetId, beforeCells] of before.cells) {
    const afterCells = after.cells.get(sheetId);
    if (!afterCells) {
      cellDeltas.push({ sheetId, before: beforeCells, after: {} });
      continue;
    }
    const diff = diffCells(beforeCells, afterCells);
    if (Object.keys(diff.before).length > 0) {
      cellDeltas.push({ sheetId, before: diff.before, after: diff.after });
    }
  }
  for (const [sheetId, afterCells] of after.cells) {
    if (before.cells.has(sheetId)) continue;
    cellDeltas.push({ sheetId, before: {}, after: afterCells });
  }

  const metaDeltas = [];
  for (const [sheetId, beforeMeta] of before.meta) {
    const afterMeta = after.meta.get(sheetId);
    if (!afterMeta) {
      metaDeltas.push({ sheetId, before: beforeMeta, after: emptyMetaOf(beforeMeta) });
      continue;
    }
    if (metaDiffers(beforeMeta, afterMeta)) {
      metaDeltas.push({ sheetId, before: beforeMeta, after: afterMeta });
    }
  }
  for (const [sheetId, afterMeta] of after.meta) {
    if (before.meta.has(sheetId)) continue;
    metaDeltas.push({ sheetId, before: emptyMetaOf(afterMeta), after: afterMeta });
  }

  const sheetDelta =
    before.sheets && after.sheets && sheetListDiffers(before.sheets, after.sheets)
      ? { before: before.sheets, after: after.sheets }
      : null;

  const names = sameNames(before.names, after.names) ? null : { before: before.names, after: after.names };

  if (cellDeltas.length === 0 && metaDeltas.length === 0 && !sheetDelta && !names) return null;
  return { cells: cellDeltas, meta: metaDeltas, sheets: sheetDelta, names };
}

/** Puts a step of the history back the way it was, or the way it was after. */
function applyEntry(
  hf: HyperFormula,
  book: SheetBook,
  entry: HistoryEntry,
  forward: boolean
): void {
  if (entry.sheets) {
    reconcileSheets(hf, book, forward ? entry.sheets.after : entry.sheets.before);
  }
  if (entry.names) {
    reconcileNames(hf, book.live(), forward ? entry.names.after : entry.names.before);
  }
  for (const delta of entry.cells) {
    const sheet = book.live().find((candidate) => candidate.id === delta.sheetId);
    if (!sheet) continue;
    const id = hf.getSheetId(sheet.name);
    if (id === undefined) continue;
    applyCells(hf, id, forward ? delta.after : delta.before);
  }
  for (const delta of entry.meta) {
    const sheet = book.live().find((candidate) => candidate.id === delta.sheetId);
    if (!sheet) continue;
    applyMeta(sheet, forward ? delta.after : delta.before);
  }
}

/**
 * Brings the sheet list to the state a step remembers: the sheets that are gone are
 * taken away, the new ones are added, the ones that were renamed get their name back
 * and the order of the tabs is the one of that state.
 */
function reconcileSheets(hf: HyperFormula, book: SheetBook, target: SheetMeta[]): void {
  const live = book.live();
  for (let index = live.length - 1; index >= 0; index--) {
    if (target.some((meta) => meta.id === live[index].id)) continue;
    const id = hf.getSheetId(live[index].name);
    if (id !== undefined) hf.removeSheet(id);
    book.removeAt(index);
  }
  for (const meta of target) {
    if (book.live().some((sheet) => sheet.id === meta.id)) continue;
    hf.addSheet(meta.name);
    book.add(copyMeta(meta));
  }
  const ordered = target.map((meta) => {
    const existing = book.live().find((sheet) => sheet.id === meta.id);
    if (!existing) return copyMeta(meta);
    if (existing.name !== meta.name) {
      const id = hf.getSheetId(existing.name);
      if (id !== undefined) hf.renameSheet(id, meta.name);
      existing.name = meta.name;
    }
    return existing;
  });
  book.setAll(ordered);
}

/** The meta of a sheet that is not there: everything empty, the name and the id kept. */
function emptyMetaOf(sheet: SheetMeta): SheetMeta {
  return {
    ...sheet,
    rows: 1,
    cols: 1,
    colWidths: {},
    styles: {},
    frozenRows: 0,
    frozenCols: 0,
    merges: [],
    filter: undefined,
    conditionalFormats: undefined,
    validations: undefined,
    comments: undefined,
    hyperlinks: undefined,
    protection: undefined,
    charts: undefined,
    pageSetup: undefined,
    pivot: undefined,
  };
}

/** Whether two sheet lists differ: the sheets themselves, their names or their order. */
function sheetListDiffers(before: SheetMeta[], after: SheetMeta[]): boolean {
  if (before.length !== after.length) return true;
  return before.some((sheet, index) => {
    const other = after[index];
    return !other || sheet.id !== other.id || sheet.name !== other.name;
  });
}
