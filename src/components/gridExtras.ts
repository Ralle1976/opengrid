import type { AuditOverlayRole } from '../types/formulaAudit';
import type { CellAddress, CellComment, ValidationRule } from '../types/grid';

/**
 * What the cells carry beside their values, and what the keys and the menu of the grid
 * do with it. The workbench builds one object of this kind; the grid hands it to its
 * cells, its keys and its menu, and reads nothing of it itself.
 */
export interface GridCellExtras {
  /** The list rule that holds a cell, for the arrow in the cell; nothing for a cell no list rule holds. */
  listRuleAt?: (row: number, col: number) => ValidationRule | undefined;
  /** The items offered by a cell's list validation rule. */
  listValuesAt?: (row: number, col: number) => string[];
  /** Validation input prompt shown when the active cell carries a rule message. */
  inputPromptAt?: (row: number, col: number) => { title?: string; prompt?: string } | undefined;
  hasComment?: (row: number, col: number) => boolean;
  commentAt?: (row: number, col: number) => CellComment | undefined;
  hasLink?: (row: number, col: number) => boolean;
  /** The cell whose list is open, while its list is open. */
  openListAt?: CellAddress | null;
  /** Picks an entry into the cell of the open list, the way a commit would. */
  pickListValue?: (addr: CellAddress, value: string) => void;
  /** Opens the list of a cell, or closes it when it is open. */
  toggleList?: (addr: CellAddress) => void;
  closeList?: () => void;
  /** Opens the comment popover anchored near a cell marker. */
  openCommentPopover?: (addr: CellAddress, anchor: { left: number; top: number }) => void;
  /** Where the cell carries no note or no link yet, a new one is started. */
  editComment?: (addr: CellAddress) => void;
  editHyperlink?: (addr: CellAddress) => void;
  followLink?: (addr: CellAddress) => void;
  openValidation?: () => void;
  openFormatDepth?: () => void;
  /** Visual formula audit overlay role for a cell, when tracing or inspecting errors. */
  auditRoleAt?: (row: number, col: number) => AuditOverlayRole | undefined;
}
