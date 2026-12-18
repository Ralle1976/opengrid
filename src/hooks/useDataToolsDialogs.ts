import { useState } from 'react';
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
  const [showRemoveDuplicates, setShowRemoveDuplicates] = useState(false);
  const [showTextToColumns, setShowTextToColumns] = useState(false);
  const [showGoalSeek, setShowGoalSeek] = useState(false);
  const [showFormatDepth, setShowFormatDepth] = useState(false);

  const state: DataToolsDialogsState = {
    showRemoveDuplicates,
    showTextToColumns,
    showGoalSeek,
    showFormatDepth,
  };

  const actions: DataToolsDialogsActions = {
    openRemoveDuplicates: () => setShowRemoveDuplicates(true),
    closeRemoveDuplicates: () => setShowRemoveDuplicates(false),
    openTextToColumns: () => setShowTextToColumns(true),
    closeTextToColumns: () => setShowTextToColumns(false),
    openGoalSeek: () => setShowGoalSeek(true),
    closeGoalSeek: () => setShowGoalSeek(false),
    openFormatDepth: () => setShowFormatDepth(true),
    closeFormatDepth: () => setShowFormatDepth(false),
  };

  return [state, actions];
}