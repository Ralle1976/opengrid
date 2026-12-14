import { useEffect, useMemo, useRef, useState } from 'react';
import { readClipboardText } from '../core/systemClipboard';
import { normalizeRange } from '../engine/address';
import { splitPasteLines, type ClipboardInfo, type ClipboardPayload } from '../engine/clipboard';
import { moveTargetBounds, pastedBounds, type PasteRequest } from '../engine/paste';
import { type WorkbookEngine } from '../engine/workbookEngine';
import type { CellBounds, CellRange, SheetMeta } from '../types/grid';
import { clampToSheet } from './sessionRestore';

interface CellClipboardOptions {
  engine: WorkbookEngine;
  /**
   * The sheet the user is on and the range the selection covers. `version` counts the
   * changes of the workbook, so the cut can look at its source after each of them.
   */
  view: { sheets: SheetMeta[]; activeSheetIndex: number; selection: CellRange; version: number };
  /** Shows why an operation was refused. */
  report: (error: unknown) => void;
  /** Takes over the sheets an operation changed. */
  commit: (sheets: SheetMeta[]) => SheetMeta[];
  /** Selects a range; the cursor stays where it is. */
  selectRange: (range: CellRange) => void;
  /** Shows the active cell's content in the formula bar. */
  syncFormulaBar: () => void;
}

/**
 * The clipboard of the grid: what a copy holds and where a paste puts it.
 *
 * A copy keeps two things: the text the system clipboard takes, so that other
 * programs can read it, and the payload that keeps the formulas and the look of the
 * cells. A paste inside the grid uses the payload, so a formula stays a formula and
 * its references move the way a spreadsheet moves them.
 */
interface InternalClipboard {
  payload: ClipboardPayload;
  tsv: string;
}

interface CutSourceRecord {
  sheetId: string;
  range: CellRange;
  payload: ClipboardPayload;
}

/** The clipboard beside the cell edits: copy, cut, paste and the cut that waits. */
export function useCellClipboard(options: CellClipboardOptions) {
  const { engine, view } = options;
  const { activeSheetIndex, selection } = view;
  // Whether the grid holds a copy of its own; a paste special has nothing to choose from otherwise.
  const [clipboardInfo, setClipboardInfo] = useState<ClipboardInfo | null>(null);
  const internalClipboardRef = useRef<InternalClipboard | null>(null);
  // The cut that waits for its paste, the way Excel holds one: the source keeps its
  // cells and shows the marching outline until a paste moves them, a new copy is
  // made, or the cut is broken.
  const [cutSourceState, setCutSourceState] = useState<CutSourceRecord | null>(null);

  // Re-evaluate synchronously during render so a sort, replacement, or structural edit never
  // leaves `is-cut-source` visible for a frame before effects flush.
  const cutSource = useMemo<{ sheetId: string; range: CellRange } | null>(() => {
    if (!cutSourceState) return null;
    const sheet = view.sheets.findIndex((candidate) => candidate.id === cutSourceState.sheetId);
    if (sheet < 0 || !engine.sourceHoldsCopy(sheet, cutSourceState.range, cutSourceState.payload)) {
      return null;
    }
    return { sheetId: cutSourceState.sheetId, range: cutSourceState.range };
  }, [engine, view.sheets, view.version, cutSourceState]);

  useEffect(() => {
    if (cutSourceState && !cutSource) setCutSourceState(null);
  }, [cutSourceState, cutSource]);

  const copySelection = (range?: CellRange): InternalClipboard => {
    const source = range ?? selection;
    const payload = engine.copyPayload(activeSheetIndex, source);
    const tsv = engine.copyRangeAsTsv(activeSheetIndex, source);
    const entry = { payload, tsv };
    internalClipboardRef.current = entry;
    // A new copy takes the marching outline off the source of a standing cut.
    setCutSourceState(null);
    // The menu shows what a paste special can do; it needs to know what the copy holds.
    setClipboardInfo({
      rows: payload.rows,
      cols: payload.cols,
      hasFormats: payload.cells.some((row) => row.some((cell) => cell.style !== undefined)),
    });
    navigator.clipboard?.writeText(tsv).catch(() => {});
    return entry;
  };

  const handleCopy = (range?: CellRange): string => copySelection(range).tsv;

  const handleCut = (range?: CellRange): string => {
    const source = range ?? selection;
    // A cut that would tear a merged block is refused before anything is copied: the
    // source keeps its cells, the notice names the rule, and no cut stands.
    try {
      engine.assertCuttable(activeSheetIndex, source);
    } catch (error) {
      options.report(error);
      return '';
    }
    const { payload, tsv } = copySelection(source);
    // The cut marks its source and waits: the cells stay until a paste moves them.
    const sheet = view.sheets[activeSheetIndex];
    setCutSourceState(sheet ? { sheetId: sheet.id, range: source, payload } : null);
    return tsv;
  };

  /** Whether a standing cut sits on this sheet and its source meets the given cells. */
  const cutOnSheet = (range: CellRange) => {
    if (!cutSource || cutSource.sheetId !== view.sheets[activeSheetIndex]?.id) return false;
    const cut = normalizeRange(cutSource.range);
    const area = normalizeRange(range);
    return (
      cut.minRow <= area.maxRow &&
      area.minRow <= cut.maxRow &&
      cut.minCol <= area.maxCol &&
      area.minCol <= cut.maxCol
    );
  };

  /** Where a paste lands: the block the selection covers. */
  const pasteTarget = (): CellBounds => normalizeRange(selection);

  /**
   * A paste over a standing cut moves the cells of the source in one step of the
   * history, with the aspects a paste special asked for. The source ends the way a
   * spreadsheet leaves a moved range; a paste that lands on the source itself moves
   * it the same way.
   */
  const moveCut = (payload: ClipboardPayload, at?: CellRange, request?: PasteRequest) => {
    const cut = cutSource;
    if (!cut) return;
    const target = at ? normalizeRange(at) : pasteTarget();
    const cutSheetIndex = view.sheets.findIndex((sheet) => sheet.id === cut.sheetId);
    // The sheet of the cut is gone; the cut goes with it and the paste stays a paste.
    if (cutSheetIndex < 0) {
      setCutSourceState(null);
      pastePayload(payload, at, request);
      return;
    }
    let moved: SheetMeta[];
    try {
      moved = engine.movePayload(activeSheetIndex, target, payload, cutSheetIndex, cut.range, request);
    } catch (error) {
      // Beyond the sheet limits or over a merged cell: the cut stands, nothing moved.
      options.report(error);
      return;
    }
    options.commit(moved);
    setCutSourceState(null);
    // The selection names the cells the move really wrote: one block, however wide
    // the selection around it was.
    const area = moveTargetBounds(payload, target, request?.transpose ?? false) ?? target;
    options.selectRange({
      start: { row: area.minRow, col: area.minCol },
      end: { row: area.maxRow, col: area.maxCol },
    });
    options.syncFormulaBar();
  };

  const handlePaste = (text?: string, target?: CellRange) => {
    const clipboard = internalClipboardRef.current;
    const external = text && text.length > 0 ? text : undefined;
    // A paste that carries the text of our own copy keeps the formulas and the look.
    if (clipboard && (!external || external === clipboard.tsv)) {
      // A cut waits for this paste: it moves the source instead of copying it.
      if (cutSource) moveCut(clipboard.payload, target);
      else pastePayload(clipboard.payload, target);
      return;
    }
    if (!external) return;
    // A paste of a foreign copy breaks the cut: the source keeps its cells.
    setCutSourceState(null);
    pasteText(external, target);
  };

  /** A paste that starts outside the keyboard of the grid, which reads the system itself: the menu asks for what the system holds now. */
  const handlePasteFromClipboard = (target?: CellRange) =>
    readClipboardText((text) => handlePaste(text, target));

  const pastePayload = (payload: ClipboardPayload, at?: CellRange, request?: PasteRequest) => {
    // A copy under a filter can hold nothing visible; a paste of it writes nothing.
    if (payload.rows < 1 || payload.cols < 1) return;
    const target = at ? normalizeRange(at) : pasteTarget();
    let pasted: SheetMeta[];
    try {
      pasted = engine.pastePayload(activeSheetIndex, target, payload, request);
    } catch (error) {
      // Beyond the sheet limits or over a merged cell: nothing is written.
      options.report(error);
      return;
    }
    options.commit(pasted);
    const area = pastedBounds(payload, target, request?.transpose ?? false);
    options.selectRange({
      start: { row: area.minRow, col: area.minCol },
      end: { row: area.maxRow, col: area.maxCol },
    });
    options.syncFormulaBar();
  };

  /**
   * A paste special: the values of the copy alone, its look alone, or the copy
   * mirrored. Only a copy of the grid carries a look; a copy of another program comes
   * in as plain text and has nothing to choose from.
   *
   * A cut waits for this paste the way it waits for the plain one: the chosen aspects
   * move and the source is emptied, in one step of the history, and no cut stands
   * after it.
   */
  const handlePasteSpecial = (request: PasteRequest, at?: CellRange) => {
    const clipboard = internalClipboardRef.current;
    if (!clipboard) return;
    if (cutSource) moveCut(clipboard.payload, at, request);
    else pastePayload(clipboard.payload, at, request);
  };

  const pasteText = (text: string, at?: CellRange) => {
    const lines = splitPasteLines(text);
    if (lines.length === 0) return;
    const width = lines.reduce((widest, line) => Math.max(widest, line.split('\t').length), 1);
    const target = at ? normalizeRange(at) : pasteTarget();
    let pasted: SheetMeta[];
    try {
      pasted = engine.pasteBlock(activeSheetIndex, target.minRow, target.minCol, text);
    } catch (error) {
      // Beyond the sheet limits: nothing is written.
      options.report(error);
      return;
    }
    options.commit(pasted);
    const sheet = pasted[activeSheetIndex];
    if (sheet) {
      options.selectRange({
        start: { row: target.minRow, col: target.minCol },
        end: clampToSheet(
          { row: target.minRow + lines.length - 1, col: target.minCol + width - 1 },
          sheet
        ),
      });
    }
    options.syncFormulaBar();
  };

  /** Writing into a cell of the cut's source breaks the cut; the write itself still happens. */
  const breakCut = (range: CellRange) => {
    if (cutOnSheet(range)) setCutSourceState(null);
  };

  /** A step taken back may change the cells a cut points at, so the cut goes with it. */
  const clearCut = () => setCutSourceState(null);

  /**
   * Forgets the copy the grid holds and the cut that waited for it. The copy keeps the cells
   * of a workbook in the memory of the page, so it goes with the workbook when that is wiped.
   * The text the system clipboard took is not the page's to take back.
   */
  const forgetCopy = () => {
    internalClipboardRef.current = null;
    setClipboardInfo(null);
    setCutSourceState(null);
  };

  return {
    handleCopy,
    handleCut,
    handlePaste,
    handlePasteFromClipboard,
    handlePasteSpecial,
    /** The cut that waits for its paste, or `null` when none stands. */
    cutSource,
    cancelCut: clearCut,
    breakCut,
    clearCut,
    forgetCopy,
    /** What the grid holds in its clipboard, or `null` when it holds no copy. */
    clipboardInfo,
  };
}
