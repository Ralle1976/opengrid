// The seam of the print: the grid sets the page through CSS and leaves the layout
// of the pages to the browser. An engine that lays the pages out itself - for a
// preview of the page breaks, or for rows that repeat on every page - takes over.

import type { CellBounds, PageSetup, SheetMeta } from '../types/grid';

/** Lays the sheet out on pages itself, where the grid otherwise leaves it to the browser. */
export interface PrintLayoutEngine {
  /** The cells of every page, in the order the pages come out. */
  paginate(sheet: SheetMeta, setup: PageSetup): CellBounds[];
}
