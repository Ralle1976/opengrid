import React from 'react';
import { GridContextMenu, type MenuTarget } from './GridContextMenu';
import type { GridCellExtras } from './gridExtras';

interface GridMenuHostProps {
  /** The menu that is open, or nothing when no menu is open. */
  menu: { target: MenuTarget; anchor: { left: number; top: number } } | null;
  /** The notes, links and lists of the cells, which the menu over a cell works on. */
  cells?: GridCellExtras;
  onCopy: (target: MenuTarget) => void;
  onCut: (target: MenuTarget) => void;
  onPaste: (target: MenuTarget) => void;
  onClear: (target: MenuTarget) => void;
  onInsertRow: (row: number) => void;
  onDeleteRow: (row: number) => void;
  onInsertColumn: (col: number) => void;
  onDeleteColumn: (col: number) => void;
  /** Hides the rows the menu was opened over; the grid widens it to the selection. */
  onHideRows: (from: number, to: number) => void;
  /** Shows the rows hidden beside the head the menu was opened over. */
  onUnhideRows: (beside: number) => void;
  /** Hides the columns the menu was opened over. */
  onHideCols: (from: number, to: number) => void;
  /** Shows the columns hidden beside the head the menu was opened over. */
  onUnhideCols: (beside: number) => void;
  /** Whether the sheet holds rows hidden by hand. */
  canUnhideRows: boolean;
  /** Whether the sheet holds columns hidden by hand. */
  canUnhideCols: boolean;
  onSort: (row: number, col: number) => void;
  /** Opens the paste special; without a copy of the grid there is nothing to choose from. */
  onOpenPasteSpecial: () => void;
  canPasteSpecial: boolean;
  onClose: () => void;
}

/**
 * The menu of a right click over the grid. It stands where the click happened and
 * closes itself when the work is done.
 */
export const GridMenuHost: React.FC<GridMenuHostProps> = ({
  menu,
  cells,
  onCopy,
  onCut,
  onPaste,
  onClear,
  onInsertRow,
  onDeleteRow,
  onInsertColumn,
  onDeleteColumn,
  onHideRows,
  onUnhideRows,
  onHideCols,
  onUnhideCols,
  canUnhideRows,
  canUnhideCols,
  onSort,
  onOpenPasteSpecial,
  canPasteSpecial,
  onClose,
}) => {
  if (!menu) return null;
  const { target } = menu;
  return (
    <GridContextMenu
      target={target}
      anchor={menu.anchor}
      cells={cells}
      onCopy={() => onCopy(target)}
      onCut={() => onCut(target)}
      onPaste={() => onPaste(target)}
      onClear={() => onClear(target)}
      onInsertRow={onInsertRow}
      onDeleteRow={onDeleteRow}
      onInsertColumn={onInsertColumn}
      onDeleteColumn={onDeleteColumn}
      onHideRows={onHideRows}
      onUnhideRows={onUnhideRows}
      onHideCols={onHideCols}
      onUnhideCols={onUnhideCols}
      canUnhideRows={canUnhideRows}
      canUnhideCols={canUnhideCols}
      onSort={onSort}
      onOpenPasteSpecial={onOpenPasteSpecial}
      canPasteSpecial={canPasteSpecial}
      onClose={onClose}
    />
  );
};
