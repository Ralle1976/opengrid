import type { CellAddress, ValidationRule } from '../types/grid';

/**
 * What the cells carry beside their values, and what the keys and the menu of the grid
 * do with it. The workbench builds one object of this kind; the grid hands it to its
 * cells, its keys and its menu, and reads nothing of it itself.
 */
export interface GridCellExtras {
  /** The list rule that holds a cell, for the arrow in the cell; nothing for a cell no list rule holds. */
  listRuleAt?: (row: number, col: number) => ValidationRule | undefined;
  hasComment?: (row: number, col: number) => boolean;
  hasLink?: (row: number, col: number) => boolean;
  /** The cell whose list is open, while its list is open. */
  openListAt?: CellAddress | null;
  /** Picks an entry into the cell of the open list, the way a commit would. */
  pickListValue?: (addr: CellAddress, value: string) => void;
  /** Opens the list of a cell, or closes it when it is open. */
  toggleList?: (addr: CellAddress) => void;
  /** Where the cell carries no note or no link yet, a new one is started. */
  editComment?: (addr: CellAddress) => void;
  editHyperlink?: (addr: CellAddress) => void;
  followLink?: (addr: CellAddress) => void;
  openValidation?: () => void;
}
