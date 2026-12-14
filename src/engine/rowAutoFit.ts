import type { RowTextSample } from '../types/grid';
import { cellFont, measureTextWidth } from './colAutoFit';
import { MAX_ROW_HEIGHT, MIN_ROW_HEIGHT, ROW_HEIGHT } from './gridDefaults';

// A cell draws 13px text with 7px of padding on each side and a 1px gridline, and the
// browser's line box is a little taller than the font. A line of text therefore takes
// more than its font size, and the numbers below keep a fitted row in step with what the
// grid draws: one line comes out as exactly the default height.
const CELL_PADDING = 15;
const LINE_HEIGHT = 18;
const ROW_PADDING = 8;

/**
 * The height that shows the whole content of a row without clipping, clamped to the range
 * a row may take. A cell that does not wrap takes one line whatever its text; a cell that
 * wraps takes the lines its text needs inside its column's width.
 */
export function autoFitRowHeight(samples: readonly RowTextSample[]): number {
  let lines = 1;
  for (const sample of samples) {
    if (!sample.wrap || !sample.text) continue;
    const room = Math.max(1, sample.columnWidth - CELL_PADDING);
    const needed = Math.ceil(measureTextWidth(sample.text, cellFont(sample.numeric)) / room);
    lines = Math.max(lines, needed);
  }
  const height = Math.max(ROW_HEIGHT, lines * LINE_HEIGHT + ROW_PADDING);
  return Math.max(MIN_ROW_HEIGHT, Math.min(MAX_ROW_HEIGHT, height));
}
