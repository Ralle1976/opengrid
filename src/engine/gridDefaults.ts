// The grid a new sheet starts with, and how much spare room a write leaves beyond the data.
export const DEFAULT_ROWS = 50;
export const DEFAULT_COLS = 16;
export const DEFAULT_COL_WIDTH = 112;
export const ROW_BUFFER = 10;
export const COLUMN_BUFFER = 4;

// The geometry a frozen band is positioned from. These mirror `--og-row-height`,
// `--og-header-height` and `--og-row-header-width` in styles/grid.css, which
// gridGeometry.test.ts keeps in step: an offset computed from a stale height pins the
// wrong row and lets the sheet scroll underneath it.
export const ROW_HEIGHT = 26;
export const HEADER_HEIGHT = 26;
export const ROW_HEADER_WIDTH = 46;

export const MIN_COL_WIDTH = 56;
export const MAX_COL_WIDTH = 480;

// A row may be made as small as one line of text and as tall as the window leaves room
// for a single row; a drag past either end stops at it, the way a spreadsheet stops.
export const MIN_ROW_HEIGHT = 18;
export const MAX_ROW_HEIGHT = 400;
