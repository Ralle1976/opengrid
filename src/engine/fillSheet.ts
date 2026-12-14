// The engine side of a fill.
//
// The WorkbookEngine method stays a thin delegate, the way sortRange delegates
// to sortSheetRange. A fill reads each source cell twice - the canonical raw
// spelling for the pattern, the evaluated value for detection - builds the
// target block, writes it as one undoable step, and carries the styles with
// the pattern cells they repeat.

import type { HyperFormula, RawCellContent } from 'hyperformula';
import type { CellRange, SheetMeta } from '../types/grid';
import { normalizeRange, parseUserInput, styleKey } from './address';
import { createStripFiller, fillDirectionOf, type FillSourceCell, type FillSummary } from './fillSeries';

export function fillSheetRange(
  hf: HyperFormula,
  sheetId: number,
  sheet: SheetMeta,
  readRaw: (row: number, col: number) => string,
  fit: (rows: number, cols: number) => void,
  source: CellRange,
  target: CellRange
): FillSummary {
  const s = normalizeRange(source);
  const t = normalizeRange(target);
  const direction = fillDirectionOf(s, t);
  if (!direction) {
    throw new Error('A fill extends its selection by neighbouring rows or columns, not by this shape.');
  }
  const forward = direction === 'down' || direction === 'right';
  const vertical = direction === 'down' || direction === 'up';
  fit(Math.max(s.maxRow, t.maxRow) + 1, Math.max(s.maxCol, t.maxCol) + 1);

  // One pattern per strip: a column when the fill runs along rows, a row when it runs along columns.
  const fillers = new Map<number, ReturnType<typeof createStripFiller>>();
  const fillerFor = (strip: number) => {
    let filler = fillers.get(strip);
    if (!filler) {
      const cells: FillSourceCell[] = [];
      const span = vertical ? s.maxRow - s.minRow + 1 : s.maxCol - s.minCol + 1;
      for (let i = 0; i < span; i++) {
        const row = vertical ? s.minRow + i : strip;
        const col = vertical ? strip : s.minCol + i;
        cells.push({
          raw: readRaw(row, col),
          value: hf.getCellValue({ sheet: sheetId, row, col }),
        });
      }
      filler = createStripFiller(cells, vertical ? 'row' : 'col', forward);
      fillers.set(strip, filler);
    }
    return filler;
  };

  const summary: FillSummary = { filledCells: 0, translatedFormulas: 0 };
  const block: RawCellContent[][] = [];
  for (let row = t.minRow; row <= t.maxRow; row++) {
    const line: RawCellContent[] = [];
    for (let col = t.minCol; col <= t.maxCol; col++) {
      const strip = vertical ? col : row;
      const distance = vertical
        ? forward
          ? row - s.maxRow
          : s.minRow - row
        : forward
          ? col - s.maxCol
          : s.minCol - col;
      const filler = fillerFor(strip);
      const value = filler.valueAt(distance);
      // The pattern carries the raw spelling; a plain "10" becomes a number here again.
      const content = (typeof value === 'string' ? parseUserInput(value) : value) as RawCellContent;
      if (content !== null) summary.filledCells += 1;
      if (typeof content === 'string' && content.startsWith('=')) summary.translatedFormulas += 1;
      line.push(content);
      // Styles follow the pattern cell they repeat, or leave the target untouched.
      const phase = filler.phaseAt(distance);
      const from = sheet.styles[styleKey(vertical ? s.minRow + phase : strip, vertical ? strip : s.minCol + phase)];
      if (from && Object.keys(from).length > 0) {
        sheet.styles[styleKey(row, col)] = { ...from };
      } else {
        delete sheet.styles[styleKey(row, col)];
      }
    }
    block.push(line);
  }
  hf.batch(() => {
    hf.setCellContents({ sheet: sheetId, row: t.minRow, col: t.minCol }, block);
  });
  return summary;
}
