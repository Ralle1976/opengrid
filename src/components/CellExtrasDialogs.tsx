import React from 'react';
import type { useWorkbookController } from '../hooks/useWorkbookController';

interface CellExtrasDialogsProps {
  ctrl: ReturnType<typeof useWorkbookController>;
  /** The viewport of the grid, which gets the focus back when a dialog closes. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
}

/** The dialogs of the cells: the rule of a validation, a note, a link and the depth of a format. */
export const CellExtrasDialogs: React.FC<CellExtrasDialogsProps> = () => null;
