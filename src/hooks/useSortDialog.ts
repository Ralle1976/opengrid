import { useState } from 'react';
import { formatRangeRef, isCellInRange, normalizeRange } from '../engine/address';
import { takeListFromCells, type TakeListFromCells } from '../core/listFromCells';
import { currentRegionOf, filterRangeRef, stepVisibleRow } from '../engine/autofilter';
import { rangeTouchesMerge } from '../engine/merges';
import type { SortDirection, SortOrientation, SortRequest, SortSummary } from '../engine/sort';
import { splitsFilter, touchesFilter } from '../engine/sortStructure';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { CellAddress, CellBounds, CellRange, SheetMeta } from '../types/grid';
import { sortDoneMessage, sortRefusalText, type SortTexts } from './sortMessages';
import { clampToSheet } from './sessionRestore';

/** What keeps a sort from running. */
export type RangeProblem = 'outside' | 'need-range' | 'merged' | 'filter-range' | 'filter-across';

/** What there is to say about a range: what keeps a sort from running, and what is worth knowing. */
export interface RangeCheck {
  problem: string | null;
  note: string | null;
  /** Which problem it is, for a place that words it for its own context. */
  kind: RangeProblem | null;
}

interface UseSortDialogOptions {
  engine: WorkbookEngine;
  sheets: SheetMeta[];
  activeSheetIndex: number;
  activeCell: CellAddress;
  selection: CellRange;
  /** Leaves the cell editor without writing, so that the sort reads what stands in the sheet. */
  endEdit: () => void;
  commit: (next: SheetMeta[]) => SheetMeta[];
  /** Moves the cursor to a cell and makes it the selection. */
  select: (cell: CellAddress) => void;
  show: (text: string) => void;
  /** Says what was done, as a message that goes away on its own. */
  confirm: (text: string) => void;
  /** Shows the content of a cell in the formula bar. */
  refreshFormulaBar: (cell: CellAddress) => void;
  /** Ends a standing cut when moved lines cross its source. */
  breakCut?: (range: CellRange) => void;
  t: SortTexts;
}

const rangeOf = (bounds: CellBounds): CellRange => ({
  start: { row: bounds.minRow, col: bounds.minCol },
  end: { row: bounds.maxRow, col: bounds.maxCol },
});

/** Whether a block leaves columns off that another block beside it holds. */
const narrowerThan = (block: CellBounds, around: CellBounds): boolean =>
  block.minCol > around.minCol || block.maxCol < around.maxCol;

/**
 * Sorting: the two buttons and the command palette, which sort the rows around the cursor by
 * the column of the cursor, the list of a filtered column, and the dialog that sorts a range
 * by up to three columns, or from left to right by up to three rows.
 */
export function useSortDialog(options: UseSortDialogOptions) {
  const {
    engine,
    sheets,
    activeSheetIndex,
    activeCell,
    selection,
    endEdit,
    commit,
    select,
    show,
    confirm,
    refreshFormulaBar,
    breakCut,
    t,
  } = options;
  // The range the dialog sorts, and the cell the user stood on: the place the first level starts with.
  const [sortDialog, setSortDialog] = useState<{ range: CellRange; keyCell: CellAddress } | null>(null);
  const sheet = sheets[activeSheetIndex];

  /** The block of filled cells around a cell: what one cell names when the user sorts. */
  const blockAround = (row: number, col: number): CellBounds =>
    currentRegionOf(
      (r, c) => engine.cellDisplay(activeSheetIndex, r, c),
      row,
      col,
      (sheet?.rows ?? 1) - 1,
      (sheet?.cols ?? 1) - 1
    );

  const inspectRange = (range: CellRange, orientation: SortOrientation = 'topToBottom'): RangeCheck => {
    const bounds = normalizeRange(range);
    const label = formatRangeRef(range);
    const across = orientation === 'leftToRight';
    // A sort from left to right moves columns and reads a row: it needs two columns, not two rows.
    const lines = t(across ? 'sort.word.columns' : 'sort.word.rows');
    if (
      !sheet ||
      bounds.minRow < 0 ||
      bounds.minCol < 0 ||
      bounds.maxRow >= sheet.rows ||
      bounds.maxCol >= sheet.cols
    ) {
      return { problem: t('sort.outside', { range: label }), note: null, kind: 'outside' };
    }
    if ((across ? bounds.maxCol - bounds.minCol : bounds.maxRow - bounds.minRow) < 1) {
      return { problem: t('sort.needRange', { lines }), note: null, kind: 'need-range' };
    }
    if (rangeTouchesMerge(sheet.merges, bounds)) {
      return { problem: t('sort.merged', { range: label }), note: null, kind: 'merged' };
    }
    // A part of the filtered table would leave the rows the filter shows in no order of their own.
    const { filter } = sheet;
    if (filter && (across ? touchesFilter : splitsFilter)(filter, bounds)) {
      return {
        // A sort from left to right moves the hidden rows of the filter along with their columns.
        problem: across
          ? t('sort.filterAcross', { range: filterRangeRef(filter) })
          : t('sort.filterRange', { range: filterRangeRef(filter) }),
        note: null,
        kind: across ? 'filter-across' : 'filter-range',
      };
    }
    return {
      problem: null,
      note: narrowerThan(bounds, blockAround(bounds.minRow, bounds.minCol))
        ? t(across ? 'sort.partialAcross' : 'sort.partial', { selection: label })
        : null,
      kind: null,
    };
  };

  /**
   * The line of headers of a range: the last of the lines at its top, or its left, that
   * stay where they are.
   */
  const headerLineOf = (range: CellRange, orientation: SortOrientation = 'topToBottom'): number | null => {
    const count = engine.sortHeaderLines(activeSheetIndex, range, orientation);
    if (count <= 0) return null;
    const first = orientation === 'leftToRight' ? range.start.col : range.start.row;
    const last = orientation === 'leftToRight' ? range.end.col : range.end.row;
    return Math.min(first, last) + count - 1;
  };

  /**
   * A sort under a filter can move the row of the cursor behind the filter: the cursor steps
   * to the row in view beside it. Says whether it stepped.
   */
  const keepCursorVisible = (): boolean => {
    const hidden = engine.filterHiddenRows(activeSheetIndex);
    if (!hidden.has(activeCell.row)) return false;
    const landed = engine.getSheets()[activeSheetIndex];
    if (!landed) return false;
    const lastRow = landed.rows - 1;
    const up = stepVisibleRow(activeCell.row, -1, lastRow, hidden);
    const row = !hidden.has(up) ? up : stepVisibleRow(activeCell.row, 1, lastRow, hidden);
    select(clampToSheet({ row, col: activeCell.col }, landed));
    return true;
  };

  /** Runs a sort. The sentence that kept it from running, or `null` when the lines are in their new order. */
  const applySort = (request: SortRequest): string | null => {
    const orientation = request.orientation ?? 'topToBottom';
    const check = inspectRange(request.range, orientation);
    if (check.problem) return check.problem;
    let summary: SortSummary;
    try {
      summary = engine.sortRange(activeSheetIndex, request.range, request.keys, request.hasHeader, {
        orientation,
        caseSensitive: request.caseSensitive,
      });
    } catch (error) {
      return sortRefusalText(
        error,
        request.range,
        sheet?.filter ? filterRangeRef(sheet.filter) : '',
        t,
        orientation
      );
    }
    if (summary.movedLines > 0 && breakCut) {
      const bounds = normalizeRange(request.range);
      const moving: CellRange =
        orientation === 'leftToRight'
          ? {
              start: { row: bounds.minRow, col: bounds.minCol + summary.headerLines },
              end: { row: bounds.maxRow, col: bounds.maxCol - summary.footerLines },
            }
          : {
              start: { row: bounds.minRow + summary.headerLines, col: bounds.minCol },
              end: { row: bounds.maxRow - summary.footerLines, col: bounds.maxCol },
            };
      breakCut(moving);
    }
    commit(engine.getSheets());
    // A cursor that stepped to another row shows that cell already; one that stayed shows what its cell holds now.
    if (!keepCursorVisible()) refreshFormulaBar(activeCell);
    confirm(
      sortDoneMessage(summary, request, (row, col) => engine.cellDisplay(activeSheetIndex, row, col), t)
    );
    return null;
  };

  /**
   * What the buttons sort: the selection when it names more than one cell, else the range of
   * the filter while the cursor is in it, else the block around the cursor. The rows take the
   * order of the column of the cursor. A selection narrower than its block is refused: the
   * cells beside it would stay where they are, which is what a user does not expect of a button.
   */
  const quickSort = (direction: SortDirection): SortRequest | string => {
    const chosen = normalizeRange(selection);
    if (chosen.maxRow > chosen.minRow || chosen.maxCol > chosen.minCol) {
      const around = blockAround(chosen.minRow, chosen.minCol);
      if (narrowerThan(chosen, around)) {
        return t('sort.partialQuick', {
          selection: formatRangeRef(rangeOf(chosen)),
          block: formatRangeRef(rangeOf(around)),
        });
      }
      return {
        range: rangeOf(chosen),
        keys: [
          { by: isCellInRange(activeCell, rangeOf(chosen)) ? activeCell.col : chosen.minCol, direction },
        ],
      };
    }
    const filter = sheet?.filter;
    if (filter && isCellInRange(activeCell, rangeOf(filter))) {
      return {
        range: rangeOf(filter),
        keys: [{ by: activeCell.col, direction }],
        hasHeader: true,
      };
    }
    return {
      range: rangeOf(blockAround(activeCell.row, activeCell.col)),
      keys: [{ by: activeCell.col, direction }],
    };
  };

  const handleSort = (direction: SortDirection) => {
    endEdit();
    const request = quickSort(direction);
    if (typeof request === 'string') {
      show(request);
      return;
    }
    const problem = applySort(request);
    if (problem) show(problem);
  };

  /** Sorts the range of the filter by one of its columns; its row of headers stays where it is. */
  const sortFilterColumn = (direction: SortDirection, col: number) => {
    const filter = sheet?.filter;
    if (!filter) return;
    endEdit();
    const problem = applySort({ range: rangeOf(filter), keys: [{ by: col, direction }], hasHeader: true });
    if (problem) show(problem);
  };

  /**
   * Opens the dialog on a range: the selection when it has more than one cell and holds the
   * cell the user started from, else the block around that cell. One cell alone opens it too,
   * so that a range can be typed in.
   */
  const openSortDialog = (anchor: CellAddress = activeCell) => {
    endEdit();
    const chosen = normalizeRange(selection);
    const many = chosen.maxRow > chosen.minRow || chosen.maxCol > chosen.minCol;
    const bounds =
      many && isCellInRange(anchor, rangeOf(chosen))
        ? chosen
        : blockAround(anchor.row, anchor.col);
    const range = rangeOf(bounds);
    // The cell the user stood on names the place when it lies in the range; else its first cell does.
    setSortDialog({
      range,
      keyCell: isCellInRange(anchor, range) ? anchor : { row: bounds.minRow, col: bounds.minCol },
    });
  };

  /**
   * Opens the dialog on the range of the filter, so that the list of a column leads to the
   * dialog as well as to the two quick sorts. It takes the same range the quick sorts take,
   * so both ways sort the same rows.
   */
  const openFilterSortDialog = (col: number) => {
    const filter = sheet?.filter;
    if (!filter) return;
    endEdit();
    setSortDialog({ range: rangeOf(filter), keyCell: { row: filter.minRow, col } });
  };

  /**
   * What a list takes from the cells of a range of this sheet: text only, one row or one
   * column, on the sheet. The words for what went wrong live with the editor.
   */
  const takeList = (range: CellRange): TakeListFromCells =>
    takeListFromCells(
      (row, col) => engine.getEvaluatedValue(activeSheetIndex, row, col),
      sheet ? { rows: sheet.rows, cols: sheet.cols } : undefined,
      range
    );

  return {
    handleSort,
    sortFilterColumn,
    openSortDialog,
    openFilterSortDialog,
    sortDialog,
    closeSortDialog: () => setSortDialog(null),
    inspectRange,
    headerLineOf,
    applySort,
    takeList,
  };
}
