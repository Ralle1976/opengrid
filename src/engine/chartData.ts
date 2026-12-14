import type { WorkbookEngine } from './workbookEngine';
import type { CellBounds } from '../types/grid';

export interface ChartPoint {
  label: string;
  value: number;
}

export interface ChartSeries {
  name: string;
  points: ChartPoint[];
}

export interface ChartData {
  /** The names of the categories, read from the first column of the range. */
  categories: string[];
  series: ChartSeries[];
}

/** The text of a cell as a chart label; an error or an empty cell is no label. */
function labelOf(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object' && 'value' in value) return String((value as { value: unknown }).value);
  return String(value);
}

/**
 * The data of a chart out of a range of the sheet: the first row names the series, the
 * first column names the categories, the rest holds the values. A cell that holds no
 * number counts as zero, so the series keep their length.
 */
export function readChartData(
  engine: WorkbookEngine,
  sheetIndex: number,
  range: CellBounds
): ChartData {
  const categories: string[] = [];
  const names: string[] = [];
  const columns: number[][] = [];

  for (let c = range.minCol; c <= range.maxCol; c++) {
    names.push(labelOf(engine.getEvaluatedValue(sheetIndex, range.minRow, c)));
  }
  for (let r = range.minRow + 1; r <= range.maxRow; r++) {
    categories.push(labelOf(engine.getEvaluatedValue(sheetIndex, r, range.minCol)));
  }
  for (let c = range.minCol + 1; c <= range.maxCol; c++) {
    const column: number[] = [];
    for (let r = range.minRow + 1; r <= range.maxRow; r++) {
      const value = engine.getEvaluatedValue(sheetIndex, r, c);
      column.push(typeof value === 'number' && Number.isFinite(value) ? value : 0);
    }
    columns.push(column);
  }

  return {
    categories,
    series: columns.map((points, index) => ({
      name: names[index + 1] || `Series ${index + 1}`,
      points: points.map((value, position) => ({
        label: categories[position] ?? '',
        value,
      })),
    })),
  };
}
