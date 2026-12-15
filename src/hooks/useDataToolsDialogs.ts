import type { SheetMeta, CellRange } from '../types/grid';

export interface DataToolsDialogsState {
  showRemoveDuplicates: boolean;
  showTextToColumns: boolean;
  showGoalSeek: boolean;
  showFormatDepth: boolean;
}

export interface DataToolsDialogsActions {
  openRemoveDuplicates: () => void;
  closeRemoveDuplicates: () => void;
  openTextToColumns: () => void;
  closeTextToColumns: () => void;
  openGoalSeek: () => void;
  closeGoalSeek: () => void;
  openFormatDepth: () => void;
  closeFormatDepth: () => void;
}

export function useDataToolsDialogs(
  _sheet: SheetMeta | undefined,
  _selection: CellRange
): [DataToolsDialogsState, DataToolsDialogsActions] {
  // This is a placeholder implementation - the actual implementation would
  // integrate with the workbook controller state
  const state: DataToolsDialogsState = {
    showRemoveDuplicates: false,
    showTextToColumns: false,
    showGoalSeek: false,
    showFormatDepth: false,
  };

  const actions: DataToolsDialogsActions = {
    openRemoveDuplicates: () => {},
    closeRemoveDuplicates: () => {},
    openTextToColumns: () => {},
    closeTextToColumns: () => {},
    openGoalSeek: () => {},
    closeGoalSeek: () => {},
    openFormatDepth: () => {},
    closeFormatDepth: () => {},
  };

  return [state, actions];
}