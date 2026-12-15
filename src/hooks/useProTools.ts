import { isProtected } from '../engine/protection';
import type { ExtrasContext } from './useWorkbookExtras';

/** The tools that work over a range, and the lock of the sheet. */
export interface ProTools {
  /** One of the tool dialogs stands open and has the keyboard. */
  proToolsOpen: boolean;
  sheetProtected: boolean;
  /** Locks the open sheet, or takes the lock off it. */
  toggleSheetProtection: () => void;
  openRemoveDuplicates: () => void;
  openTextToColumns: () => void;
  openGoalSeek: () => void;
}

export function useProTools(context: ExtrasContext): ProTools {
  // shortcut: the door the ribbon and the menu call; the dialogs move in behind it.
  const nothing = () => context;
  return {
    proToolsOpen: false,
    sheetProtected: isProtected(context.activeSheet),
    toggleSheetProtection: nothing,
    openRemoveDuplicates: nothing,
    openTextToColumns: nothing,
    openGoalSeek: nothing,
  };
}
