// The fixtures the pivot-roundtrip tests share: the data of a small source table, the
// definitions and the tables a pivot brings, the two file formats as inputs, and the
// helpers to open, write, read and patch a workbook of a file.

import * as XLSX from 'xlsx';
import { afterEach } from 'vitest';
import { ORIGIN } from '../../hooks/sessionRestore';
import type { RawCellValue } from '../../types/grid';
import type { PivotDefinition } from '../../types/pivot';
import { WorkbookEngine } from '../workbookEngine';
import { buildOdsBytes, buildXlsxBytes } from './export';
import { parseWorkbookBuffer } from './workbookImport';
import { toBuffer } from './testFixtures';

// Region, Product, Amount
export const DATA: RawCellValue[][] = [
  ['Region', 'Product', 'Amount'],
  ['West', 'Apple', 10],
  ['West', 'Pear', 20],
  ['East', 'Apple', 30],
];
export const BOUNDS = { minRow: 0, maxRow: 3, minCol: 0, maxCol: 2 };

/** What a dialog hands over for a pivot over the whole data sheet, with both totals switched on. */
export function definition(sheetName = 'Data'): PivotDefinition {
  return {
    version: 1,
    source: { sheetName, bounds: BOUNDS, hasHeader: true },
    rows: [0],
    columns: [1],
    values: [{ col: 2, agg: 'sum' }],
    totals: { rows: true, columns: true },
  };
}

/** The definition the target keeps: what the dialog handed over, and the names of the header row. */
export const STORED: PivotDefinition = { ...definition(), fieldNames: ['Region', 'Product', 'Amount'] };

/** The table on its sheet, and the same table after the first amount of the source grew to 70. */
export const TABLE = [
  ['Region', 'Sum of Amount', null, null],
  [null, 'Apple', 'Pear', 'Total'],
  ['East', 30, 0, 30],
  ['West', 10, 20, 30],
  ['Total', 40, 20, 60],
];
export const REFRESHED = [...TABLE.slice(0, 3), ['West', 70, 20, 90], ['Total', 100, 20, 120]];

/** A format a workbook is written as. The sheet of the pivot is the second one. */
export interface FileFormat {
  format: 'xlsx' | 'ods';
  build: (engine: WorkbookEngine, names: string[]) => Uint8Array<ArrayBuffer>;
  file: string;
  /** The part of the package the sheet of the pivot is written to. */
  part: string;
}

export const FILES: FileFormat[] = [
  { format: 'xlsx', build: buildXlsxBytes, file: 'pivot.xlsx', part: 'xl/worksheets/sheet2.xml' },
  { format: 'ods', build: buildOdsBytes, file: 'pivot.ods', part: 'content.xml' },
];

// The extension the definition travels in on its sheet, and the one the charts travel in.
export const PIVOT_EXT = '<ext uri="{8E4F2A61-7C3D-4B9E-9A52-3F1D6C0B7E24}">';
export const CHART_EXT = '<ext uri="{5B2C9E77-1B49-4C1E-9E3B-0A7F5D2C6B10}">';

export const engines: WorkbookEngine[] = [];
export const cursor = { activeSheetIndex: 0, activeCell: ORIGIN, selection: { start: ORIGIN, end: ORIGIN } };

/** A workbook whose first sheet holds the data under the given name, and no pivot yet. */
export function opened(sheetName = 'Data'): WorkbookEngine {
  const engine = new WorkbookEngine();
  engines.push(engine);
  engine.loadSheets([{ name: sheetName, data: DATA }]);
  return engine;
}

/** A workbook with a pivot over its first sheet, written into its second sheet. */
export function withPivot(sheetName = 'Data'): WorkbookEngine {
  const engine = opened(sheetName);
  engine.pivots.insert('Pivot', definition(sheetName));
  return engine;
}

/** A workbook of the sheets a file or a saved copy hands over. */
export function loaded(sheets: ReturnType<typeof parseWorkbookBuffer>): WorkbookEngine {
  const engine = new WorkbookEngine();
  engines.push(engine);
  engine.loadSheets(sheets);
  return engine;
}

/** What the cells of a sheet hold, as the grid reads the value of them. */
export function grid(engine: WorkbookEngine, sheetIndex: number, rows: number, cols: number): unknown[][] {
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => engine.getEvaluatedValue(sheetIndex, row, col))
  );
}

/** The sheets of a file, as opening it hands them over. */
export function sheetsOf(bytes: Uint8Array, file: string): ReturnType<typeof parseWorkbookBuffer> {
  return parseWorkbookBuffer(toBuffer(bytes), file);
}

/** The paths of the parts of a package. */
export function partsOf(bytes: Uint8Array): string[] {
  const { FileIndex } = XLSX.CFB.read(bytes, { type: 'array' }) as { FileIndex: Array<{ name: string }> };
  return FileIndex.map((entry) => entry.name);
}

afterEach(() => {
  engines.splice(0).forEach((engine) => engine.destroy());
});

