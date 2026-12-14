import React from 'react';
import { columnWidth, rowHeight } from '../engine/freezePanes';
import { HEADER_HEIGHT, ROW_HEADER_WIDTH } from '../engine/gridDefaults';
import type { SheetMeta } from '../types/grid';

/** How much of the viewport the frozen band covers, which a reveal has to scroll clear of. */
export interface FrozenBand {
  rows: number;
  cols: number;
  width: number;
  height: number;
}

export interface FrozenPlacement {
  style?: React.CSSProperties;
  cls: string;
}

/**
 * Works out where the frozen rows and columns of a sheet stick, and hands the grid a function
 * that pins one cell or header at a time.
 *
 * Headers and gutter cells are already sticky on their own axis, so they take only the half
 * that crosses over: a column header is pinned left, a row header is pinned top.
 */
export function useFrozenBand(
  sheet: SheetMeta,
  hiddenRows?: ReadonlySet<number>,
  hiddenCols?: ReadonlySet<number>
): {
  frozenBand: FrozenBand;
  freezeOf: (row: number, col: number, part?: 'cell' | 'colHeader' | 'rowHeader') => FrozenPlacement;
} {
  const frozenRows = sheet.frozenRows ?? 0;
  const frozenCols = sheet.frozenCols ?? 0;

  // Offsets of the pinned band, worked out once per sheet rather than once per cell.
  // A row or column that is hidden takes no room, so the ones above it sit closer;
  // the edge of the band is its last row or column that is still shown.
  const pinned = React.useMemo(() => {
    const tops: number[] = [];
    let top = HEADER_HEIGHT;
    let height = 0;
    let edgeRow = -1;
    for (let r = 0; r < frozenRows; r++) {
      tops.push(top);
      if (hiddenRows?.has(r)) continue;
      const rowSize = rowHeight(sheet, r);
      top += rowSize;
      height += rowSize;
      edgeRow = r;
    }
    return { tops, height, edgeRow };
  }, [frozenRows, hiddenRows, sheet]);
  const pinnedCols = React.useMemo(() => {
    const lefts: number[] = [];
    let left = ROW_HEADER_WIDTH;
    let shown = 0;
    let edgeCol = -1;
    for (let c = 0; c < frozenCols; c++) {
      lefts.push(left);
      if (hiddenCols?.has(c)) continue;
      left += columnWidth(sheet, c);
      shown += 1;
      edgeCol = c;
    }
    return { lefts, shown, edgeCol, width: left - ROW_HEADER_WIDTH };
  }, [sheet, frozenCols, hiddenCols]);
  const frozenBand = React.useMemo<FrozenBand>(
    () => ({
      rows: frozenRows,
      cols: frozenCols,
      width: frozenCols > 0 ? pinnedCols.width : 0,
      height: pinned.height,
    }),
    [frozenRows, frozenCols, pinnedCols, pinned]
  );

  const freezeOf = React.useCallback(
    (
      row: number,
      col: number,
      part: 'cell' | 'colHeader' | 'rowHeader' = 'cell'
    ): FrozenPlacement => {
      const inRow = part !== 'colHeader' && row < frozenRows;
      const inCol = part !== 'rowHeader' && col < frozenCols;
      if (!inRow && !inCol) return { cls: '' };

      const style: React.CSSProperties = { position: 'sticky' };
      if (inRow) style.top = pinned.tops[row];
      if (inCol) style.left = pinnedCols.lefts[col];

      const cls = [
        inRow ? 'is-frozen-row' : '',
        inCol ? 'is-frozen-col' : '',
        inRow && row === pinned.edgeRow ? 'is-freeze-edge-row' : '',
        inCol && col === pinnedCols.edgeCol ? 'is-freeze-edge-col' : '',
      ]
        .filter(Boolean)
        .join(' ');
      return { style, cls };
    },
    [frozenRows, frozenCols, pinned, pinnedCols]
  );

  return { frozenBand, freezeOf };
}
