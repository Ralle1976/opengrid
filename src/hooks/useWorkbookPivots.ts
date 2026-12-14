import { useEffect } from 'react';
import { PivotRefusalError } from '../engine/pivot/pivotRules';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { CellRange, SheetMeta } from '../types/grid';
import type { Messages } from '../i18n/messages';
import {
  definitionFromDialog,
  describePivotForm,
  pivotTextsOf,
  refusalSentence,
} from './pivotFormDescribe';
import type { PivotDialogState } from './pivotFormDescribe';

interface UseWorkbookPivotsOptions {
  engine: WorkbookEngine;
  sheets: SheetMeta[];
  activeSheetIndex: number;
  selection: CellRange;
  /** Turns the engine's codes into the sentences the user reads. */
  t: (key: keyof Messages, vars?: Record<string, string | number>) => string;
  /** Takes over the sheets an operation changed. */
  commit: (sheets: SheetMeta[]) => SheetMeta[];
  /** Says what was done. */
  confirm: (text: string) => void;
  /** Says why a pivot could not be built. */
  show: (text: string) => void;
  /** Shows an unexpected problem. */
  report: (error: unknown) => void;
  /** Goes to the sheet the pivot was built into. */
  setActiveSheetIndex: (index: number) => void;
  /** The form of the pivot, its fields and its refusal, or null while it is closed. */
  pivotDialog: PivotDialogState | null;
  setPivotDialog: (dialog: PivotDialogState | null) => void;
  closePivotDialog: () => void;
}

/**
 * The pivots of the workbench: when the form's command rests, where a refresh finds
 * its sheet, and how a pivot is built and built again — the rest of the workbench
 * only reads the four doors this returns.
 */
export function useWorkbookPivots(options: UseWorkbookPivotsOptions) {
  const { engine, sheets, activeSheetIndex, selection, t } = options;

  // A pivot needs a label and a value: a marking of one cell holds at most one of them,
  // so the command that opens the form rests until the marking holds several cells.
  const getPivotDisabled = () => {
    const { start, end } = selection;
    return start.row === end.row && start.col === end.col;
  };
  // Track target pivot sheet for 1-click refresh: prefer the active sheet when it is a pivot,
  // then pivots reading the active source sheet, then any pivot sheet in the workbook.
  const findTargetPivotSheetIndex = (sheetIndex: number): number => {
    if (sheets[sheetIndex]?.pivot) return sheetIndex;
    const activeName = sheets[sheetIndex]?.name;
    const linked = activeName ? sheets.findIndex((s) => s.pivot?.source.sheetName === activeName) : -1;
    if (linked !== -1) return linked;
    return sheets.findIndex((s) => Boolean(s.pivot));
  };
  const getPivotRefreshDisabled = () => findTargetPivotSheetIndex(activeSheetIndex) === -1;

  // The words of a pivot sheet that no cell of the source spells are said in the language
  // of the interface: the engine's own are English.
  const pivotTexts = pivotTextsOf(t);

  // The form is kept in step with what its source holds now: the fields it offers and the
  // reason it cannot build yet. One pass settles it, and the guard keeps the settling from
  // settling itself again.
  useEffect(() => {
    const pivot = options.pivotDialog;
    if (!pivot?.open) return;
    const described = describePivotForm(pivot, engine, sheets.map((sheet) => sheet.name), t);
    if (
      described.refusal === pivot.refusal &&
      JSON.stringify(described.availableFields) === JSON.stringify(pivot.availableFields)
    ) {
      return;
    }
    options.setPivotDialog({ ...pivot, ...described });
  });

  /** Builds the pivot of a sheet again from its source; a refusal is said, nothing is written. */
  const refreshPivotSheet = (sheetIndex: number) => {
    const targetIndices = sheets[sheetIndex]?.pivot
      ? [sheetIndex]
      : (() => {
          const activeName = sheets[sheetIndex]?.name;
          const linked = activeName
            ? sheets.reduce<number[]>((acc, s, idx) => {
                if (s.pivot?.source.sheetName === activeName) acc.push(idx);
                return acc;
              }, [])
            : [];
          if (linked.length > 0) return linked;
          const first = sheets.findIndex((s) => Boolean(s.pivot));
          return first === -1 ? [] : [first];
        })();
    if (targetIndices.length === 0) return;

    let lastSheets = sheets;
    let currentTarget = targetIndices[0];
    try {
      for (const idx of targetIndices) {
        currentTarget = idx;
        lastSheets = engine.pivots.refresh(idx, pivotTexts);
      }
      options.commit(lastSheets);
      const names = targetIndices.map((idx) => lastSheets[idx]?.name ?? '').filter(Boolean).join(', ');
      options.confirm(t('pivot.refreshedNotice', { name: names || 'Pivot' }));
    } catch (error) {
      if (error instanceof PivotRefusalError) {
        options.show(
          refusalSentence(
            error.refusal,
            sheets[currentTarget]?.name ?? '',
            sheets[currentTarget]?.pivot ?? null,
            engine,
            t
          )
        );
      } else {
        options.report(error);
      }
    }
  };

  /** Builds the pivot the form stands for into a new sheet, and goes to it. */
  const handleCreatePivot = () => {
    const pivot = options.pivotDialog;
    if (!pivot) return;
    const definition = definitionFromDialog(pivot, sheets.map((sheet) => sheet.name));
    if (!definition) {
      options.show(t('pivot.refuse.invalidSource'));
      return;
    }
    try {
      const added = engine.pivots.insert(pivot.target.trim(), definition, pivotTexts);
      options.commit(added);
      options.setActiveSheetIndex(added.length - 1);
      options.closePivotDialog();
    } catch (error) {
      if (error instanceof PivotRefusalError) {
        options.show(refusalSentence(error.refusal, pivot.target, definition, engine, t));
      } else {
        options.report(error);
      }
    }
  };

  return {
    getPivotDisabled,
    getPivotRefreshDisabled,
    /** Builds a pivot sheet again from its source. */
    refreshPivot: refreshPivotSheet,
    /** Builds the pivot the form stands for. */
    handleCreatePivot,
  };
}
