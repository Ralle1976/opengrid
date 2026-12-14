import { useState } from 'react';
import { normalizeRange } from '../engine/address';
import type { CellRange, SheetMeta } from '../types/grid';
import type { MenuTarget } from './GridContextMenu';

interface UseContextMenuOptions {
  sheet: SheetMeta;
  /** The selection the menu stands for when the right click lands inside it. */
  selection: CellRange;
  /** The menu works on the range the right click stands for. */
  onCopy: (range: CellRange) => void;
  onCut: (range: CellRange) => void;
  onPaste: (range: CellRange) => void;
  onClear: (range: CellRange) => void;
  onInsertRow: (row: number) => void;
  onDeleteRow: (row: number) => void;
  onInsertColumn: (col: number) => void;
  onDeleteColumn: (col: number) => void;
}

/**
 * The menu of a right click: over a cell, over the head of a row or over the head of
 * a column. The menu hangs where the click happened.
 */
export function useContextMenu(options: UseContextMenuOptions) {
  const { sheet, selection } = options;
  const [contextMenu, setContextMenu] = useState<{
    target: MenuTarget;
    anchor: { left: number; top: number };
  } | null>(null);

  /** The range a right click stands for: the selection it lands in, the cell, its row or its column. */
  const rangeOf = (target: MenuTarget): CellRange => {
    if (target.kind === 'cell') {
      const block = normalizeRange(selection);
      const inside =
        target.row >= block.minRow &&
        target.row <= block.maxRow &&
        target.col >= block.minCol &&
        target.col <= block.maxCol;
      if (inside) {
        return {
          start: { row: block.minRow, col: block.minCol },
          end: { row: block.maxRow, col: block.maxCol },
        };
      }
      return {
        start: { row: target.row, col: target.col },
        end: { row: target.row, col: target.col },
      };
    }
    if (target.kind === 'row') {
      return {
        start: { row: target.row, col: 0 },
        end: { row: target.row, col: sheet.cols - 1 },
      };
    }
    return {
      start: { row: 0, col: target.col },
      end: { row: sheet.rows - 1, col: target.col },
    };
  };

  const openContextMenu = (event: React.MouseEvent, target: MenuTarget) => {
    event.preventDefault();
    setContextMenu({ target, anchor: { left: event.clientX, top: event.clientY } });
  };

  return {
    contextMenu,
    rangeOf,
    openContextMenu,
    closeContextMenu: () => setContextMenu(null),
    copy: (target: MenuTarget) => options.onCopy(rangeOf(target)),
    cut: (target: MenuTarget) => options.onCut(rangeOf(target)),
    paste: (target: MenuTarget) => options.onPaste(rangeOf(target)),
    clear: (target: MenuTarget) => options.onClear(rangeOf(target)),
  };
}
