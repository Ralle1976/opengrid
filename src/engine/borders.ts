import { normalizeRange, styleKey } from './address';
import type { CellBorders, CellRange, SheetMeta } from '../types/grid';

/** The colour a toolbar border button draws; imported files keep their own colour per edge. */
export const DEFAULT_BORDER_COLOR = '595959';

export type BorderMode = 'all' | 'outer' | 'none';

const allEdges = (color: string): CellBorders => ({ top: color, right: color, bottom: color, left: color });

/**
 * Draws or removes the borders of a selection the way the toolbar buttons mean it: "all" gives
 * every cell four edges, "outer" draws the box around the range and leaves the inner cells
 * alone, "none" clears the edges of the selection's cells again.
 */
export function applyRangeBorders(sheet: SheetMeta, range: CellRange, mode: BorderMode): void {
  const { minRow, maxRow, minCol, maxCol } = normalizeRange(range);
  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      const key = styleKey(r, c);
      const existing = sheet.styles[key];
      if (mode === 'none') {
        if (existing?.borders) {
          sheet.styles[key] = { ...existing, borders: undefined };
        }
        continue;
      }
      const borders = existing?.borders ?? {};
      if (mode === 'all') {
        sheet.styles[key] = { ...existing, borders: allEdges(DEFAULT_BORDER_COLOR) };
        continue;
      }
      // The outer box: an edge lands only on the cells that face the range's rim.
      const next: CellBorders = { ...borders };
      if (r === minRow) next.top = DEFAULT_BORDER_COLOR;
      if (r === maxRow) next.bottom = DEFAULT_BORDER_COLOR;
      if (c === minCol) next.left = DEFAULT_BORDER_COLOR;
      if (c === maxCol) next.right = DEFAULT_BORDER_COLOR;
      sheet.styles[key] = { ...existing, borders: next };
    }
  }
}
