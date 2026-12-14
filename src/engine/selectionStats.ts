import type { CellRange, SelectionSeriesPoint, SelectionStats } from '../types/grid';
import { colIndexToLabel, normalizeRange } from './address';
import type { WorkbookEngine } from './workbookEngine';

export function computeSelectionStats(
  engine: WorkbookEngine,
  sheetIndex: number,
  range: CellRange
): SelectionStats {
  const { minRow, maxRow, minCol, maxCol } = normalizeRange(range);
  let count = 0;
  let numericCount = 0;
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;

  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      const val = engine.getEvaluatedValue(sheetIndex, r, c);
      if (val !== null && val !== undefined && val !== '') {
        count++;
        if (typeof val === 'number' && Number.isFinite(val)) {
          numericCount++;
          sum += val;
          if (val < min) min = val;
          if (val > max) max = val;
        }
      }
    }
  }

  return {
    count,
    numericCount,
    sum,
    avg: numericCount > 0 ? sum / numericCount : 0,
    min: numericCount > 0 ? min : 0,
    max: numericCount > 0 ? max : 0,
  };
}

export function extractSelectionSeries(
  engine: WorkbookEngine,
  sheetIndex: number,
  range: CellRange
): SelectionSeriesPoint[] {
  const { minRow, maxRow, minCol, maxCol } = normalizeRange(range);
  const points: SelectionSeriesPoint[] = [];

  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      const val = engine.getEvaluatedValue(sheetIndex, r, c);
      if (typeof val === 'number' && Number.isFinite(val)) {
        const address = `${colIndexToLabel(c)}${r + 1}`;
        let label = address;
        if (minCol > 0) {
          const rowLabel = engine.getEvaluatedValue(sheetIndex, r, 0);
          if (typeof rowLabel === 'string' && rowLabel.trim() !== '') {
            label = rowLabel.trim();
          }
        }
        points.push({ label, value: val, address });
      }
    }
  }
  return points;
}
