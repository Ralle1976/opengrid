import { ROW_HEIGHT } from '../engine/gridDefaults';
import type { SheetMeta } from '../types/grid';

interface UseRowResizeOptions {
  sheet: SheetMeta;
  /** The new height of the row, in pixels, and the gesture the drag belongs to. */
  onResize: (row: number, height: number, gesture: number) => void;
}

// Every drag gets an id of its own, so the history can tell the steps of one drag from
// the steps of the next: one drag is one step to undo.
let lastGesture = 0;

/**
 * The drag of a row's handle: it follows the pointer and ends with the height the row
 * should take. A drag starts from the height the row is drawn at, so a row that grew
 * with its wrapped text does not jump back to its stored height under the pointer.
 */
export function useRowResize(options: UseRowResizeOptions) {
  const startResizeRow = (row: number, startY: number, drawnHeight?: number) => {
    const gesture = ++lastGesture;
    const initialHeight =
      drawnHeight && drawnHeight > 0
        ? drawnHeight
        : (options.sheet.rowHeights?.[row] ?? ROW_HEIGHT);
    const onMove = (event: MouseEvent) => {
      options.onResize(row, initialHeight + (event.clientY - startY), gesture);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };
  return startResizeRow;
}
