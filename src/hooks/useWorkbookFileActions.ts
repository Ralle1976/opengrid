import type { MutableRefObject } from 'react';
import { findExampleWorkbook, type ExampleWorkbookId } from '../engine/exampleWorkbooks';
import type { FormulaLocale } from '../engine/formulaLocale';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { SheetMeta } from '../types/grid';
import type { Messages } from '../i18n/messages';
import {
  defaultWorkbookTitle,
  openEmptyWorkbook,
  openSampleWorkbook,
  SAMPLE_TITLE,
  startOfWorkbook,
  type WorkbookView,
} from './sessionRestore';
import { exportSaid, importSaid } from './fileMessages';
import { useWorkbookIo, type ExportTold } from './useWorkbookIo';

interface UseWorkbookFileActionsOptions {
  engine: WorkbookEngine;
  locale: FormulaLocale;
  sheets: SheetMeta[];
  activeSheetIndex: number;
  activeSheet?: SheetMeta;
  docTitle: string;
  setDocTitle: (title: string) => void;
  /** Takes over the sheets a workbook holds. */
  showView: (view: WorkbookView) => void;
  /** Takes the notice of the start off the screen. */
  dismissNotice: () => void;
  /** Says what went wrong, where a file opened with something left out. */
  showNotice: (text: string) => void;
  t: (key: keyof Messages, vars?: Record<string, string | number>) => string;
  /** Notes that the workbook now differs from the saved one. */
  changed: () => void;
  /** Says why a file could not be read. */
  report: (error: unknown) => void;
  /** Forgets the saved copy of the workbook. */
  forgetSaved: () => Promise<void>;
  /** Whether the user has changed the workbook since it was opened. */
  hasUserMutated: MutableRefObject<boolean>;
  /** Opens the form that sets the page before the sheet goes to the paper. */
  openPrintDialog: () => void;
  /** Notes that an example workbook opened with a chart so the chart panel can open. */
  onExampleHasCharts?: (hasCharts: boolean) => void;
  /** Shows a status confirmation when loading an example workbook. */
  confirmNotice?: (text: string) => void;
}

/**
 * What the workbook does with files: it reads one, it writes one, it prints, and it
 * loads showcase examples or resets to a clean blank sheet.
 */
export function useWorkbookFileActions(options: UseWorkbookFileActionsOptions) {
  const { engine, locale, sheets, activeSheetIndex, activeSheet, docTitle } = options;
  const { importFile, exportWorkbook, exportCsv } = useWorkbookIo(engine, options.report);

  const handleImportFile = async (file: File) => {
    const imported = await importFile(file);
    if (!imported) return;
    options.setDocTitle(imported.title);
    options.showView(startOfWorkbook(imported.sheets));
    options.dismissNotice();
    // What was left out is said of the workbook that is open now, so it follows the notice of the start.
    const said = importSaid(imported, options.t);
    if (said) options.showNotice(said);
    options.changed();
  };

  // What an export says of the formulas it kept out of the file; the notice stands before the
  // download, so the user hears it while the file is being written, not after it has landed.
  const tellOfExport = (told: ExportTold) => {
    const said = exportSaid(told, options.t);
    if (said) options.showNotice(said);
  };

  const handleExportXlsx = () =>
    exportWorkbook(
      'xlsx',
      sheets.map((sheet) => sheet.name),
      `${docTitle || 'opengrid-workbook'}.xlsx`,
      tellOfExport
    );
  const handleExportOds = () =>
    exportWorkbook(
      'ods',
      sheets.map((sheet) => sheet.name),
      `${docTitle || 'opengrid-workbook'}.ods`,
      tellOfExport
    );
  const handleExportCsv = () =>
    exportCsv(activeSheetIndex, `${activeSheet?.name || 'sheet'}.csv`);

  /** The sheet goes to the paper from the form that sets its page first. */
  const handlePrint = () => {
    options.openPrintDialog();
  };

  const handleResetEmpty = () => {
    options.setDocTitle(defaultWorkbookTitle(locale));
    options.showView(openEmptyWorkbook(engine));
    options.onExampleHasCharts?.(false);
    options.dismissNotice();
    options.hasUserMutated.current = false;
    void options.forgetSaved();
  };

  const handleLoadSample = () => {
    options.setDocTitle(SAMPLE_TITLE);
    options.showView(openSampleWorkbook(engine));
    options.onExampleHasCharts?.(false);
    // What was said spoke of the workbook that was open.
    options.dismissNotice();
    options.hasUserMutated.current = false;
    void options.forgetSaved();
  };

  const handleLoadExample = (id: ExampleWorkbookId) => {
    const spec = findExampleWorkbook(id);
    const parsed = spec.build(locale);
    const loadedSheets = engine.loadSheets(parsed);
    const cell = spec.focusCell;
    options.setDocTitle(spec.title[locale]);
    options.showView({
      sheets: loadedSheets,
      activeSheetIndex: 0,
      activeCell: cell,
      selection: { start: cell, end: cell },
    });
    const hasCharts = loadedSheets.some((s) => (s.charts?.length ?? 0) > 0);
    options.onExampleHasCharts?.(hasCharts);
    options.dismissNotice();
    options.changed();
    options.confirmNotice?.(options.t('examples.loadedNotice', { title: spec.title[locale] }));
  };

  return {
    handleImportFile,
    handleExportXlsx,
    handleExportOds,
    handleExportCsv,
    handlePrint,
    handleResetEmpty,
    handleLoadSample,
    handleLoadExample,
  };
}
