import React, { useEffect, useState, type RefObject } from 'react';
import { anchorOf, blockRangeOf } from './mergeLayout';
import type { CellAddress, CellRange, SheetMeta } from '../types/grid';

interface GridGestureOptions {
  sheet: SheetMeta;
  activeCell: CellAddress;
  editingCell: CellAddress | null;
  /** The bounds of the selection, which a hide over the heads widens to. */
  bounds: { minRow: number; maxRow: number; minCol: number; maxCol: number };
  onSelect: (active: CellAddress, range: CellRange) => void;
  onCommitEdit: () => void;
  onHideRows: (from: number, to: number) => void;
  onHideCols: (from: number, to: number) => void;
  /** Where the focus of the keyboard goes back to after a gesture. */
  viewportRef: RefObject<HTMLDivElement | null>;
  /** The fill hover builds the preview band; the selection drag keeps working beside it. */
  fillHover: (addr: CellAddress) => boolean;
}

/**
 * The gestures of the grid body: the drag that grows a selection, the click on a head
 * that takes a whole row, column or sheet, and the hide that widens to the selection.
 */
export function useGridGestures(options: GridGestureOptions) {
  const {
    sheet,
    activeCell,
    editingCell,
    bounds,
    onSelect,
    onCommitEdit,
    onHideRows,
    onHideCols,
    viewportRef,
    fillHover,
  } = options;
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const handleMouseUp = () => setIsDragging(false);
    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, []);

  const handleCellMouseDown = (e: React.MouseEvent, addr: CellAddress) => {
    const isEditingThis =
      editingCell !== null && editingCell.row === addr.row && editingCell.col === addr.col;
    if (isEditingThis) return;
    if (editingCell) onCommitEdit();
    if (e.shiftKey) {
      onSelect(activeCell, { start: activeCell, end: blockRangeOf(sheet, addr).end });
    } else {
      setIsDragging(true);
      onSelect(anchorOf(sheet, addr), blockRangeOf(sheet, addr));
    }
    viewportRef.current?.focus();
  };

  /** A click on the head of a column selects the whole column. */
  const selectColumn = (col: number) => {
    onSelect({ row: 0, col }, { start: { row: 0, col }, end: { row: sheet.rows - 1, col } });
    viewportRef.current?.focus();
  };

  /** A click on the head of a row selects the whole row. */
  const selectRow = (row: number) => {
    onSelect({ row, col: 0 }, { start: { row, col: 0 }, end: { row, col: sheet.cols - 1 } });
    viewportRef.current?.focus();
  };

  /** A click on the corner header selects the entire sheet. */
  const selectAllCells = () => {
    onSelect(
      { row: 0, col: 0 },
      { start: { row: 0, col: 0 }, end: { row: sheet.rows - 1, col: sheet.cols - 1 } }
    );
    viewportRef.current?.focus();
  };

  const handleCellMouseEnter = (addr: CellAddress) => {
    // The fill hover builds the preview band; the selection drag keeps working beside it.
    if (fillHover(addr)) return;
    if (isDragging) {
      onSelect(activeCell, { start: activeCell, end: blockRangeOf(sheet, addr).end });
    }
  };

  /** A hide over a head inside a multi-row selection takes the whole selection along. */
  const hideRowsAt = (from: number, to: number) => {
    if (from >= bounds.minRow && to <= bounds.maxRow && bounds.maxRow > bounds.minRow) {
      onHideRows(bounds.minRow, bounds.maxRow);
    } else {
      onHideRows(from, to);
    }
  };

  /** The same widening for the columns of a selection. */
  const hideColsAt = (from: number, to: number) => {
    if (from >= bounds.minCol && to <= bounds.maxCol && bounds.maxCol > bounds.minCol) {
      onHideCols(bounds.minCol, bounds.maxCol);
    } else {
      onHideCols(from, to);
    }
  };

  return {
    handleCellMouseDown,
    handleCellMouseEnter,
    selectColumn,
    selectRow,
    selectAllCells,
    hideRowsAt,
    hideColsAt,
  };
}
