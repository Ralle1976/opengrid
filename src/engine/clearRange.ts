import type { HyperFormula } from 'hyperformula';
import { normalizeRange } from './address';
import { visibleRowRuns } from './autofilter';
import type { CellRange } from '../types/grid';

/**
 * Empties the cells of a range. The rows a filter hides keep their cells: the user
 * cannot see them, so they are not part of what was selected - a spreadsheet clears
 * what it shows. The whole clear is one step of the undo history.
 */
export function clearSheetRange(
  hf: HyperFormula,
  sheetId: number,
  range: CellRange,
  hiddenRows: ReadonlySet<number>
): void {
  const { minRow, maxRow, minCol, maxCol } = normalizeRange(range);
  const width = maxCol - minCol + 1;
  const emptyBlock = (rows: number): null[][] =>
    Array.from({ length: rows }, () => Array.from({ length: width }, () => null));
  const runs = hiddenRows.size === 0 ? [{ minRow, maxRow }] : visibleRowRuns(minRow, maxRow, hiddenRows);
  if (runs.length === 0) return;
  // One stretch needs no batch: the call itself is the step. The stretch is what is
  // cleared and not the range: a hidden row at an edge makes it shorter than the range.
  if (runs.length === 1) {
    const run = runs[0];
    hf.setCellContents(
      { sheet: sheetId, row: run.minRow, col: minCol },
      emptyBlock(run.maxRow - run.minRow + 1)
    );
    return;
  }
  hf.batch(() => {
    for (const run of runs) {
      hf.setCellContents(
        { sheet: sheetId, row: run.minRow, col: minCol },
        emptyBlock(run.maxRow - run.minRow + 1)
      );
    }
  });
}
