import { colIndexToLabel } from '../address';
import type { PivotAggregation, PivotTable } from '../../extensions/pivot';
import type { RawCellValue } from '../../types/grid';
import type { PivotDefinition, PivotTexts } from '../../types/pivot';
import { compareForSort } from '../sortOrder';
import { fieldNameOf, isBlank, keyOf, labelOf } from './pivotKeys';

const AGGREGATION_NAMES: Record<PivotAggregation, string> = {
  sum: 'Sum',
  count: 'Count',
  average: 'Average',
  min: 'Min',
  max: 'Max',
};

/** The engine's own words, which are English. The interface hands over the words of its language. */
export const PIVOT_TEXTS: PivotTexts = {
  aggregateOf: (aggregation, field) => `${AGGREGATION_NAMES[aggregation]} of ${field}`,
  empty: '(empty)',
  total: 'Total',
};

// What a group has collected. `filled` counts every value the source holds in the group and
// `numbers` only those a sum can read: a count is an answer without a number, while an
// average, a minimum and a maximum are not, and a 0 in their place would claim otherwise.
interface Tally {
  filled: number;
  numbers: number;
  sum: number;
  min: number;
  max: number;
}

/** The groups of one value field, by the key of their row labels, then of their column labels. */
interface Block {
  cells: Map<string, Map<string, Tally>>;
  rowTotals: Map<string, Tally>;
  columnTotals: Map<string, Tally>;
  grand: Tally;
}

function newTally(): Tally {
  return { filled: 0, numbers: 0, sum: 0, min: Infinity, max: -Infinity };
}

/** The tally of a group, made when the group is reached for the first time. */
function tallyIn(groups: Map<string, Tally>, key: string): Tally {
  let tally = groups.get(key);
  if (!tally) {
    tally = newTally();
    groups.set(key, tally);
  }
  return tally;
}

function add(tally: Tally, value: RawCellValue | undefined): void {
  if (isBlank(value)) return;
  tally.filled += 1;
  if (typeof value === 'number' && Number.isFinite(value)) {
    tally.numbers += 1;
    tally.sum += value;
    if (value < tally.min) tally.min = value;
    if (value > tally.max) tally.max = value;
  }
}

/**
 * What an aggregation says about a group. A group that was never reached sums and counts to
 * 0, and so does a group that holds no number; the other aggregations have no answer there.
 */
function aggregate(tally: Tally | undefined, aggregation: PivotAggregation): number | null {
  if (!tally || (aggregation !== 'sum' && aggregation !== 'count' && tally.numbers === 0)) {
    return aggregation === 'sum' || aggregation === 'count' ? 0 : null;
  }
  switch (aggregation) {
    case 'sum':
      return tally.sum;
    case 'count':
      return tally.filled;
    case 'average':
      return tally.sum / tally.numbers;
    case 'min':
      return tally.min;
    default:
      return tally.max;
  }
}

function cellsOf(line: RawCellValue[] | undefined, columns: readonly number[], offset: number): (RawCellValue | undefined)[] {
  return columns.map((col) => line?.[col - offset]);
}

/**
 * Notes, for every field of a tuple, the label the row spelled and the first value that
 * spelled it: the table orders a label by that value, the way the sort feature orders the column.
 */
function remember(
  cells: readonly (RawCellValue | undefined)[],
  seen: ReadonlyArray<Map<string, RawCellValue | null>>,
  empty: string
): void {
  seen.forEach((labels, level) => {
    const label = labelOf(cells[level]) ?? empty;
    if (!labels.has(label)) labels.set(label, cells[level] ?? null);
  });
}

/**
 * The keys of the tuples that were seen, in the order of the table. Each field stands in the
 * order the sort feature gives its column, and a tuple follows its fields from the outermost;
 * tuples that tie keep the order the source gave them.
 */
function ordered(
  tuples: ReadonlyMap<string, readonly (string | null)[]>,
  seen: ReadonlyArray<ReadonlyMap<string, RawCellValue | null>>,
  empty: string
): string[] {
  const ranks = seen.map((labels) => {
    const spelled = [...labels.entries()].sort((a, b) => compareForSort(a[1], b[1], 'asc'));
    return new Map(spelled.map(([label], place): [string, number] => [label, place]));
  });
  const placeOf = (level: number, label: string | null): number => ranks[level].get(label ?? empty) ?? 0;
  return [...tuples.keys()].sort((one, other) => {
    const first = tuples.get(one) ?? [];
    const second = tuples.get(other) ?? [];
    for (let level = 0; level < ranks.length; level++) {
      const order = placeOf(level, first[level]) - placeOf(level, second[level]);
      if (order !== 0) return order;
    }
    return 0;
  });
}

function labelsOf(
  tuples: ReadonlyMap<string, readonly (string | null)[]>,
  keys: readonly string[],
  empty: string
): string[][] {
  return keys.map((key) => (tuples.get(key) ?? []).map((label) => label ?? empty));
}

/**
 * Builds the table from the cells inside the bounds of the source: the first row of
 * `matrix` is the row `minRow` of the sheet and its first column the column `minCol`, so
 * the header row comes first when it names the fields. The source is walked once: a row
 * hands over every cell the pivot names exactly once, and the totals are collected in the
 * same pass as the groups.
 */
export function buildPivot(
  matrix: RawCellValue[][],
  definition: PivotDefinition,
  texts: PivotTexts = PIVOT_TEXTS
): PivotTable {
  const { minCol } = definition.source.bounds;
  const hasHeader = definition.source.hasHeader;
  const { rows: rowFields, columns: columnFields, values } = definition;
  // The totals column totals a row over its columns, so it needs a column field; the totals
  // row totals a column over its rows, so it needs a row field.
  const withRowTotals = definition.totals.columns && columnFields.length > 0;
  const withColumnTotals = definition.totals.rows && rowFields.length > 0;
  const blocks: Block[] = values.map(() => ({
    cells: new Map(),
    rowTotals: new Map(),
    columnTotals: new Map(),
    grand: newTally(),
  }));
  const rowTuples = new Map<string, (string | null)[]>();
  const columnTuples = new Map<string, (string | null)[]>();
  const rowLabelsSeen = rowFields.map(() => new Map<string, RawCellValue | null>());
  const columnLabelsSeen = columnFields.map(() => new Map<string, RawCellValue | null>());

  for (let row = hasHeader ? 1 : 0; row < matrix.length; row++) {
    const line = matrix[row];
    const rowCells = cellsOf(line, rowFields, minCol);
    const columnCells = cellsOf(line, columnFields, minCol);
    const valueCells = values.map((field) => line?.[field.col - minCol]);
    // A row that holds nothing the pivot reads makes no group.
    if (rowCells.every(isBlank) && columnCells.every(isBlank) && valueCells.every(isBlank)) continue;

    const rowParts = rowCells.map(labelOf);
    const columnParts = columnCells.map(labelOf);
    const rowKey = keyOf(rowParts);
    const columnKey = keyOf(columnParts);
    if (!rowTuples.has(rowKey)) {
      rowTuples.set(rowKey, rowParts);
      remember(rowCells, rowLabelsSeen, texts.empty);
    }
    if (!columnTuples.has(columnKey)) {
      columnTuples.set(columnKey, columnParts);
      remember(columnCells, columnLabelsSeen, texts.empty);
    }
    values.forEach((_, b) => {
      const value = valueCells[b];
      if (isBlank(value)) return;
      const block = blocks[b];
      let groups = block.cells.get(rowKey);
      if (!groups) {
        groups = new Map();
        block.cells.set(rowKey, groups);
      }
      add(tallyIn(groups, columnKey), value);
      if (withRowTotals) add(tallyIn(block.rowTotals, rowKey), value);
      if (withColumnTotals) add(tallyIn(block.columnTotals, columnKey), value);
      if (withRowTotals || withColumnTotals) add(block.grand, value);
    });
  }

  // Without a field of an edge every row of the table shares one empty tuple; a source that
  // held nothing leaves one for the table to stand on.
  if (rowTuples.size === 0) rowTuples.set(keyOf([]), []);
  if (columnTuples.size === 0) columnTuples.set(keyOf([]), []);
  const rowKeys = ordered(rowTuples, rowLabelsSeen, texts.empty);
  const columnKeys = ordered(columnTuples, columnLabelsSeen, texts.empty);

  const nameOf = (col: number): string =>
    hasHeader ? fieldNameOf(matrix[0]?.[col - minCol], col) : colIndexToLabel(col);
  const table: PivotTable = {
    rowLabels: labelsOf(rowTuples, rowKeys, texts.empty),
    columnLabels: labelsOf(columnTuples, columnKeys, texts.empty),
    blocks: values.map((field, b) => ({
      header: texts.aggregateOf(field.agg, nameOf(field.col)),
      cells: rowKeys.map((rowKey) => {
        const groups = blocks[b].cells.get(rowKey);
        return columnKeys.map((columnKey) => aggregate(groups?.get(columnKey), field.agg));
      }),
    })),
    cells: [],
  };
  if (withRowTotals) {
    table.rowTotals = blocks.map((block, b) =>
      rowKeys.map((rowKey) => aggregate(block.rowTotals.get(rowKey), values[b].agg))
    );
  }
  if (withColumnTotals) {
    table.columnTotals = blocks.map((block, b) =>
      columnKeys.map((columnKey) => aggregate(block.columnTotals.get(columnKey), values[b].agg))
    );
  }
  if (withRowTotals || withColumnTotals) {
    table.grandTotal = blocks.map((block, b) => aggregate(block.grand, values[b].agg));
  }
  table.blocks.forEach((block) =>
    block.cells.forEach((line, r) =>
      line.forEach((value, c) =>
        table.cells.push({
          rowLabels: table.rowLabels[r],
          columnLabels: table.columnLabels[c],
          value,
        })
      )
    )
  );
  return table;
}
