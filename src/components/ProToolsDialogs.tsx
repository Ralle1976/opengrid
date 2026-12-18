import React from 'react';
import type { useWorkbookController } from '../hooks/useWorkbookController';
import { DataToolsDialogs } from './DataToolsDialogs';
import { SheetProtectionDialog } from './SheetProtectionDialog';

interface ProToolsDialogsProps {
  ctrl: ReturnType<typeof useWorkbookController>;
  /** The viewport of the grid, which gets the focus back when a dialog closes. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
}

/** The dialogs of the sheet's tools: duplicates, text to columns, goal seek, format cells, and sheet lock. */
export const ProToolsDialogs: React.FC<ProToolsDialogsProps> = ({ ctrl, returnFocusRef }) => {
  const { protectionState, protectionActions, t } = ctrl;
  const translate = (key: string, vars?: Record<string, string | number>) =>
    t(key as never, vars);

  return (
    <>
      <DataToolsDialogs ctrl={ctrl} returnFocusRef={returnFocusRef} />
      {protectionState.dialogOpen && (
        <SheetProtectionDialog
          isProtected={protectionState.sheetProtected}
          onToggle={(protect) => protectionActions.setSheetProtected(protect)}
          onClose={protectionActions.closeProtectionDialog}
          returnFocusRef={returnFocusRef}
          t={translate}
        />
      )}
    </>
  );
};
