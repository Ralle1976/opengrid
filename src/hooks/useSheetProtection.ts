import { useState } from 'react';
import { isProtected } from '../engine/protection';
import type { SheetMeta } from '../types/grid';

export interface SheetProtectionState {
  sheetProtected: boolean;
  dialogOpen: boolean;
}

export interface SheetProtectionActions {
  openProtectionDialog: () => void;
  closeProtectionDialog: () => void;
  setSheetProtected: (protect: boolean) => void;
}

export function useSheetProtection(
  sheet: SheetMeta | undefined,
  onApplyProtection: (protect: boolean) => void
): [SheetProtectionState, SheetProtectionActions] {
  const [dialogOpen, setDialogOpen] = useState(false);

  const state: SheetProtectionState = {
    sheetProtected: isProtected(sheet),
    dialogOpen,
  };

  const actions: SheetProtectionActions = {
    openProtectionDialog: () => setDialogOpen(true),
    closeProtectionDialog: () => setDialogOpen(false),
    setSheetProtected: (protect) => {
      onApplyProtection(protect);
    },
  };

  return [state, actions];
}