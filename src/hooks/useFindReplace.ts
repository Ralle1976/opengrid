import { useEffect, useMemo, useState } from 'react';
import { replaceAllInSheet, replaceCellMatch } from '../engine/findReplace';
import type { FormulaLocale } from '../engine/formulaLocale';
import {
  estimateSearchCellCount,
  searchWorkbook,
  searchWorkbookAsync,
  type SearchScope,
  type WorkbookSearchMatch,
  type WorkbookSearchResult,
} from '../engine/workbookSearch';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { CellAddress, CellRange } from '../types/grid';

const SYNC_CELL_THRESHOLD = 10000;

interface FindReplaceOptions {
  engine: WorkbookEngine;
  activeSheetIndex: number;
  activeCell: CellAddress;
  /** Changes whenever a cell was edited, so the match list is recomputed. */
  version: number;
  locale?: FormulaLocale;
  /** Moves the cursor onto a match on the active sheet. */
  select: (addr: CellAddress) => void;
  setActiveSheetIndex?: (index: number) => void;
  setActiveCell?: (addr: CellAddress) => void;
  setSelection?: (range: CellRange) => void;
  syncFormulaBar?: (sheetIndex: number, addr: CellAddress) => void;
  /** Marks the replace as a change that must be saved. */
  changed: () => void;
  /** Shows a replaced cell's new content in the formula bar. */
  refreshFormulaBar: (addr: CellAddress) => void;
  /** Shows why a replacement was refused - a locked cell, or a rule of the cell. */
  report: (error: unknown) => void;
}

/** Find and replace across the active sheet or entire workbook (values, formulas, defined names). */
export function useFindReplace({
  engine,
  activeSheetIndex,
  activeCell,
  version,
  locale = 'en',
  select,
  setActiveSheetIndex,
  setActiveCell,
  setSelection,
  syncFormulaBar,
  changed,
  refreshFormulaBar,
  report,
}: FindReplaceOptions) {
  const [showFind, setShowFind] = useState(false);
  const [showReplace, setShowReplace] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [searchScope, setSearchScope] = useState<SearchScope>('sheet');
  const [searchInFormulas, setSearchInFormulas] = useState(true);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [asyncResult, setAsyncResult] = useState<WorkbookSearchResult>({ matches: [], truncated: false });

  const estimatedCells = useMemo(
    () => (showFind && findQuery ? estimateSearchCellCount(engine, searchScope, activeSheetIndex) : 0),
    [engine, showFind, findQuery, searchScope, activeSheetIndex, version]
  );

  const isAsyncSearch = showFind && Boolean(findQuery) && estimatedCells > SYNC_CELL_THRESHOLD;

  const syncResult = useMemo<WorkbookSearchResult>(() => {
    if (!showFind || !findQuery || isAsyncSearch) return { matches: [], truncated: false };
    return searchWorkbook(engine, findQuery, {
      scope: searchScope,
      activeSheetIndex,
      matchCase,
      searchInFormulas,
      searchInNames: true,
      locale,
    });
  }, [engine, showFind, findQuery, isAsyncSearch, searchScope, activeSheetIndex, matchCase, searchInFormulas, locale, version]);

  useEffect(() => {
    if (!isAsyncSearch) return;
    let cancelled = false;
    void searchWorkbookAsync(
      engine,
      findQuery,
      {
        scope: searchScope,
        activeSheetIndex,
        matchCase,
        searchInFormulas,
        searchInNames: true,
        locale,
      },
      () => cancelled
    ).then((result) => {
      if (!cancelled) setAsyncResult(result);
    });
    return () => {
      cancelled = true;
    };
  }, [engine, isAsyncSearch, findQuery, searchScope, activeSheetIndex, matchCase, searchInFormulas, locale, version]);

  const searchResult = isAsyncSearch ? asyncResult : syncResult;
  const workbookMatches = searchResult.matches;

  const safeIndex = workbookMatches.length === 0 ? 0 : Math.min(currentMatchIndex, workbookMatches.length - 1);
  const activeMatch = workbookMatches[safeIndex] ?? null;

  const activeSheetMatches = useMemo(
    () => workbookMatches.filter((m) => m.sheetIndex === activeSheetIndex),
    [workbookMatches, activeSheetIndex]
  );

  const findMatches = useMemo<CellAddress[]>(
    () => activeSheetMatches.map((m) => ({ row: m.row, col: m.col })),
    [activeSheetMatches]
  );

  const activeSheetMatchIndex = useMemo(() => {
    if (!activeMatch || activeMatch.sheetIndex !== activeSheetIndex) return -1;
    return activeSheetMatches.indexOf(activeMatch);
  }, [activeMatch, activeSheetIndex, activeSheetMatches]);

  const focusMatch = (match: WorkbookSearchMatch) => {
    const start: CellAddress = { row: match.row, col: match.col };
    const end: CellAddress = {
      row: match.endRow ?? match.row,
      col: match.endCol ?? match.col,
    };
    if (match.sheetIndex !== activeSheetIndex && setActiveSheetIndex && setActiveCell && setSelection && syncFormulaBar) {
      setActiveSheetIndex(match.sheetIndex);
      setActiveCell(start);
      setSelection({ start, end });
      syncFormulaBar(match.sheetIndex, start);
      return;
    }
    if (setActiveCell && setSelection && syncFormulaBar && (end.row !== start.row || end.col !== start.col)) {
      setActiveCell(start);
      setSelection({ start, end });
      syncFormulaBar(activeSheetIndex, start);
      return;
    }
    select(start);
  };

  const jumpToMatch = (index: number, list: WorkbookSearchMatch[] = workbookMatches) => {
    if (list.length === 0) return;
    const wrapped = ((index % list.length) + list.length) % list.length;
    setCurrentMatchIndex(wrapped);
    focusMatch(list[wrapped]);
  };

  const runImmediateSync = (query: string, scope = searchScope, formulas = searchInFormulas, cased = matchCase) =>
    query
      ? searchWorkbook(engine, query, {
          scope,
          activeSheetIndex,
          matchCase: cased,
          searchInFormulas: formulas,
          searchInNames: true,
          locale,
        }).matches
      : [];

  const handleFindQueryChange = (query: string) => {
    setFindQuery(query);
    setCurrentMatchIndex(0);
    if (query && estimateSearchCellCount(engine, searchScope, activeSheetIndex) <= SYNC_CELL_THRESHOLD) {
      const nextMatches = runImmediateSync(query);
      if (nextMatches.length > 0) focusMatch(nextMatches[0]);
    }
  };

  const handleToggleSearchScope = () => {
    const nextScope: SearchScope = searchScope === 'sheet' ? 'workbook' : 'sheet';
    setSearchScope(nextScope);
    setCurrentMatchIndex(0);
    if (findQuery && estimateSearchCellCount(engine, nextScope, activeSheetIndex) <= SYNC_CELL_THRESHOLD) {
      const nextMatches = runImmediateSync(findQuery, nextScope);
      if (nextMatches.length > 0) focusMatch(nextMatches[0]);
    }
  };

  const handleToggleSearchInFormulas = () => {
    const next = !searchInFormulas;
    setSearchInFormulas(next);
    setCurrentMatchIndex(0);
  };

  const handleReplaceOne = () => {
    if (workbookMatches.length === 0) return;
    const targetMatch = workbookMatches[safeIndex];
    if (!targetMatch || targetMatch.kind === 'name') return;
    const targetAddr: CellAddress = { row: targetMatch.row, col: targetMatch.col };
    try {
      const replaced = replaceCellMatch(
        engine,
        targetMatch.sheetIndex,
        targetAddr,
        findQuery,
        replaceText,
        matchCase
      );
      if (!replaced) return;
    } catch (error) {
      report(error);
      return;
    }
    changed();
    if (syncFormulaBar) syncFormulaBar(targetMatch.sheetIndex, targetAddr);
    else refreshFormulaBar(targetAddr);
    const remaining = runImmediateSync(findQuery);
    if (remaining.length > 0) jumpToMatch(safeIndex, remaining);
    else setCurrentMatchIndex(0);
  };

  const handleReplaceAll = () => {
    if (!findQuery) return;
    const sheets = engine.getSheets();
    const indices = searchScope === 'workbook' ? sheets.map((_, i) => i) : [activeSheetIndex];
    let total = 0;
    try {
      for (const sIdx of indices) {
        total += replaceAllInSheet(
          engine,
          sIdx,
          findQuery,
          replaceText,
          matchCase,
          engine.effectiveHiddenRows(sIdx)
        );
      }
    } catch (error) {
      report(error);
    }
    if (total > 0) {
      changed();
      refreshFormulaBar(activeCell);
      setCurrentMatchIndex(0);
    }
  };

  return {
    showFind,
    setShowFind,
    showReplace,
    setShowReplace,
    findQuery,
    replaceText,
    setReplaceText,
    matchCase,
    setMatchCase,
    searchScope,
    setSearchScope,
    toggleSearchScope: handleToggleSearchScope,
    searchInFormulas,
    setSearchInFormulas,
    toggleSearchInFormulas: handleToggleSearchInFormulas,
    findMatches,
    workbookMatches,
    activeMatch,
    activeSheetMatchIndex,
    searchTruncated: searchResult.truncated,
    currentMatchIndex: safeIndex,
    handleFindQueryChange,
    handleFindNext: () => jumpToMatch(safeIndex + 1),
    handleFindPrev: () => jumpToMatch(safeIndex - 1),
    jumpToWorkbookMatch: (index: number) => jumpToMatch(index),
    handleReplaceOne,
    handleReplaceAll,
    openFind: () => setShowFind(true),
    openWorkbookFind: () => {
      setSearchScope('workbook');
      setCurrentMatchIndex(0);
      setShowFind(true);
    },
    openReplace: () => {
      setShowFind(true);
      setShowReplace(true);
    },
  };
}
