import { useEffect, useMemo, useState } from 'react';
import type { WorkbookEngine } from '../engine/workbookEngine';
import { pageSetupCss } from '../engine/pageSetup';
import type { PageSetup, SheetMeta } from '../types/grid';

interface UsePrintSetupOptions {
  engine: WorkbookEngine;
  activeSheet?: SheetMeta;
  activeSheetIndex: number;
  /** Takes over the sheets the change made. */
  commit: (sheets: SheetMeta[]) => SheetMeta[];
  /** Notes that the workbook now differs from the saved copy. */
  changed: () => void;
  /** Writes an edit that is still open; the page belongs to the sheet it was set on. */
  commitOpenEdit: () => void;
}

/**
 * The page a sheet prints on: the dialog that sets it, the rule the app writes for the
 * browser, and the print itself. The preview is the browser's own: the app hands it the
 * page setup and opens it, and the browser shows the pages it will print.
 */
export function usePrintSetup(options: UsePrintSetupOptions) {
  const { engine, activeSheet, activeSheetIndex, commit, changed, commitOpenEdit } = options;
  const [printDialogOpen, setPrintDialogOpen] = useState(false);

  const openPrintDialog = () => {
    commitOpenEdit();
    setPrintDialogOpen(true);
  };
  const closePrintDialog = () => setPrintDialogOpen(false);

  // The @page rule follows the sheet that is shown: its paper, its margins, its scale.
  const pageCss = useMemo(
    () => pageSetupCss(activeSheet?.pageSetup, activeSheet),
    [activeSheet]
  );
  useEffect(() => {
    const style = document.createElement('style');
    style.setAttribute('data-og-print-page', '');
    document.head.appendChild(style);
    return () => style.remove();
  }, []);
  useEffect(() => {
    const style = document.head.querySelector('style[data-og-print-page]');
    if (style) style.textContent = pageCss;
  }, [pageCss]);

  /** Sets the page of the active sheet, closes the dialog, and opens the browser's preview. */
  const printWithPageSetup = (setup: PageSetup) => {
    commit(engine.setPageSetup(activeSheetIndex, setup));
    changed();
    setPrintDialogOpen(false);
    // The rule follows the sheet on the next render; the browser is asked once it stands.
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => window.print());
    });
  };

  return {
    printDialogOpen,
    openPrintDialog,
    closePrintDialog,
    printWithPageSetup,
    pageCss,
  };
}
