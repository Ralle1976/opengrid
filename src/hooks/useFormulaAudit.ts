import { useCallback, useMemo, useState } from 'react';
import { formatCellRef } from '../engine/address';
import { auditCellKey, cellAuditRoleOf, resolveErrorCode } from '../engine/formulaAudit';
import type { FormulaLocale } from '../engine/formulaLocale';
import { sheetPrefix } from '../engine/sheetNames';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type {
  AuditOverlayRole,
  FormulaErrorCode,
  FormulaErrorDiagnostic,
  FormulaTraceResult,
  WorkbookAuditSummary,
} from '../types/formulaAudit';
import type { CellAddress } from '../types/grid';

export type AuditTraceDirection = 'both' | 'precedents' | 'dependents';

export interface SelectedCellSummary {
  sheetIndex: number;
  sheetName: string;
  row: number;
  col: number;
  address: string;
  qualifiedAddress: string;
  formula?: string;
  displayValue: string;
  errorCode: FormulaErrorCode | null;
}

export interface UseFormulaAuditOptions {
  engine: WorkbookEngine;
  activeSheetIndex: number;
  activeCell: CellAddress;
  version: number;
  locale: FormulaLocale;
  select: (cell: CellAddress) => void;
  setActiveSheetIndex: (index: number) => void;
  syncFormulaBar: (sheetIdx: number, addr: CellAddress) => void;
  commitOpenEdit?: () => void;
}

export function useFormulaAudit({
  engine,
  activeSheetIndex,
  activeCell,
  version,
  locale,
  select,
  setActiveSheetIndex,
  syncFormulaBar,
  commitOpenEdit,
}: UseFormulaAuditOptions) {
  const [auditOpen, setAuditOpen] = useState(false);
  const [traceMode, setTraceMode] = useState<AuditTraceDirection>('both');
  const [traceTarget, setTraceTarget] = useState<{
    sheetIndex: number;
    row: number;
    col: number;
  } | null>(null);

  const workbookAudit: WorkbookAuditSummary = useMemo(
    () => engine.auditWorkbook(),
    [engine, version, locale]
  );

  const workbookErrors: FormulaErrorDiagnostic[] = workbookAudit.errors;

  const errorCellKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const err of workbookErrors) {
      keys.add(auditCellKey(err.sheetIndex, err.row, err.col));
    }
    return keys;
  }, [workbookErrors]);

  const activeTrace: FormulaTraceResult | null = useMemo(() => {
    if (!traceTarget) return null;
    if (traceTarget.sheetIndex < 0 || traceTarget.sheetIndex >= engine.getSheets().length) {
      return null;
    }
    try {
      return engine.traceCell(traceTarget.sheetIndex, traceTarget.row, traceTarget.col);
    } catch {
      return null;
    }
  }, [engine, traceTarget, version, locale]);

  const selectedCell: SelectedCellSummary = useMemo(() => {
    const sheetName = engine.getSheets()[activeSheetIndex]?.name ?? 'Sheet1';
    const address = formatCellRef(activeCell.row, activeCell.col);
    const input = engine.getDisplayInput(activeSheetIndex, activeCell.row, activeCell.col, locale);
    const displayValue = engine.cellDisplay(activeSheetIndex, activeCell.row, activeCell.col);
    const errorCode = resolveErrorCode(
      engine.getEvaluatedValue(activeSheetIndex, activeCell.row, activeCell.col)
    );
    return {
      sheetIndex: activeSheetIndex,
      sheetName,
      row: activeCell.row,
      col: activeCell.col,
      address,
      qualifiedAddress: `${sheetPrefix(sheetName)}${address}`,
      formula: input.startsWith('=') ? input : undefined,
      displayValue,
      errorCode,
    };
  }, [engine, activeSheetIndex, activeCell.row, activeCell.col, version, locale]);

  const overlayTrace: FormulaTraceResult | null = useMemo(() => {
    if (!activeTrace) return null;
    if (traceMode === 'both') return activeTrace;
    return {
      ...activeTrace,
      precedents: traceMode === 'precedents' ? activeTrace.precedents : [],
      precedentRanges: traceMode === 'precedents' ? activeTrace.precedentRanges : [],
      dependents: traceMode === 'dependents' ? activeTrace.dependents : [],
      dependentRanges: traceMode === 'dependents' ? activeTrace.dependentRanges : [],
    };
  }, [activeTrace, traceMode]);

  const toggleAuditPanel = useCallback(() => {
    setAuditOpen((prev) => !prev);
  }, []);

  const openAuditPanel = useCallback(() => {
    setAuditOpen(true);
  }, []);

  const closeAuditPanel = useCallback(() => {
    setAuditOpen(false);
  }, []);

  const traceSelection = useCallback(
    (mode: AuditTraceDirection = 'both') => {
      commitOpenEdit?.();
      setTraceMode(mode);
      setTraceTarget({
        sheetIndex: activeSheetIndex,
        row: activeCell.row,
        col: activeCell.col,
      });
      setAuditOpen(true);
    },
    [commitOpenEdit, activeSheetIndex, activeCell.row, activeCell.col]
  );

  const tracePrecedents = useCallback(() => traceSelection('precedents'), [traceSelection]);
  const traceDependents = useCallback(() => traceSelection('dependents'), [traceSelection]);
  const traceBoth = useCallback(() => traceSelection('both'), [traceSelection]);
  const clearTrace = useCallback(() => setTraceTarget(null), []);

  const jumpToAuditCell = useCallback(
    (sheetIndex: number, row: number, col: number) => {
      commitOpenEdit?.();
      if (sheetIndex !== activeSheetIndex) {
        setActiveSheetIndex(sheetIndex);
      }
      const target = { row, col };
      select(target);
      syncFormulaBar(sheetIndex, target);
    },
    [commitOpenEdit, activeSheetIndex, setActiveSheetIndex, select, syncFormulaBar]
  );

  const auditRoleAt = useCallback(
    (row: number, col: number): AuditOverlayRole | undefined => {
      if (!auditOpen && !overlayTrace) return undefined;
      return cellAuditRoleOf(
        overlayTrace,
        activeSheetIndex,
        row,
        col,
        auditOpen ? errorCellKeys : undefined
      );
    },
    [auditOpen, overlayTrace, activeSheetIndex, errorCellKeys]
  );

  return {
    auditOpen,
    setAuditOpen,
    traceMode,
    setTraceMode,
    traceTarget,
    activeTrace,
    selectedCell,
    workbookAudit,
    workbookErrors,
    errorCount: workbookAudit.totalErrors,
    toggleAuditPanel,
    openAuditPanel,
    closeAuditPanel,
    traceSelection,
    tracePrecedents,
    traceDependents,
    traceBoth,
    clearTrace,
    jumpToAuditCell,
    auditRoleAt,
  };
}
