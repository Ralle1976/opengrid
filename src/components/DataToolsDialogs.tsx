import React from 'react';
import { RemoveDuplicatesDialog } from './RemoveDuplicatesDialog';
import { TextToColumnsDialog } from './TextToColumnsDialog';
import { GoalSeekDialog } from './GoalSeekDialog';
import { FormatDepthDialog } from './FormatDepthDialog';

interface DataToolsDialogsProps {
  ctrl: {
    activeSheet: any;
    selection: any;
    t: (key: string, vars?: Record<string, string | number>) => string;
    showRemoveDuplicates: boolean;
    setShowRemoveDuplicates: (show: boolean) => void;
    showTextToColumns: boolean;
    setShowTextToColumns: (show: boolean) => void;
    showGoalSeek: boolean;
    setShowGoalSeek: (show: boolean) => void;
    showFormatDepth: boolean;
    setShowFormatDepth: (show: boolean) => void;
    returnFocusRef: React.RefObject<HTMLElement | null>;
  };
}

export const DataToolsDialogs: React.FC<DataToolsDialogsProps> = ({ ctrl }) => {
  const { activeSheet, selection, returnFocusRef } = ctrl;

  // Remove Duplicates Dialog
  if (ctrl.showRemoveDuplicates && activeSheet) {
    return (
      <RemoveDuplicatesDialog
        sheet={activeSheet}
        selection={selection}
        onClose={() => ctrl.setShowRemoveDuplicates(false)}
        returnFocusRef={returnFocusRef}
        t={ctrl.t}
      />
    );
  }

  // Text to Columns Dialog
  if (ctrl.showTextToColumns && activeSheet) {
    return (
      <TextToColumnsDialog
        sheet={activeSheet}
        selection={selection}
        onClose={() => ctrl.setShowTextToColumns(false)}
        returnFocusRef={returnFocusRef}
        t={ctrl.t}
      />
    );
  }

  // Goal Seek Dialog
  if (ctrl.showGoalSeek && activeSheet) {
    return (
      <GoalSeekDialog
        sheet={activeSheet}
        selection={selection}
        onClose={() => ctrl.setShowGoalSeek(false)}
        returnFocusRef={returnFocusRef}
        t={ctrl.t}
      />
    );
  }

  // Format Depth Dialog
  if (ctrl.showFormatDepth && activeSheet) {
    return (
      <FormatDepthDialog
        sheet={activeSheet}
        selection={selection}
        onClose={() => ctrl.setShowFormatDepth(false)}
        returnFocusRef={returnFocusRef}
        t={ctrl.t}
      />
    );
  }

  return null;
};