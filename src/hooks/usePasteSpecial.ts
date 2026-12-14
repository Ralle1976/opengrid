import { useState } from 'react';
import type { PasteRequest } from '../engine/paste';

/**
 * The paste special: the dialog that asks what of a copy is pasted, and whether the
 * copy is mirrored.
 */
export function usePasteSpecial(options: {
  /** Writes the copy into the sheet in the way the user asked for. */
  apply: (request: PasteRequest) => void;
}) {
  const [open, setOpen] = useState(false);
  return {
    pasteSpecialOpen: open,
    openPasteSpecial: () => setOpen(true),
    closePasteSpecial: () => setOpen(false),
    applyPasteSpecial: (request: PasteRequest) => {
      options.apply(request);
      setOpen(false);
    },
  };
}
