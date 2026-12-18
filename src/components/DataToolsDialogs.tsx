import React from 'react';
import type { useWorkbookController } from '../hooks/useWorkbookController';
import { RemoveDuplicatesDialog } from './RemoveDuplicatesDialog';
import { TextToColumnsDialog } from './TextToColumnsDialog';
import { GoalSeekDialog } from './GoalSeekDialog';
import { FormatDepthDialog } from './FormatDepthDialog';

interface DataToolsDialogsProps {
  ctrl: ReturnType<typeof useWorkbookController>;
  returnFocusRef: React.RefObject<HTMLElement | null>;
}

export const DataToolsDialogs: React.FC<DataToolsDialogsProps> = ({ ctrl, returnFocusRef }) => {
  const { activeSheet, selection, dataToolsState, dataToolsActions, t } = ctrl;
  if (!activeSheet) return null;

  const translate = (key: string, vars?: Record<string, string | number>) =>
    t(key as never, vars);

  if (dataToolsState.showRemoveDuplicates) {
    return (
      <RemoveDuplicatesDialog
        sheet={activeSheet}
        selection={selection}
        onApply={ctrl.runRemoveDuplicates}
        onClose={dataToolsActions.closeRemoveDuplicates}
        returnFocusRef={returnFocusRef}
        t={translate}
      />
    );
  }

  if (dataToolsState.showTextToColumns) {
    return (
      <TextToColumnsDialog
        sheet={activeSheet}
        selection={selection}
        readCellDisplay={(row, col) => ctrl.engine.cellDisplay(ctrl.activeSheetIndex, row, col)}
        onApply={ctrl.runTextToColumns}
        onClose={dataToolsActions.closeTextToColumns}
        returnFocusRef={returnFocusRef}
        t={translate}
      />
    );
  }

  if (dataToolsState.showGoalSeek) {
    return (
      <GoalSeekDialog
        sheet={activeSheet}
        selection={selection}
        onApply={ctrl.runGoalSeek}
        onClose={dataToolsActions.closeGoalSeek}
        returnFocusRef={returnFocusRef}
        t={translate}
      />
    );
  }

  if (dataToolsState.showFormatDepth) {
    return (
      <FormatDepthDialog
        sheet={activeSheet}
        selection={selection}
        onApply={ctrl.applyFormatDepth}
        onClose={dataToolsActions.closeFormatDepth}
        returnFocusRef={returnFocusRef}
        t={translate}
      />
    );
  }

  return null;
};