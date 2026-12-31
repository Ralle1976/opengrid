import { useCallback } from 'react';
import type { SheetMeta } from '../types/grid';
import type { WorkbookEngine } from '../engine/workbookEngine';
import { SheetNameError } from '../engine/sheetNames';
import { sheetNameMessage } from '../i18n/engineMessages';
import type { Locale, Messages } from '../i18n/messages';
import { firstVisibleSheetIndex } from './sessionRestore';

interface UseSheetListOptions {
  engine: WorkbookEngine;
  sheets: SheetMeta[];
  activeSheetIndex: number;
  /** Turns the engine's codes into the sentences the user reads. */
  t: (key: keyof Messages, vars?: Record<string, string | number>) => string;
  /** Shows why an operation was refused. */
  report: (error: unknown) => void;
  /** Takes over the sheets an operation changed. */
  commit: (sheets: SheetMeta[]) => SheetMeta[];
  /** Moves the cursor to a sheet and makes it the selection. */
  selectSheet: (index: number) => void;
  locale: Locale;
}

/**
 * The sheets of the workbook: adding, renaming, copying, moving and taking them away.
 * Every change of the sheet list is a step of the undo history, so it can be taken back.
 */
export function useSheetList(options: UseSheetListOptions) {
  const { engine, sheets, activeSheetIndex, t, report, commit, selectSheet } = options;

  const handleAddSheet = useCallback(() => {
    try {
      const next = commit(engine.addSheet());
      selectSheet(next.length - 1);
    } catch (error) {
      report(error);
    }
  }, [commit, engine, report, selectSheet]);

  const handleRenameSheet = useCallback(
    (index: number, name: string) => {
      try {
        commit(engine.renameSheet(index, name));
      } catch (error) {
        // A refused name comes back as a code; the interface says it in its language.
        report(error instanceof SheetNameError ? sheetNameMessage(error.issue, t) : error);
      }
    },
    [commit, engine, report, t]
  );

  const handleDeleteSheet = useCallback(
    (index: number) => {
      try {
        const next = commit(engine.deleteSheet(index));
        const candidate = Math.min(activeSheetIndex, next.length - 1);
        selectSheet(next[candidate]?.hidden ? firstVisibleSheetIndex(next) : candidate);
      } catch (error) {
        // A locked sheet is not deleted; the interface says so in its language.
        report(error);
      }
    },
    [activeSheetIndex, commit, engine, report, selectSheet]
  );

  const handleDuplicateSheet = useCallback(
    (index: number) => {
      try {
        const next = commit(engine.duplicateSheet(index));
        selectSheet(next.length - 1);
      } catch (error) {
        report(error);
      }
    },
    [commit, engine, report, selectSheet]
  );

  const handleMoveSheet = useCallback(
    (index: number, direction: 'left' | 'right') => {
      const target = direction === 'left' ? index - 1 : index + 1;
      if (target < 0 || target >= sheets.length) return;
      commit(engine.moveSheet(index, target));
      // The cursor follows the sheet that moved.
      if (activeSheetIndex === index) selectSheet(target);
    },
    [activeSheetIndex, commit, engine, selectSheet, sheets.length]
  );

  return {
    handleAddSheet,
    handleRenameSheet,
    handleDeleteSheet,
    handleDuplicateSheet,
    handleMoveSheet,
  };
}
