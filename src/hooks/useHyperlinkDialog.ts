import { useState } from 'react';
import type { CellHyperlink } from '../types/hyperlinks';
import type { CellAddress } from '../types/grid';

export interface HyperlinkDialogState {
  isOpen: boolean;
  currentLink: CellHyperlink | undefined;
  cell: CellAddress | null;
}

export interface HyperlinkDialogActions {
  openHyperlinkDialog: (cell: CellAddress, link: CellHyperlink | undefined) => void;
  closeHyperlinkDialog: () => void;
  saveHyperlink: (link: CellHyperlink) => void;
  removeHyperlink: () => void;
}

export function useHyperlinkDialog(
  getLink: (cell: CellAddress) => CellHyperlink | undefined,
  setLink: (cell: CellAddress, link: CellHyperlink | undefined) => void
): [HyperlinkDialogState, HyperlinkDialogActions] {
  const [cell, setCell] = useState<CellAddress | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const state: HyperlinkDialogState = {
    isOpen,
    currentLink: isOpen && cell ? getLink(cell) : undefined,
    cell,
  };

  const actions: HyperlinkDialogActions = {
    openHyperlinkDialog: (target) => {
      setCell(target);
      setIsOpen(true);
    },
    closeHyperlinkDialog: () => setIsOpen(false),
    saveHyperlink: (link) => {
      if (!cell) return;
      setLink(cell, link);
    },
    removeHyperlink: () => {
      if (!cell) return;
      setLink(cell, undefined);
    },
  };

  return [state, actions];
}