import { DEFAULT_COL_WIDTH } from '../engine/gridDefaults';
import type { SheetMeta } from '../types/grid';

interface UseColumnResizeOptions {
  sheet: SheetMeta;
  /** The new width of the column, in pixels, and the gesture the drag belongs to. */
  onResize: (col: number, width: number, gesture: number) => void;
}

// Every drag gets an id of its own, so the history can tell the steps of one drag from
// the steps of the next: one drag is one step to undo.
let lastGesture = 0;

/**
 * The drag of a column's handle: it follows the pointer and ends with the width the
 * column should take.
 */
export function useColumnResize(options: UseColumnResizeOptions) {
  const startResizeCol = (col: number, startX: number) => {
    const gesture = ++lastGesture;
    const initialWidth = options.sheet.colWidths[col] ?? DEFAULT_COL_WIDTH;
    const onMove = (event: MouseEvent) => {
      options.onResize(col, initialWidth + (event.clientX - startX), gesture);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };
  return startResizeCol;
}
