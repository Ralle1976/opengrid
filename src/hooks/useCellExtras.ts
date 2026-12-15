import type { GridCellExtras } from '../components/gridExtras';
import type { ExtrasContext } from './useWorkbookExtras';

/** The notes, links, lists and deeper formats of the cells, and the dialogs that edit them. */
export interface CellExtrasApi {
  /** A dialog of the cells stands open and has the keyboard. */
  dialogOpen: boolean;
  /** What the grid reads from the cells and what it does about them. */
  cellExtras: GridCellExtras | undefined;
}

export function useCellExtras(_context: ExtrasContext): CellExtrasApi {
  // shortcut: the door into the workbench; the feature hooks move in behind it.
  return { dialogOpen: false, cellExtras: undefined };
}
