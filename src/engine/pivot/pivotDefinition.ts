import type { PivotAggregation, PivotValueField } from '../../extensions/pivot';
import type { PivotDefinition, PivotValueFormat } from '../../types/pivot';
import { MAX_COLUMNS, MAX_ROWS } from '../limits';

const AGGREGATIONS: readonly PivotAggregation[] = ['sum', 'count', 'average', 'min', 'max'];
const VALUE_FORMATS: readonly PivotValueFormat[] = [
  'auto',
  'integer',
  'decimal2',
  'currencyEur',
  'currencyUsd',
  'percent',
];

/** A definition that shares nothing with the original: the history keeps a copy of what a sheet held. */
export function copyPivot(definition: PivotDefinition): PivotDefinition;
export function copyPivot(definition: PivotDefinition | undefined): PivotDefinition | undefined;
export function copyPivot(definition: PivotDefinition | undefined): PivotDefinition | undefined {
  if (!definition) return undefined;
  return {
    ...definition,
    source: { ...definition.source, bounds: { ...definition.source.bounds } },
    rows: [...definition.rows],
    columns: [...definition.columns],
    values: definition.values.map((field) => ({ ...field })),
    totals: { ...definition.totals },
    ...(definition.fieldNames ? { fieldNames: [...definition.fieldNames] } : {}),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIndex(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/** A list of columns, or null when it is not one. */
function columnsOf(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const list: unknown[] = value;
  if (!list.every((col) => isIndex(col) && col < MAX_COLUMNS)) return null;
  return list as number[];
}

function valuesOf(value: unknown): PivotValueField[] | null {
  if (!Array.isArray(value)) return null;
  const fields: unknown[] = value;
  const values: PivotValueField[] = [];
  for (const field of fields) {
    // A value field names a column of a sheet, exactly as a row or column field does.
    if (
      !isRecord(field) ||
      !isIndex(field.col) ||
      field.col >= MAX_COLUMNS ||
      !AGGREGATIONS.includes(field.agg as PivotAggregation)
    ) {
      return null;
    }
    values.push({ col: field.col, agg: field.agg as PivotAggregation });
  }
  return values;
}

/**
 * The definition as a file or a saved session hands it over, or undefined when it is not one
 * a refresh could read: every part is checked, because nothing here was written by the grid.
 * `renames` maps the name a source sheet had to the one it got on the way into the workbook.
 */
export function sanitizePivot(
  input: unknown,
  renames: ReadonlyMap<string, string> = new Map()
): PivotDefinition | undefined {
  if (!isRecord(input) || input.version !== 1) return undefined;
  const { source } = input;
  if (!isRecord(source) || typeof source.sheetName !== 'string' || !source.sheetName) return undefined;
  const raw = source.bounds;
  if (
    !isRecord(raw) ||
    !isIndex(raw.minRow) ||
    !isIndex(raw.maxRow) ||
    !isIndex(raw.minCol) ||
    !isIndex(raw.maxCol) ||
    raw.maxRow >= MAX_ROWS ||
    raw.maxCol >= MAX_COLUMNS ||
    raw.minRow > raw.maxRow ||
    raw.minCol > raw.maxCol
  ) {
    return undefined;
  }
  const rows = columnsOf(input.rows);
  const columns = columnsOf(input.columns);
  const values = valuesOf(input.values);
  // What a dialog would refuse is not kept as a pivot: a refresh could only refuse it as well.
  if (!rows || !columns || !values || values.length === 0 || columns.length > 1) return undefined;
  if (rows.length + columns.length === 0) return undefined;

  const totals = isRecord(input.totals) ? input.totals : {};
  const rawFormat = input.valueFormat;
  const valueFormat =
    typeof rawFormat === 'string' &&
    rawFormat !== 'auto' &&
    VALUE_FORMATS.includes(rawFormat as PivotValueFormat)
      ? (rawFormat as PivotValueFormat)
      : undefined;
  // The names are taken over only as a whole set: a name that is missing would be compared
  // to a header cell as "undefined".
  const fieldNames =
    Array.isArray(input.fieldNames) &&
    input.fieldNames.length === rows.length + columns.length + values.length &&
    input.fieldNames.every((name) => typeof name === 'string')
      ? (input.fieldNames as string[])
      : undefined;
  return {
    version: 1,
    source: {
      sheetName: renames.get(source.sheetName) ?? source.sheetName,
      bounds: {
        minRow: raw.minRow,
        maxRow: raw.maxRow,
        minCol: raw.minCol,
        maxCol: raw.maxCol,
      },
      hasHeader: source.hasHeader === true,
    },
    rows,
    columns,
    values,
    totals: { rows: totals.rows === true, columns: totals.columns === true },
    ...(valueFormat ? { valueFormat } : {}),
    ...(fieldNames ? { fieldNames: [...fieldNames] } : {}),
  };
}
