import React from 'react';
import type { useWorkbookController } from '../hooks/useWorkbookController';

interface ProToolsDialogsProps {
  ctrl: ReturnType<typeof useWorkbookController>;
  /** The viewport of the grid, which gets the focus back when a dialog closes. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
}

/** The dialogs of the sheet's tools: the duplicates, the columns out of a text, the goal and the lock. */
export const ProToolsDialogs: React.FC<ProToolsDialogsProps> = () => null;
