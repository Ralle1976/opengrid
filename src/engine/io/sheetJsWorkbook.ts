import * as XLSX from 'xlsx';
import { styleKey } from '../address';
import { filterRangeRef } from '../autofilter';
import { rewriteSheetReferences } from '../sheetNames';
import type { CellStyle, UnsafeCell } from '../../types/grid';
import type { WorkbookEngine } from '../workbookEngine';
import { excelNumFmt } from './formats';
import { fileSheets } from './fileNames';
import { inspectFormula } from './formulaSafety';
import { attachNotesAndLinks } from './notesWrite';
import type { UnsafeSheetCells } from './unsafeCells';

// The codes Excel writes for its error values; an error outside this table is stored as its text.
const ERROR_CODES: Record<string, number> = {
  '#NULL!': 0x00,
  '#DIV/0!': 0x07,
  '#VALUE!': 0x0f,
  '#REF!': 0x17,
  '#NAME?': 0x1d,
  '#NUM!': 0x24,
  '#N/A': 0x2a,
};

/**
 * The workbook the way the library writes it, and what it keeps as a text: a formula that
 * would make another program act is not handed to the library as one.
 */
export function buildSheetJsWorkbook(
  engine: WorkbookEngine,
  sheetNames: string[],
  format: 'xlsx' | 'ods'
): { wb: XLSX.WorkBook; unsafe: UnsafeSheetCells[] } {
  const locale = engine.getLocale();
  const wb = XLSX.utils.book_new();
  const sheetsMeta = engine.getSheets();
  // The library refuses characters it cannot store and names longer than 31 characters.
  const { finalNames, renames } = fileSheets(sheetNames);
  const unsafe: UnsafeSheetCells[] = [];

  sheetNames.forEach((_, idx) => {
    const matrix = engine.extractSheetMatrix(idx, true);
    const ws = XLSX.utils.aoa_to_sheet(matrix);
    const meta = sheetsMeta[idx];
    const unsafeCells: UnsafeCell[] = [];

    const ref = ws['!ref'];
    if (ref) {
      const range = XLSX.utils.decode_range(ref);
      for (let r = range.s.r; r <= range.e.r; r++) {
        for (let c = range.s.c; c <= range.e.c; c++) {
          const addr = XLSX.utils.encode_cell({ r, c });
          const cell = ws[addr];
          if (!cell) continue;

          const text = cell.t === 's' && typeof cell.v === 'string' ? cell.v : '';
          const isFormula = typeof engine.isFormulaCell === 'function' ? engine.isFormulaCell(idx, r, c) : true;
          // On the way into a file of the text document the library would write a semicolon as the pipe.
          const verdict =
            text.startsWith('=') && (isFormula || !inspectFormula(text, { inOds: format === 'ods' }).safe)
              ? inspectFormula(text, { inOds: format === 'ods' })
              : null;
          // A text the grid kept from a formula stands here among the formulas, spelled the same
          // way. It stays a text in the file, for the file would carry it on to whichever program
          // opens it; the address goes back with the file, for the notice before the download.
          if (verdict && !verdict.safe) unsafeCells.push({ row: r, col: c, risk: verdict.risk });
          if (verdict?.safe && isFormula) {
            cell.f = rewriteSheetReferences(text.slice(1), renames);
            // The result goes with the formula: a reader drops a formula cell that has neither a
            // type nor a value, and a spreadsheet that does not recalculate on load shows it empty.
            const result = engine.getEvaluatedValue(idx, r, c);
            if (typeof result === 'number' || typeof result === 'boolean') {
              cell.t = typeof result === 'number' ? 'n' : 'b';
              cell.v = result;
            } else if (typeof result === 'object' && result !== null && 'value' in result) {
              // Excel names an error by its code. OpenDocument has no error cell, and the library
              // would drop the whole formula: there the error's text stands in for it.
              const code = format === 'xlsx' ? ERROR_CODES[result.value] : undefined;
              cell.t = code === undefined ? 'str' : 'e';
              cell.v = code ?? result.value;
            } else {
              cell.t = 'str';
              cell.v = typeof result === 'string' ? result : '';
            }
          } else if (
            format === 'xlsx' &&
            !isFormula &&
            cell.t === 's' &&
            typeof cell.v === 'string' &&
            cell.v in ERROR_CODES &&
            !(typeof engine.isTextLiteralCell === 'function' && engine.isTextLiteralCell(idx, r, c))
          ) {
            cell.t = 'e';
            cell.v = ERROR_CODES[cell.v];
          }

          const cellStyle = meta?.styles[styleKey(r, c)];
          const formatCode =
            cellStyle?.formatCode && cellStyle.formatCode !== 'General'
              ? cellStyle.formatCode
              : cellStyle?.numFmt && cellStyle.numFmt !== 'general'
                ? excelNumFmt(cellStyle.numFmt, locale, cellStyle.currencyCode, cellStyle.decimals)
                : undefined;
          // The library writes a number format as a code of its own language; the OpenDocument
          // file gets its styles written by hand further down, so it takes no code here.
          if (format === 'xlsx' && formatCode) {
            cell.z = formatCode;
          }
        }
      }
    }

    // A cell that carries only a note or a link gets an element of its own; the library
    // writes nothing for a hole, and what the cell carried would go with it.
    if (meta) attachNotesAndLinks(ws, meta, format);

    // The ODS post-processing declares the columns itself; the library would declare them again.
    if (format === 'xlsx' && meta) {
      // Gaps stay holes: an empty entry makes the library name a style that does not exist.
      ws['!cols'] = [];
      for (const column of Object.keys(meta.colWidths)) {
        ws['!cols'][Number(column)] = { wpx: meta.colWidths[Number(column)] };
      }
      // A row the user made taller travels as its height in points, the unit an Excel row
      // carries; the pixel the grid drew is 3/4 of a point. A row that holds no cell of
      // its own has to be inside the sheet's range, or the library writes no element for
      // it to hang on.
      if (meta.rowHeights) {
        widenForRowHeights(ws, meta.rowHeights);
        ws['!rows'] = [];
        for (const row of Object.keys(meta.rowHeights)) {
          ws['!rows'][Number(row)] = { hpt: meta.rowHeights[Number(row)] * 0.75 };
        }
      }
      // The library writes the range of the filter and the name of its range; the
      // criteria of the columns and the rows it hides go into the file by hand.
      if (meta.filter) {
        ws['!autofilter'] = { ref: filterRangeRef(meta.filter) };
      }
      // Merged blocks travel as ranges; Excel draws them without a styles part.
      if (meta.merges.length > 0) {
        ws['!merges'] = meta.merges.map((m) => ({
          s: { r: m.minRow, c: m.minCol },
          e: { r: m.maxRow, c: m.maxCol },
        }));
      }
      // A cell that only wears a style has no value of its own, and the library writes no
      // element for it - the colour would be lost. A cell with a format is enough for the
      // library to write one, so the style has a place to go.
      addStyleCells(ws, meta.styles);
      // A locked sheet names its lock; the lock of a single cell travels in the styles part.
      if (meta.protection?.enabled) ws['!protect'] = {};
    }

    XLSX.utils.book_append_sheet(wb, ws, finalNames[idx]);
    if (unsafeCells.length > 0) unsafe.push({ sheet: finalNames[idx], cells: unsafeCells });
  });

  if (format === 'xlsx' && sheetsMeta.some((sheet) => sheet?.hidden)) {
    wb.Workbook = {
      Sheets: finalNames.map((name, idx) => ({
        name,
        Hidden: sheetsMeta[idx]?.hidden === 'veryHidden' ? 2 : sheetsMeta[idx]?.hidden === 'hidden' ? 1 : 0,
      })),
    };
  }

  return { wb, unsafe };
}

/**
 * Widens the sheet's range to the last row that carries a height. The library writes a
 * `<row>` element for the rows the range covers, so a sized row without a cell would
 * otherwise leave the file without its height.
 */
function widenForRowHeights(ws: XLSX.WorkSheet, heights: Record<number, number>): void {
  const rows = Object.keys(heights).map(Number).filter((row) => Number.isInteger(row));
  if (rows.length === 0) return;
  const last = Math.max(...rows);
  const range = ws['!ref']
    ? XLSX.utils.decode_range(ws['!ref'])
    : { s: { r: 0, c: 0 }, e: { r: 0, c: 0 } };
  if (last <= range.e.r) return;
  range.e.r = last;
  ws['!ref'] = XLSX.utils.encode_range(range);
}

/**
 * Gives every cell that only wears a style an element of its own, and widens the sheet's
 * used range to the cells the styles cover.
 */
function addStyleCells(ws: XLSX.WorkSheet, styles: Record<string, CellStyle>): void {
  const range = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']) : null;
  let lastRow = range?.e.r ?? 0;
  let lastCol = range?.e.c ?? 0;
  for (const key of Object.keys(styles)) {
    const [row, col] = key.split(':').map(Number);
    if (!Number.isInteger(row) || !Number.isInteger(col)) continue;
    const addr = XLSX.utils.encode_cell({ r: row, c: col });
    if (ws[addr]) continue;
    ws[addr] = { t: 'z', z: 'General' };
    lastRow = Math.max(lastRow, row);
    lastCol = Math.max(lastCol, col);
  }
  ws['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: lastRow, c: lastCol },
  });
}
