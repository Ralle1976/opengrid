import { useRef, useState } from 'react';
import { fillExtensionRange } from '../engine/fillSeries';
import type { CellAddress, CellRange } from '../types/grid';

/**
 * The drag of the fill handle. It lives beside the drag of the selection: while the
 * pointer moves over the cells its hover builds a preview band, and the release turns
 * the band into a fill through `onFill`.
 */
export function useFillDrag(
  selection: CellRange,
  rows: number,
  cols: number,
  onFill: (source: CellRange, target: CellRange) => void
) {
  const [fillPreview, setFillPreview] = useState<CellRange | null>(null);
  const draggingRef = useRef(false);
  const previewRef = useRef<CellRange | null>(null);

  /** The pointer over a cell; says whether the hover belonged to the fill and not to the selection. */
  const hover = (addr: CellAddress): boolean => {
    if (!draggingRef.current) return false;
    const extension = fillExtensionRange(selection, addr, rows, cols);
    const range = extension ? extension.range : null;
    previewRef.current = range;
    setFillPreview(range);
    return true;
  };

  // The drag ends on a window mouseup; the preview then becomes the fill. Escape ends it
  // without one, the way it takes back a cut: the band goes, and the release that follows
  // finds no drag and fills nothing.
  const start = () => {
    draggingRef.current = true;
    previewRef.current = null;
    setFillPreview(null);
    const end = (fill: boolean) => {
      window.removeEventListener('mouseup', release);
      window.removeEventListener('keydown', key);
      draggingRef.current = false;
      const preview = previewRef.current;
      previewRef.current = null;
      setFillPreview(null);
      if (fill && preview) onFill(selection, preview);
    };
    const release = () => end(true);
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') end(false);
    };
    window.addEventListener('mouseup', release);
    window.addEventListener('keydown', key);
  };

  return { fillPreview, hover, start };
}
