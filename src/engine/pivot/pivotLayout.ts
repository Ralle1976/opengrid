import { colIndexToLabel, styleKey } from '../address';
import type { PivotTable } from '../../extensions/pivot';
import type { CellStyle, RawCellValue } from '../../types/grid';
import type { PivotDefinition, PivotRefusal, PivotTexts, PivotValueFormat } from '../../types/pivot';
import { PIVOT_TEXTS } from './buildPivot';
import { textCell } from './pivotKeys';
import { sizeRefusal } from './pivotRules';

/**
 * A pivot the way a sheet receives it: a number is a value, a string a label that is
 * already marked as text, and null an empty cell.
 */
export interface PivotLayout {
  rows: number;
  cols: number;
  cells: RawCellValue[][];
  /** The bold cells by their key: the header row, the labels of the columns and the totals. */
  styles: Record<string, CellStyle>;
  /** Why the table has no room on a sheet; the cells are empty then. */
  refusal: PivotRefusal | null;
}

function valueStyleOf(format: PivotValueFormat | undefined): CellStyle | undefined {
  switch (format) {
    case 'integer':
      return { numFmt: 'number', decimals: 0 };
    case 'decimal2':
      return { numFmt: 'number', decimals: 2 };
    case 'currencyEur':
      return { numFmt: 'currency', currencyCode: 'EUR' };
    case 'currencyUsd':
      return { numFmt: 'currency', currencyCode: 'USD' };
    case 'percent':
      return { numFmt: 'percent' };
    case 'auto':
    default:
      return undefined;
  }
}

/**
 * Lays a table out from its top left corner. The first row names the row fields and
 * heads every value block. Under it follow the labels of the columns, one row per
 * column field, and then one row per tuple of row labels; each of them carries all its
 * labels, so the sheet can be sorted and filtered like any other. A totals column that
 * is switched on stands at the right of every block, a totals row under the table, and
 * the two meet in the grand total.
 */
export function layoutPivot(
  table: PivotTable,
  definition: PivotDefinition,
  texts: PivotTexts = PIVOT_TEXTS
): PivotLayout {
  const labels = definition.rows.length;
  const columnFields = definition.columns.length;
  const columns = table.columnLabels.length;
  const { rowTotals = [], columnTotals = [], grandTotal = [] } = table;
  const totalsColumn = table.rowTotals !== undefined && columnFields > 0;
  const totalsRow = table.columnTotals !== undefined && labels > 0;
  const blockWidth = columns + (totalsColumn ? 1 : 0);
  const cols = labels + table.blocks.length * blockWidth;
  const rows = 1 + columnFields + table.rowLabels.length + (totalsRow ? 1 : 0);

  const refusal = sizeRefusal(rows, cols);
  if (refusal) return { rows, cols, cells: [], styles: {}, refusal };

  const cells: RawCellValue[][] = Array.from({ length: rows }, () =>
    Array<RawCellValue>(cols).fill(null)
  );
  const valStyle = valueStyleOf(definition.valueFormat);
  const styles: Record<string, CellStyle> = {};
  const write = (
    row: number,
    col: number,
    content: RawCellValue,
    bold = false,
    isValue = false
  ): void => {
    cells[row][col] = typeof content === 'string' ? textCell(content) : content;
    const extra = isValue ? valStyle : undefined;
    if (bold || extra) {
      styles[styleKey(row, col)] = {
        ...extra,
        ...(bold ? { bold: true } : {}),
      };
    }
  };
  const blockStart = (block: number): number => labels + block * blockWidth;
  const totalAt = (block: number): number => blockStart(block) + columns;

  definition.rows.forEach((col, level) => {
    write(0, level, definition.fieldNames?.[level] ?? colIndexToLabel(col), true);
  });
  table.blocks.forEach((block, b) => write(0, blockStart(b), block.header, true));

  table.columnLabels.forEach((tuple, c) => {
    tuple.forEach((label, level) => {
      table.blocks.forEach((_, b) => write(1 + level, blockStart(b) + c, label, true));
    });
  });
  if (totalsColumn) {
    table.blocks.forEach((_, b) => write(columnFields, totalAt(b), texts.total, true));
  }

  const first = 1 + columnFields;
  table.rowLabels.forEach((tuple, r) => {
    tuple.forEach((label, level) => write(first + r, level, label));
    table.blocks.forEach((block, b) => {
      block.cells[r].forEach((value, c) => write(first + r, blockStart(b) + c, value, false, true));
      if (totalsColumn) write(first + r, totalAt(b), rowTotals[b][r], true, true);
    });
  });

  if (totalsRow) {
    const last = first + table.rowLabels.length;
    write(last, 0, texts.total, true);
    table.blocks.forEach((_, b) => {
      columnTotals[b].forEach((value, c) => write(last, blockStart(b) + c, value, true, true));
      if (totalsColumn) write(last, totalAt(b), grandTotal[b], true, true);
    });
  }

  return { rows, cols, cells, styles, refusal: null };
}
