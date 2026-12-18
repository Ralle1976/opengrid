import type React from 'react';
import { stepVisibleRow } from '../engine/autofilter';
import { normalizeRange } from '../engine/address';
import { currentRegion, edgeOfBlock } from '../engine/blockEdge';
import { coveringRect } from '../engine/merges';
import { readClipboardText } from '../core/systemClipboard';
import type { CellAddress, CellRange, SheetMeta } from '../types/grid';
import type { GridCellExtras } from './gridExtras';

interface GridKeyboardContext {
  sheet: SheetMeta;
  activeCell: CellAddress;
  selection: CellRange;
  editingCell: CellAddress | null;
  /** The rows the filter and the manual hiding keep out of sight; the cursor steps over them. */
  hiddenRows: ReadonlySet<number>;
  /** The columns hidden by hand; the cursor steps over them the same way. */
  hiddenCols: ReadonlySet<number>;
  /** Whether a cell holds something, which is what a Ctrl+Arrow walk follows. */
  cellFilled: (row: number, col: number) => boolean;
  onSelect: (active: CellAddress, range: CellRange) => void;
  onStartEdit: (addr: CellAddress, initialValue?: string) => void;
  onClearRange: (range: CellRange) => void;
  onCopy: () => string;
  onCut: () => string;
  onPaste: (text?: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  /** Excel's fill shortcuts: the top row / left column of the selection extends over the rest. */
  onFillDown: () => void;
  onFillRight: () => void;
  /** Takes a standing message off the screen; Escape is how a refusal is dismissed. */
  onDismissNotice: () => void;
  /** Takes the marching outline of a standing cut off its source; Escape calls it. */
  onCancelCut?: () => void;
  /** The notes, links and lists of the cells; the keys reach them through it. */
  cells?: GridCellExtras;
}

export function handleGridViewportKeyDown(
  e: React.KeyboardEvent<HTMLDivElement>,
  ctx: GridKeyboardContext
): void {
  if (ctx.editingCell) return;

  const clampAddr = (r: number, c: number): CellAddress => ({
    row: Math.max(0, Math.min(ctx.sheet.rows - 1, r)),
    col: Math.max(0, Math.min(ctx.sheet.cols - 1, c)),
  });

  // A merged block moves as one: entering it selects the whole block, leaving it steps
  // past its far edge — like Excel, where the cursor never rests on a covered cell.
  // A move steps over the rows and the columns that are hidden.
  const stepFrom = (addr: CellAddress, dr: number, dc: number): CellAddress => {
    const rect = coveringRect(ctx.sheet.merges, addr.row, addr.col);
    const base = rect
      ? {
          row: dr > 0 ? rect.maxRow : dr < 0 ? rect.minRow : addr.row,
          col: dc > 0 ? rect.maxCol : dc < 0 ? rect.minCol : addr.col,
        }
      : addr;
    return clampAddr(
      stepVisibleRow(base.row, dr, ctx.sheet.rows - 1, ctx.hiddenRows),
      stepVisibleRow(base.col, dc, ctx.sheet.cols - 1, ctx.hiddenCols)
    );
  };
  const selectCell = (addr: CellAddress): void => {
    // A jump that ends on a hidden row or column lands on the next one above or before it.
    const row = ctx.hiddenRows.has(addr.row)
      ? stepVisibleRow(addr.row, -1, ctx.sheet.rows - 1, ctx.hiddenRows)
      : addr.row;
    const col = ctx.hiddenCols.has(addr.col)
      ? stepVisibleRow(addr.col, -1, ctx.sheet.cols - 1, ctx.hiddenCols)
      : addr.col;
    const cell = row === addr.row && col === addr.col ? addr : { row, col };
    const rect = coveringRect(ctx.sheet.merges, cell.row, cell.col);
    if (!rect) {
      ctx.onSelect(cell, { start: cell, end: cell });
      return;
    }
    const active = { row: rect.minRow, col: rect.minCol };
    ctx.onSelect(active, { start: active, end: { row: rect.maxRow, col: rect.maxCol } });
  };

  const isMod = e.ctrlKey || e.metaKey;
  const keyLower = e.key.toLowerCase();

  if (isMod && keyLower === 'z') {
    e.preventDefault();
    if (e.shiftKey) ctx.onRedo();
    else ctx.onUndo();
    return;
  }
  if (isMod && keyLower === 'y') {
    e.preventDefault();
    ctx.onRedo();
    return;
  }
  if (isMod && !e.shiftKey && keyLower === 'c') {
    e.preventDefault();
    ctx.onCopy();
    return;
  }
  if (isMod && !e.shiftKey && keyLower === 'x') {
    e.preventDefault();
    ctx.onCut();
    return;
  }
  // `Ctrl+Alt+V` opens the paste special; the plain paste is the chord without the Alt.
  if (isMod && !e.shiftKey && !e.altKey && keyLower === 'v') {
    e.preventDefault();
    readClipboardText(ctx.onPaste);
    return;
  }

  if (isMod && !e.shiftKey && keyLower === 'd') {
    e.preventDefault();
    ctx.onFillDown();
    return;
  }
  if (isMod && !e.shiftKey && keyLower === 'r') {
    e.preventDefault();
    ctx.onFillRight();
    return;
  }

  if (isMod && !e.shiftKey && keyLower === 'a') {
    e.preventDefault();
    const size = { rows: ctx.sheet.rows, cols: ctx.sheet.cols };
    const block = currentRegion(ctx.activeCell, size, ctx.cellFilled);
    const shown = normalizeRange(ctx.selection);
    // The block is already taken, so this press takes the whole sheet.
    const whole = { minRow: 0, maxRow: size.rows - 1, minCol: 0, maxCol: size.cols - 1 };
    const taken =
      shown.minRow === block.minRow &&
      shown.maxRow === block.maxRow &&
      shown.minCol === block.minCol &&
      shown.maxCol === block.maxCol;
    const target = taken ? whole : block;
    ctx.onSelect(ctx.activeCell, {
      start: { row: target.minRow, col: target.minCol },
      end: { row: target.maxRow, col: target.maxCol },
    });
    return;
  }

  if (e.key === 'Escape') {
    e.preventDefault();
    ctx.onCancelCut?.();
    ctx.onDismissNotice();
    return;
  }

  if (e.altKey && !isMod && e.key === 'ArrowDown') {
    if (ctx.cells?.listRuleAt?.(ctx.activeCell.row, ctx.activeCell.col)) {
      e.preventDefault();
      ctx.cells.toggleList?.(ctx.activeCell);
      return;
    }
  }

  if (e.key === 'F2' && e.shiftKey && !isMod && !e.altKey) {
    e.preventDefault();
    ctx.cells?.editComment?.(ctx.activeCell);
    return;
  }

  if (isMod && e.shiftKey && keyLower === 'k') {
    e.preventDefault();
    ctx.cells?.editHyperlink?.(ctx.activeCell);
    return;
  }

  if (e.key === 'F2') {
    e.preventDefault();
    ctx.onStartEdit(ctx.activeCell);
    return;
  }

  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    ctx.onClearRange(ctx.selection);
    return;
  }

  if (e.key === 'Home') {
    e.preventDefault();
    selectCell(isMod ? { row: 0, col: 0 } : { row: ctx.activeCell.row, col: 0 });
    return;
  }

  if (e.key === 'End') {
    e.preventDefault();
    selectCell(
      isMod
        ? { row: ctx.sheet.rows - 1, col: ctx.sheet.cols - 1 }
        : { row: ctx.activeCell.row, col: ctx.sheet.cols - 1 }
    );
    return;
  }

  // Ctrl+Arrow walks to the edge of the block; with Shift the selection grows to it.
  if (
    isMod &&
    (e.key === 'ArrowUp' ||
      e.key === 'ArrowDown' ||
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight')
  ) {
    e.preventDefault();
    const size = { rows: ctx.sheet.rows, cols: ctx.sheet.cols };
    const walkDr = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    const walkDc = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (e.shiftKey) {
      const end = edgeOfBlock(ctx.selection.end, walkDr, walkDc, size, ctx.cellFilled, ctx.hiddenRows, ctx.hiddenCols);
      ctx.onSelect(ctx.activeCell, { start: ctx.activeCell, end });
    } else {
      selectCell(
        edgeOfBlock(ctx.activeCell, walkDr, walkDc, size, ctx.cellFilled, ctx.hiddenRows, ctx.hiddenCols)
      );
    }
    return;
  }

  let dr = 0;
  let dc = 0;
  if (e.key === 'ArrowUp') dr = -1;
  else if (e.key === 'ArrowDown') dr = 1;
  else if (e.key === 'ArrowLeft') dc = -1;
  else if (e.key === 'ArrowRight') dc = 1;
  else if (e.key === 'PageUp') dr = -10;
  else if (e.key === 'PageDown') dr = 10;
  else if (e.key === 'Tab') dc = e.shiftKey ? -1 : 1;
  else if (e.key === 'Enter') dr = e.shiftKey ? -1 : 1;

  if (dr !== 0 || dc !== 0) {
    e.preventDefault();
    if (e.shiftKey && e.key !== 'Tab' && e.key !== 'Enter') {
      ctx.onSelect(ctx.activeCell, { start: ctx.activeCell, end: stepFrom(ctx.selection.end, dr, dc) });
    } else {
      selectCell(stepFrom(ctx.activeCell, dr, dc));
    }
    return;
  }

  if (e.key.length === 1 && !isMod && !e.altKey) {
    e.preventDefault();
    ctx.onStartEdit(ctx.activeCell, e.key);
  }
}

/** The keys the cell editor answers while it stands: commit and walk, or cancel. */
export function handleEditorKeyDown(
  e: React.KeyboardEvent<HTMLInputElement>,
  actions: {
    onCommitEdit: (moveDelta?: { dr: number; dc: number }) => void;
    onCancelEdit: () => void;
  }
) {
  e.stopPropagation();
  if (e.key === 'Enter') {
    e.preventDefault();
    actions.onCommitEdit({ dr: e.shiftKey ? -1 : 1, dc: 0 });
  } else if (e.key === 'Tab') {
    e.preventDefault();
    actions.onCommitEdit({ dr: 0, dc: e.shiftKey ? -1 : 1 });
  } else if (e.key === 'Escape') {
    e.preventDefault();
    actions.onCancelEdit();
  }
}
