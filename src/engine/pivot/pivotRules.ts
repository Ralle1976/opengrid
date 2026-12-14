import type { PivotDefinition, PivotRefusal, PivotRefusalCode } from '../../types/pivot';
import type { RawCellValue } from '../../types/grid';
import { colIndexToLabel } from '../address';
import { MAX_SHEETS, sheetSizeProblem } from '../limits';
import { validateSheetName } from '../sheetNames';
import { fieldNameOf, isBlank } from './pivotKeys';

/** A refusal of a pivot, thrown by an operation that was asked to build one all the same. */
export class PivotRefusalError extends Error {
  constructor(readonly refusal: PivotRefusal) {
    super(refusal.message);
    this.name = 'PivotRefusalError';
  }
}

function refusal(code: PivotRefusalCode, message: string): PivotRefusal {
  return { code, message };
}

/** The columns the pivot reads: the row fields, then the column fields, then the value fields. */
function usedColumns(definition: PivotDefinition): number[] {
  return [...definition.rows, ...definition.columns, ...definition.values.map((field) => field.col)];
}

/**
 * The names the header row gives the fields the pivot reads, in the order of `usedColumns`;
 * a field whose header cell holds nothing is named after its column. Absent without a header row.
 */
export function fieldNamesOf(
  cells: RawCellValue[][],
  definition: PivotDefinition
): string[] | undefined {
  if (!definition.source.hasHeader) return undefined;
  const { minCol } = definition.source.bounds;
  return usedColumns(definition).map((col) => fieldNameOf(cells[0]?.[col - minCol], col));
}

/** Why a table of this size has no room on a sheet, or null when it fits. */
export function sizeRefusal(rows: number, cols: number): PivotRefusal | null {
  const problem = sheetSizeProblem('The pivot', rows, cols);
  return problem ? refusal('too-large', problem) : null;
}

/**
 * Why the source is larger than a sheet can be, or null when it fits. Decided on the bounds
 * alone, so a definition that did not come from the grid is stopped before a cell is read.
 */
export function sourceSizeRefusal(definition: PivotDefinition): PivotRefusal | null {
  const { minRow, maxRow, minCol, maxCol } = definition.source.bounds;
  const problem = sheetSizeProblem('The source of the pivot', maxRow - minRow + 1, maxCol - minCol + 1);
  return problem ? refusal('too-large', problem) : null;
}

/** Why the source sheet cannot be read: it is gone. */
export function sourceMissing(sheetName: string): PivotRefusal {
  return refusal('source-missing', `The source sheet "${sheetName}" no longer exists.`);
}

/**
 * Why no pivot can be built from these cells, or null when one can. Decides on plain data:
 * `cells` holds the source inside its bounds, the header row first when it names the fields,
 * or is null when the workbook has no sheet of that name any more. Nothing is read outside
 * the cells, and nothing is written: the first reason wins.
 */
export function pivotRefusal(
  cells: RawCellValue[][] | null,
  definition: PivotDefinition
): PivotRefusal | null {
  const { hasHeader } = definition.source;
  if (!cells) return sourceMissing(definition.source.sheetName);

  // A pivot needs two cells: a label and a value. With a header row the data starts below it.
  let named = 0;
  let filled = 0;
  cells.forEach((line, row) => {
    for (const cell of line) {
      if (isBlank(cell)) continue;
      if (hasHeader && row === 0) named += 1;
      else filled += 1;
    }
  });
  if (named + filled === 0) return refusal('empty-source', 'The source is empty.');
  // A header that names nothing is one reason; a source that holds nothing at all is the plainer one.
  if (hasHeader && named === 0) {
    return refusal(
      'header-unnamed',
      'The first row of the source names no field. Turn the header switch off, or name the fields in the first row.'
    );
  }
  if (named + filled < 2) return refusal('empty-source', 'The source holds fewer than two cells.');
  if (filled === 0) {
    return refusal('empty-source', 'The source holds no data below its header row.');
  }

  if (definition.rows.length === 0 && definition.columns.length === 0) {
    return refusal('no-fields', 'Choose at least one row field or column field.');
  }
  // A pivot without a value field is refused before one with two column fields: without
  // a value there is nothing any number of column fields could answer for.
  if (definition.values.length === 0) {
    return refusal('no-value', 'Choose at least one value field.');
  }
  if (definition.columns.length > 1) {
    return refusal('two-columns', 'Two column fields are not supported yet.');
  }
  const { minCol, maxCol } = definition.source.bounds;
  const outside = usedColumns(definition).find((col) => col < minCol || col > maxCol);
  if (outside !== undefined) {
    return refusal('field-outside', `Column ${colIndexToLabel(outside)} is not inside the source.`);
  }
  if (hasHeader && definition.fieldNames) {
    const names = fieldNamesOf(cells, definition) ?? [];
    const changed = definition.fieldNames.findIndex((name, index) => names[index] !== name);
    if (changed !== -1) {
      const col = usedColumns(definition)[changed];
      return refusal(
        'header-changed',
        `The header of the source no longer matches the pivot: column ${colIndexToLabel(col)} reads "${names[changed]}" instead of "${definition.fieldNames[changed]}".`
      );
    }
  }
  return null;
}

/** Why the pivot cannot get a sheet of its own: the workbook holds as many as it can. */
export function workbookFullRefusal(): PivotRefusal {
  return refusal(
    'workbook-full',
    `The workbook already has ${MAX_SHEETS} sheets, which is the most it can hold. Take a sheet away first.`
  );
}

/** Why a new sheet of this name cannot be made for a pivot, or null when it can. */
export function targetRefusal(target: string, sheetNames: string[]): PivotRefusal | null {
  const problem = validateSheetName(target, sheetNames, -1);
  if (!problem) return null;
  if (problem.code === 'taken') {
    return refusal('target-taken', `A sheet named "${target.trim()}" already exists. Choose another name for the pivot.`);
  }
  return refusal('target-name', `"${target.trim()}" is not a name a sheet can have.`);
}
