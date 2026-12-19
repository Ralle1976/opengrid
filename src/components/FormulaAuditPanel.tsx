import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  CheckCircle2,
  Crosshair,
  Eraser,
  Hash,
  HelpCircle,
  Layers,
  Link2Off,
  RefreshCw,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { AuditTraceDirection, SelectedCellSummary } from '../hooks/useFormulaAudit';
import type {
  AuditNodeRef,
  AuditRangeRef,
  FormulaErrorCode,
  FormulaErrorDiagnostic,
  FormulaTraceResult,
} from '../types/formulaAudit';

export interface FormulaAuditPanelProps {
  selectedCell: SelectedCellSummary;
  activeTrace: FormulaTraceResult | null;
  traceMode: AuditTraceDirection;
  workbookErrors: FormulaErrorDiagnostic[];
  returnFocusRef: React.RefObject<HTMLElement | null>;
  onTracePrecedents: () => void;
  onTraceDependents: () => void;
  onTraceBoth: () => void;
  onClearTrace: () => void;
  onJumpToCell: (sheetIndex: number, row: number, col: number) => void;
  onClose: () => void;
}

const ERROR_FALLBACKS: Record<FormulaErrorCode, { glyph: string; reason: string; hint: string }> = {
  '#REF!': { glyph: '◆', reason: 'A cell or sheet reference is invalid or was deleted.', hint: 'Check deleted rows, columns, or missing sheet names.' },
  '#DIV/0!': { glyph: '⊘', reason: 'The formula divides by zero or an empty cell.', hint: 'Guard the divisor with IF(B1=0, 0, ...) or IFERROR.' },
  '#VALUE!': { glyph: '▲', reason: 'An argument or operand has the wrong data type.', hint: 'Verify text is not passed where a number is expected.' },
  '#NAME?': { glyph: '?', reason: 'A function name or defined name is unrecognized.', hint: 'Check function spelling, locale, or defined names.' },
  '#CYCLE!': { glyph: '↻', reason: 'The formula refers back to itself directly or indirectly.', hint: 'Break the circular dependency between the highlighted cells.' },
  '#N/A': { glyph: '◇', reason: 'A lookup value was not found or #N/A was returned.', hint: 'Verify lookup keys, match mode, or wrap with IFNA.' },
  '#NUM!': { glyph: '#', reason: 'A numeric calculation is out of valid domain.', hint: 'Check negative roots, logarithms, or extreme arguments.' },
  '#NULL!': { glyph: '∅', reason: 'The formula has a syntax error or empty intersection.', hint: 'Check range separators, parentheses, and arguments.' },
};

function renderErrorIcon(code: FormulaErrorCode) {
  switch (code) {
    case '#REF!':
      return <Link2Off size={13} aria-hidden="true" />;
    case '#DIV/0!':
      return <Ban size={13} aria-hidden="true" />;
    case '#CYCLE!':
      return <RefreshCw size={13} aria-hidden="true" />;
    case '#NAME?':
    case '#N/A':
      return <HelpCircle size={13} aria-hidden="true" />;
    case '#NUM!':
      return <Hash size={13} aria-hidden="true" />;
    default:
      return <AlertTriangle size={13} aria-hidden="true" />;
  }
}

function handleListArrowNav(event: React.KeyboardEvent<HTMLDivElement>) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
  if (items.length <= 1) return;
  const idx = items.indexOf(document.activeElement as HTMLButtonElement);
  if (idx < 0) return;
  event.preventDefault();
  const nextIdx = event.key === 'ArrowDown' ? (idx + 1) % items.length : (idx - 1 + items.length) % items.length;
  items[nextIdx]?.focus();
}

export const FormulaAuditPanel: React.FC<FormulaAuditPanelProps> = ({
  selectedCell,
  activeTrace,
  traceMode,
  workbookErrors,
  returnFocusRef,
  onTracePrecedents,
  onTraceDependents,
  onTraceBoth,
  onClearTrace,
  onJumpToCell,
  onClose,
}) => {
  const { t } = useI18n();
  const tx = (key: string, fallback: string, vars?: Record<string, string | number>) => {
    const out = t(key, vars);
    return out === key ? fallback : out;
  };

  const closeAndRestoreFocus = () => {
    onClose();
    returnFocusRef.current?.focus();
  };

  const hasTrace = activeTrace !== null;
  const showPrecedents = hasTrace && traceMode !== 'dependents';
  const showDependents = hasTrace && traceMode !== 'precedents';
  const focusAddress = activeTrace ? activeTrace.origin.qualifiedAddress : selectedCell.qualifiedAddress;
  const focusFormula = activeTrace ? activeTrace.localizedFormula : selectedCell.formula;
  const focusValue = activeTrace ? activeTrace.evaluatedDisplay : selectedCell.displayValue;
  const focusError = activeTrace ? activeTrace.errorCode : selectedCell.errorCode;

  const renderNodeChip = (node: AuditNodeRef, kind: 'precedent' | 'dependent') => {
    const targetText = node.crossSheet ? node.qualifiedAddress : node.address;
    return (
      <button
        key={`${kind}:${node.sheetIndex}:${node.row}:${node.col}`}
        type="button"
        className={`og-audit-chip is-${kind}`}
        aria-label={tx('formulaAudit.jumpTo', `Jump to ${node.qualifiedAddress}`, { target: node.qualifiedAddress })}
        onClick={() => onJumpToCell(node.sheetIndex, node.row, node.col)}
      >
        <span className="og-audit-chip-main">
          {kind === 'precedent' ? <ArrowLeft size={12} aria-hidden="true" /> : <ArrowRight size={12} aria-hidden="true" />}
          <span className="og-audit-chip-addr">{targetText}</span>
          {node.crossSheet && <span className="og-audit-tag">{tx('formulaAudit.crossSheetTag', 'Sheet')}</span>}
          {node.viaName && <span className="og-audit-tag">{node.viaName}</span>}
        </span>
        <span className="og-audit-chip-val">{node.displayValue || '∅'}</span>
      </button>
    );
  };

  const renderRangeChip = (range: AuditRangeRef, kind: 'precedent' | 'dependent') => (
    <button
      key={`${kind}-range:${range.sheetIndex}:${range.qualifiedRange}`}
      type="button"
      className={`og-audit-chip is-range is-${kind}`}
      aria-label={tx('formulaAudit.jumpTo', `Jump to ${range.qualifiedRange}`, { target: range.qualifiedRange })}
      onClick={() => onJumpToCell(range.sheetIndex, range.minRow, range.minCol)}
    >
      <span className="og-audit-chip-main">
        <Layers size={12} aria-hidden="true" />
        <span className="og-audit-chip-addr">{range.crossSheet ? range.qualifiedRange : range.rangeRef}</span>
      </span>
      <span className="og-audit-tag">{tx('formulaAudit.rangesHeading', 'Range')}</span>
    </button>
  );

  return (
    <aside
      className="og-inspector-rail og-audit-rail"
      aria-label={tx('formulaAudit.aria', 'Formula Audit Panel')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          closeAndRestoreFocus();
        }
      }}
    >
      <div className="og-inspector-head">
        <div className="og-inspector-title">
          <Crosshair size={14} aria-hidden="true" />
          <span>{tx('formulaAudit.title', 'Formula Audit')}</span>
          <span className="og-inspector-range">{focusAddress}</span>
        </div>
        <button
          type="button"
          className="og-btn og-btn-icon og-audit-close"
          onClick={closeAndRestoreFocus}
          title={tx('formulaAudit.close', 'Close Formula Audit')}
          aria-label={tx('formulaAudit.close', 'Close Formula Audit')}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>

      <div className="og-inspector-body og-audit-body">
        <section className="og-audit-card" aria-label={tx('formulaAudit.selectedCell', 'Selected cell')}>
          <div className="og-audit-cell-meta">
            <span className="og-audit-section-label">{tx('formulaAudit.selectedCell', 'Selected cell')}</span>
            {focusError && (
              <span className="og-audit-severity-badge" data-error-code={focusError}>
                {renderErrorIcon(focusError)}
                <span>{ERROR_FALLBACKS[focusError].glyph}</span>
                <span>{focusError}</span>
              </span>
            )}
          </div>
          <code className="og-audit-formula-box">
            {focusFormula ?? tx('formulaAudit.noFormula', 'Static value or empty cell')}
          </code>
          <div className="og-audit-value-row">
            <span className="og-kv-label">{tx('formulaAudit.valueLabel', 'Evaluated value')}</span>
            <strong className="og-kv-val">{focusValue || '—'}</strong>
          </div>
          <div className="og-audit-actions" role="group" aria-label={tx('formulaAudit.title', 'Formula Audit')}>
            <button
              type="button"
              className={`og-btn og-audit-action ${hasTrace && traceMode === 'precedents' ? 'og-btn-active' : ''}`}
              aria-pressed={hasTrace && traceMode === 'precedents'}
              onClick={onTracePrecedents}
            >
              <ArrowLeft size={12} aria-hidden="true" />
              <span>{tx('formulaAudit.tracePrecedents', 'Precedents')}</span>
            </button>
            <button
              type="button"
              className={`og-btn og-audit-action ${hasTrace && traceMode === 'dependents' ? 'og-btn-active' : ''}`}
              aria-pressed={hasTrace && traceMode === 'dependents'}
              onClick={onTraceDependents}
            >
              <ArrowRight size={12} aria-hidden="true" />
              <span>{tx('formulaAudit.traceDependents', 'Dependents')}</span>
            </button>
            <button
              type="button"
              className={`og-btn og-audit-action ${hasTrace && traceMode === 'both' ? 'og-btn-active' : ''}`}
              aria-pressed={hasTrace && traceMode === 'both'}
              onClick={onTraceBoth}
            >
              <span>{tx('formulaAudit.traceBoth', 'Both')}</span>
            </button>
            <button
              type="button"
              className="og-btn og-audit-action"
              disabled={!hasTrace}
              onClick={onClearTrace}
              aria-label={tx('formulaAudit.clearTrace', 'Clear')}
              title={tx('formulaAudit.clearTrace', 'Clear')}
            >
              <Eraser size={12} aria-hidden="true" />
            </button>
          </div>
        </section>

        {!hasTrace && (
          <p className="og-audit-hint-text">
            {tx('formulaAudit.noTrace', 'Select a cell and trace precedents or dependents to inspect formula links.')}
          </p>
        )}

        {showPrecedents && activeTrace && (
          <section className="og-audit-section">
            <h3 className="og-audit-heading">
              {tx('formulaAudit.precedentsHeading', `Precedents (${activeTrace.precedents.length})`, {
                count: activeTrace.precedents.length,
              })}
            </h3>
            {activeTrace.precedentRanges.length === 0 && activeTrace.precedents.length === 0 ? (
              <p className="og-audit-empty">{tx('formulaAudit.nonePrecedents', 'No precedent cells referenced.')}</p>
            ) : (
              <div className="og-audit-list" onKeyDown={handleListArrowNav}>
                {activeTrace.precedentRanges.map((rg) => renderRangeChip(rg, 'precedent'))}
                {activeTrace.precedents.map((node) => renderNodeChip(node, 'precedent'))}
              </div>
            )}
          </section>
        )}

        {showDependents && activeTrace && (
          <section className="og-audit-section">
            <h3 className="og-audit-heading">
              {tx('formulaAudit.dependentsHeading', `Dependents (${activeTrace.dependents.length})`, {
                count: activeTrace.dependents.length,
              })}
            </h3>
            {activeTrace.dependentRanges.length === 0 && activeTrace.dependents.length === 0 ? (
              <p className="og-audit-empty">{tx('formulaAudit.noneDependents', 'No dependent cells reference this cell.')}</p>
            ) : (
              <div className="og-audit-list" onKeyDown={handleListArrowNav}>
                {activeTrace.dependentRanges.map((rg) => renderRangeChip(rg, 'dependent'))}
                {activeTrace.dependents.map((node) => renderNodeChip(node, 'dependent'))}
              </div>
            )}
          </section>
        )}

        {activeTrace?.truncated && (
          <p className="og-audit-hint-text">
            {tx('formulaAudit.truncated', 'Large range truncated for responsiveness.')}
          </p>
        )}

        <section className="og-audit-section">
          <div className="og-audit-errors-head">
            <h3 className="og-audit-heading">
              {tx('formulaAudit.errorsHeading', `Workbook Errors (${workbookErrors.length})`, {
                count: workbookErrors.length,
              })}
            </h3>
            <span className={`og-audit-count-pill ${workbookErrors.length > 0 ? 'has-errors' : 'is-clean'}`}>
              {workbookErrors.length > 0 ? (
                <AlertTriangle size={11} aria-hidden="true" />
              ) : (
                <CheckCircle2 size={11} aria-hidden="true" />
              )}
              <span>{workbookErrors.length}</span>
            </span>
          </div>

          {workbookErrors.length === 0 ? (
            <p className="og-audit-empty">
              {tx('formulaAudit.noErrors', 'No formula errors detected across the workbook.')}
            </p>
          ) : (
            <div className="og-audit-list" onKeyDown={handleListArrowNav}>
              {workbookErrors.map((err) => {
                const fb = ERROR_FALLBACKS[err.code];
                return (
                  <button
                    key={`${err.sheetIndex}:${err.row}:${err.col}`}
                    type="button"
                    className="og-audit-error-card"
                    aria-label={tx('formulaAudit.jumpTo', `Jump to ${err.qualifiedAddress}`, {
                      target: err.qualifiedAddress,
                    })}
                    onClick={() => onJumpToCell(err.sheetIndex, err.row, err.col)}
                  >
                    <div className="og-audit-error-top">
                      <span className="og-audit-severity-badge" data-error-code={err.code}>
                        {renderErrorIcon(err.code)}
                        <span>{fb.glyph}</span>
                        <span>{err.code}</span>
                      </span>
                      <span className="og-audit-error-addr">{err.qualifiedAddress}</span>
                    </div>
                    <code className="og-audit-error-formula">{err.formula}</code>
                    <span className="og-audit-error-reason">{tx(err.reasonKey, fb.reason)}</span>
                    <span className="og-audit-error-hint">{tx(err.hintKey, fb.hint)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
};
