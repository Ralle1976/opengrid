import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createWorkbookSessionStore,
  type LocalSessionStore,
  type WorkbookSnapshot,
} from '../core/sessionStore';
import { isKeepEnabled, KEEP_SETTING_KEY } from '../core/keepSetting';
import { formatRangeRef, styleKey } from '../engine/address';
import { currentRegion } from '../engine/blockEdge';
import { computeSelectionStats, extractSelectionSeries } from '../engine/selectionStats';
import type { CellAddress, CellRange, SheetMeta } from '../types/grid';
import type { Locale } from '../i18n/messages';
import {
  defaultWorkbookTitle,
  discardStoredWorkbookAtStart,
  openAtStart,
  snapshotOfWorkbook,
  type WorkbookStart,
} from './sessionRestore';
import { restoreSaid, type FileTexts } from './fileMessages';
import { useNotice } from './useNotice';

/**
 * The state of the open workbook: the boot that raises the engine and the session store,
 * the view the user looks at (which sheet, which cell, which selection), the version that
 * counts the changes, and the small actions every part of the workbench shares — a change
 * to announce, a cell to select, the formula bar to keep in step.
 */
export function useWorkbookState(locale: Locale, t: FileTexts) {
  const bootRef = useRef<
    { sessionStore: LocalSessionStore<WorkbookSnapshot>; start: WorkbookStart } | undefined
  >(undefined);
  if (!bootRef.current) {
    const sessionStore = createWorkbookSessionStore();
    const start = openAtStart(sessionStore, locale);
    bootRef.current = { sessionStore, start };
  }
  const { sessionStore, start } = bootRef.current;
  const { engine } = start;

  // A refusal of the start speaks first; then what the saved copy held as formulas that are text now.
  const { notice, show, confirm, report, dismissDone, dismiss: dismissNotice } = useNotice(
    start.notice ?? restoreSaid(start.view.keptCells, t)
  );

  const [docTitle, setDocTitle] = useState(start.title);
  const [sheets, setSheets] = useState<SheetMeta[]>(start.view.sheets);
  const [activeSheetIndex, setActiveSheetIndex] = useState(start.view.activeSheetIndex);
  const [activeCell, setActiveCell] = useState<CellAddress>(start.view.activeCell);
  const [selection, setSelection] = useState<CellRange>(start.view.selection);
  const [version, setVersion] = useState(0);
  const [formulaBarValue, setFormulaBarValue] = useState(() =>
    engine.getDisplayInput(
      start.view.activeSheetIndex,
      start.view.activeCell.row,
      start.view.activeCell.col,
      locale
    )
  );
  const [showHelp, setShowHelp] = useState(false);
  const [showFunctionCatalog, setShowFunctionCatalog] = useState(false);
  const [showExamples, setShowExamples] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showRenameDialog, setShowRenameDialog] = useState(false);
  const [showChartPanel, setShowChartPanel] = useState(false);
  // Pivot dialog state
  const [pivotDialog, setPivotDialog] = useState<{
    open: boolean;
    source: string;
    hasHeader: boolean;
    rowFields: import('../extensions/pivot').PivotValueField[];
    columnFields: import('../extensions/pivot').PivotValueField[];
    valueFields: import('../extensions/pivot').PivotValueField[];
    totalsRows: boolean;
    totalsColumns: boolean;
    valueFormat: import('../types/pivot').PivotValueFormat;
    target: string;
    availableFields: { col: number; name: string }[];
    refusal: string | null;
  } | null>(null);
  // What the user decided about keeping a copy in this browser; off until they say otherwise.
  const [keepLocalCopy, setKeepLocalCopy] = useState(() => isKeepEnabled());

  useEffect(() => {
    // Without the user's go-ahead nothing of the workbook stays in the browser,
    // not even what an earlier version put there.
    discardStoredWorkbookAtStart(sessionStore);
  }, [sessionStore]);

  useEffect(() => {
    // Another tab turned the switch on or off: this tab shows what stands now.
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== KEEP_SETTING_KEY) return;
      setKeepLocalCopy(isKeepEnabled());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const hasUserMutatedRef = useRef(false);
  // Read when a save runs, not when the effect was set up.
  const latestRef = useRef({ title: docTitle, activeSheetIndex, activeCell, selection });
  latestRef.current = { title: docTitle, activeSheetIndex, activeCell, selection };

  const syncFormulaBar = (sheetIdx: number, addr: CellAddress) => {
    setFormulaBarValue(engine.getDisplayInput(sheetIdx, addr.row, addr.col, locale));
  };
  const changed = () => {
    hasUserMutatedRef.current = true;
    // A step that says what it did calls `changed` before it reports, so its message survives.
    dismissDone();
    setVersion((v) => v + 1);
  };
  const commit = (next: SheetMeta[]): SheetMeta[] => {
    setSheets(next);
    changed();
    return next;
  };

  const handleSelect = (nextActive: CellAddress, nextRange: CellRange) => {
    setActiveCell(nextActive);
    setSelection(nextRange);
    syncFormulaBar(activeSheetIndex, nextActive);
  };
  const selectCell = (cell: CellAddress) => handleSelect(cell, { start: cell, end: cell });

  // A language switch rewrites the formula bar in the other spelling.
  useEffect(() => {
    // The engine reads its formulas in the language of the interface.
    if (engine.setLocale(locale)) {
      setVersion((v) => v + 1);
    }
    if (!hasUserMutatedRef.current && (docTitle === 'Untitled Workbook' || docTitle === 'Neue Arbeitsmappe')) {
      setDocTitle(defaultWorkbookTitle(locale));
    }
    syncFormulaBar(activeSheetIndex, activeCell);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on language change
  }, [locale]);

  const activeSheet = sheets[activeSheetIndex] ?? sheets[0];
  const activeStyle = activeSheet?.styles[styleKey(activeCell.row, activeCell.col)] ?? {};

  const stats = useMemo(
    () => computeSelectionStats(engine, activeSheetIndex, selection),
    [engine, activeSheetIndex, selection, version]
  );
  const series = useMemo(
    () => extractSelectionSeries(engine, activeSheetIndex, selection),
    [engine, activeSheetIndex, selection, version]
  );

  const getSnapshot = useCallback(
    () => ({ title: latestRef.current.title, workbook: snapshotOfWorkbook(engine, latestRef.current) }),
    [engine]
  );

  return {
    sessionStore,
    start,
    engine,
    keepLocalCopy,
    setKeepLocalCopy,
    notice,
    show,
    confirm,
    report,
    dismissNotice,
    docTitle,
    setDocTitle,
    sheets,
    setSheets,
    activeSheetIndex,
    setActiveSheetIndex,
    activeCell,
    setActiveCell,
    selection,
    setSelection,
    version,
    setVersion,
    formulaBarValue,
    setFormulaBarValue,
    showHelp,
    setShowHelp,
    showFunctionCatalog,
    setShowFunctionCatalog,
    showExamples,
    setShowExamples,
    showCommandPalette,
    setShowCommandPalette,
    showRenameDialog,
    setShowRenameDialog,
    showChartPanel,
    setShowChartPanel,
    // Pivot dialog
    pivotDialog,
    setPivotDialog,
    openPivotDialog: () =>
      setPivotDialog(() => {
        // The form opens over the block around the active cell — the same block the first
        // Ctrl+A takes — or over the selection itself where it already holds several cells.
        const sheet = sheets[activeSheetIndex] ?? sheets[0];
        const several =
          selection.start.row !== selection.end.row || selection.start.col !== selection.end.col;
        const block = several
          ? {
              minRow: Math.min(selection.start.row, selection.end.row),
              maxRow: Math.max(selection.start.row, selection.end.row),
              minCol: Math.min(selection.start.col, selection.end.col),
              maxCol: Math.max(selection.start.col, selection.end.col),
            }
          : currentRegion(activeCell, { rows: sheet.rows, cols: sheet.cols }, (row, col) =>
              engine.getRawInput(activeSheetIndex, row, col) !== ''
            );
        const range = formatRangeRef({
          start: { row: block.minRow, col: block.minCol },
          end: { row: block.maxRow, col: block.maxCol },
        });
        // The target is a new sheet; the first free name after "Pivot" is suggested.
        const taken = new Set(sheets.map((held) => held.name.toLowerCase()));
        let target = 'Pivot';
        for (let n = 2; taken.has(target.toLowerCase()); n += 1) target = `Pivot ${n}`;
        return {
          open: true,
          source: `${sheet.name}!${range}`,
          hasHeader: true,
          rowFields: [],
          columnFields: [],
          valueFields: [],
          totalsRows: false,
          totalsColumns: false,
          valueFormat: 'auto',
          target,
          availableFields: [],
          refusal: null,
        };
      }),
    closePivotDialog: () => setPivotDialog(null),
    hasUserMutatedRef,
    latestRef,
    syncFormulaBar,
    changed,
    commit,
    handleSelect,
    selectCell,
    activeSheet,
    activeStyle,
    stats,
    series,
    rangeLabel: formatRangeRef(selection),
    getSnapshot,
  };
}
