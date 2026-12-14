import type { ColumnTextSample } from '../types/grid';
import { MAX_COL_WIDTH, MIN_COL_WIDTH } from './gridDefaults';

// The grid draws text cells in the UI font, numbers in the mono font and the column header in
// a bold mono font; a fitted column has to hold the widest of all three.
const TEXT_SIZE = 13;
const NUMERIC_SIZE = 12.5;
const HEADER_SIZE = 11;

const TEXT_FAMILY = "'Segoe UI', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif";
const MONO_FAMILY = "'Cascadia Code', Consolas, 'SFMono-Regular', monospace";

// `.og-cell` pads 7px on each side and draws a 1px gridline; the header pads 6px.
const CELL_PADDING = 15;
const HEADER_PADDING = 13;

// Without a canvas to measure in, a character in these fonts averages 0.6 em.
const AVERAGE_GLYPH_EM = 0.6;

let cachedContext: CanvasRenderingContext2D | null | undefined;

function measuringContext(): CanvasRenderingContext2D | null {
  if (cachedContext !== undefined) return cachedContext;
  try {
    cachedContext = document.createElement('canvas').getContext('2d');
  } catch {
    cachedContext = null;
  }
  return cachedContext;
}

/** The font family a size is drawn in, read from the stylesheet so a retheme fits too. */
function familyFor(token: string, fallback: string): string {
  try {
    const declared = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
    return declared || fallback;
  } catch {
    return fallback;
  }
}

function fontOf(size: number, token: string, fallback: string, weight?: number): string {
  return `${weight ? `${weight} ` : ''}${size}px ${familyFor(token, fallback)}`;
}

/** How wide `text` is drawn in `font`; measured where a canvas exists, estimated where it does not. */
export function measureTextWidth(text: string, font: string): number {
  if (!text) return 0;
  const ctx = measuringContext();
  if (ctx) {
    ctx.font = font;
    const measured = ctx.measureText(text).width;
    if (Number.isFinite(measured) && measured > 0) return measured;
  }
  const size = Number.parseFloat(font.match(/(\d+(?:\.\d+)?)px/)?.[1] ?? String(TEXT_SIZE));
  return text.length * size * AVERAGE_GLYPH_EM;
}

/** The font a cell's text is drawn in: the UI font, or the mono font for a number. */
export function cellFont(numeric: boolean): string {
  return numeric
    ? fontOf(NUMERIC_SIZE, '--og-font-mono', MONO_FAMILY)
    : fontOf(TEXT_SIZE, '--og-font-ui', TEXT_FAMILY);
}

/**
 * The width that shows the whole content of a column without clipping, clamped to the range
 * a column may take. `headerLabel` is the letter above the column, which has to fit as well.
 */
export function autoFitColumnWidth(
  samples: readonly ColumnTextSample[],
  headerLabel = ''
): number {
  const headerFont = fontOf(HEADER_SIZE, '--og-font-mono', MONO_FAMILY, 600);

  let widest = headerLabel ? measureTextWidth(headerLabel, headerFont) + HEADER_PADDING : 0;
  for (const sample of samples) {
    if (!sample.text) continue;
    const width = measureTextWidth(sample.text, cellFont(sample.numeric)) + CELL_PADDING;
    if (width > widest) widest = width;
  }

  return Math.max(MIN_COL_WIDTH, Math.min(MAX_COL_WIDTH, Math.ceil(widest)));
}
