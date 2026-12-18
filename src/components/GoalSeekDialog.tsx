import React, { useState } from 'react';
import { X } from 'lucide-react';
import { formatCellRef, parseRangeText } from '../engine/address';
import type { GoalSeekOutcome } from '../engine/goalSeek';
import { SuiteModal } from './SuiteModal';
import type { SheetMeta, CellAddress, CellRange } from '../types/grid';

interface GoalSeekDialogProps {
  sheet: SheetMeta;
  selection: CellRange;
  onApply: (setCell: CellAddress, target: number, changingCell: CellAddress) => GoalSeekOutcome | null;
  onClose: () => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export const GoalSeekDialog: React.FC<GoalSeekDialogProps> = ({
  selection,
  onApply,
  onClose,
  returnFocusRef,
  t,
}) => {
  const [setCell, setSetCell] = useState(() => formatCellRef(selection.start.row, selection.start.col));
  const [targetValue, setTargetValue] = useState('');
  const [changingCell, setChangingCell] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ value: number; residual: number } | null>(null);

  const handleGoalSeek = () => {
    setError(null);
    setResult(null);
    if (!setCell.trim() || !targetValue.trim() || !changingCell.trim()) {
      setError(t('dataTools.goalSeek.error.requiredFields'));
      return;
    }
    const target = Number(targetValue.replace(',', '.'));
    if (!Number.isFinite(target)) {
      setError(t('dataTools.goalSeek.error.invalidNumber'));
      return;
    }
    const parsedSet = parseRangeText(setCell);
    const parsedChange = parseRangeText(changingCell);
    if (!parsedSet || !parsedChange) {
      setError(t('dataTools.goalSeek.failed.invalidAddress'));
      return;
    }
    const outcome = onApply(parsedSet.start, target, parsedChange.start);
    if (!outcome) return;
    if (!outcome.ok) {
      const reasonKey =
        outcome.reason === 'notNumber'
          ? 'dataTools.goalSeek.failed.notNumber'
          : outcome.reason === 'flat'
            ? 'dataTools.goalSeek.failed.flat'
            : 'dataTools.goalSeek.failed.noSolution';
      setError(t(reasonKey));
      return;
    }
    setResult({ value: outcome.value, residual: Math.abs(outcome.residual) });
  };

  return (
    <SuiteModal
      ariaLabel={t('dataTools.goalSeek.dialogTitle')}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      className="og-modal-shell og-data-tools-dialog"
    >
      <div className="og-modal-head">
        <h2>{t('dataTools.goalSeek.dialogTitle')}</h2>
        <button
          type="button"
          className="og-btn og-btn-icon og-modal-close"
          onClick={onClose}
          aria-label={t('common.close')}
        >
          <X size={15} />
        </button>
      </div>
      <div className="og-modal-body og-data-tools-content">
        <p className="og-data-tools-description">{t('dataTools.goalSeek.description')}</p>

        <div className="og-data-tools-field">
          <label htmlFor="goal-seek-set-cell">{t('dataTools.goalSeek.setCell')}</label>
          <input
            id="goal-seek-set-cell"
            type="text"
            value={setCell}
            onChange={(e) => { setSetCell(e.target.value); setError(null); }}
            placeholder={t('dataTools.goalSeek.setCellPlaceholder')}
            className="og-data-tools-input"
          />
        </div>

        <div className="og-data-tools-field">
          <label htmlFor="goal-seek-target">{t('dataTools.goalSeek.targetValue')}</label>
          <input
            id="goal-seek-target"
            type="number"
            value={targetValue}
            onChange={(e) => { setTargetValue(e.target.value); setError(null); }}
            placeholder={t('dataTools.goalSeek.targetPlaceholder')}
            className="og-data-tools-input"
            step="any"
          />
        </div>

        <div className="og-data-tools-field">
          <label htmlFor="goal-seek-changing">{t('dataTools.goalSeek.changingCell')}</label>
          <input
            id="goal-seek-changing"
            type="text"
            value={changingCell}
            onChange={(e) => { setChangingCell(e.target.value); setError(null); }}
            placeholder={t('dataTools.goalSeek.changingPlaceholder')}
            className="og-data-tools-input"
          />
        </div>

        {error && <div className="og-data-tools-error" role="alert">{error}</div>}

        {result && (
          <div className="og-data-tools-result" role="status">
            <p>{t('dataTools.goalSeek.result', { value: result.value.toFixed(4), residual: result.residual.toFixed(6) })}</p>
          </div>
        )}
      </div>
      <div className="og-modal-foot">
        <span />
        <div className="og-modal-foot-actions">
          <button type="button" className="og-btn" onClick={onClose}>
            {t('dataTools.cancel')}
          </button>
          <button type="button" className="og-btn og-btn-primary" onClick={handleGoalSeek}>
            {t('dataTools.ok')}
          </button>
        </div>
      </div>
    </SuiteModal>
  );
};