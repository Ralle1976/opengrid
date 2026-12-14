import { useMemo, useState } from 'react';
import { findCells, replaceAllInSheet, replaceCellMatch } from '../engine/findReplace';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { CellAddress } from '../types/grid';

interface FindReplaceOptions {
  engine: WorkbookEngine;
  activeSheetIndex: number;
  activeCell: CellAddress;
  /** Changes whenever a cell was edited, so the match list is recomputed. */
  version: number;
  /** Moves the cursor onto a match. */
  select: (addr: CellAddress) => void;
  /** Marks the replace as a change that must be saved. */
  changed: () => void;
  /** Shows a replaced cell's new content in the formula bar. */
  refreshFormulaBar: (addr: CellAddress) => void;
}

/** Find and replace within the active sheet. The list of matches follows the sheet as it changes. */
export function useFindReplace({
  engine,
  activeSheetIndex,
  activeCell,
  version,
  select,
  changed,
  refreshFormulaBar,
}: FindReplaceOptions) {
  const [showFind, setShowFind] = useState(false);
  const [showReplace, setShowReplace] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);

  // The rows the filter and the manual hiding keep out of sight are neither searched nor
  // rewritten. They follow the cells, so they are read again at every search instead of being kept.
  const hiddenRows = () => engine.effectiveHiddenRows(activeSheetIndex);

  const matches = useMemo(
    () =>
      showFind && findQuery
        ? findCells(engine, activeSheetIndex, findQuery, matchCase, hiddenRows())
        : [],
    [engine, activeSheetIndex, showFind, findQuery, matchCase, version]
  );

  const jumpToMatch = (index: number, list: CellAddress[] = matches) => {
    if (list.length === 0) return;
    const wrapped = ((index % list.length) + list.length) % list.length;
    setCurrentMatchIndex(wrapped);
    select(list[wrapped]);
  };

  const handleFindQueryChange = (query: string) => {
    setFindQuery(query);
    setCurrentMatchIndex(0);
    const nextMatches = query ? findCells(engine, activeSheetIndex, query, matchCase, hiddenRows()) : [];
    if (nextMatches.length > 0) select(nextMatches[0]);
  };

  const handleReplaceOne = () => {
    if (matches.length === 0) return;
    const index = Math.min(currentMatchIndex, matches.length - 1);
    const target = matches[index];
    const replaced = replaceCellMatch(engine, activeSheetIndex, target, findQuery, replaceText, matchCase);
    if (!replaced) return;
    changed();
    refreshFormulaBar(target);
    const remaining = findCells(engine, activeSheetIndex, findQuery, matchCase, hiddenRows());
    if (remaining.length > 0) jumpToMatch(index, remaining);
    else setCurrentMatchIndex(0);
  };

  const handleReplaceAll = () => {
    if (!findQuery) return;
    const count = replaceAllInSheet(
      engine,
      activeSheetIndex,
      findQuery,
      replaceText,
      matchCase,
      hiddenRows()
    );
    if (count > 0) {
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
    findMatches: matches,
    currentMatchIndex,
    handleFindQueryChange,
    handleFindNext: () => jumpToMatch(currentMatchIndex + 1),
    handleFindPrev: () => jumpToMatch(currentMatchIndex - 1),
    handleReplaceOne,
    handleReplaceAll,
    openFind: () => setShowFind(true),
    openReplace: () => {
      setShowFind(true);
      setShowReplace(true);
    },
  };
}
