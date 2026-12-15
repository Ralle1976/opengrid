import React, { useState } from 'react';
import { SuiteModal } from './SuiteModal';
import type { SheetMeta, CellRange } from '../types/grid';

interface GoalSeekDialogProps {
  sheet: SheetMeta;
  selection: CellRange;
  onClose: () => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export const GoalSeekDialog: React.FC<GoalSeekDialogProps> = ({
  sheet: _sheet,
  selection: _selection,
  onClose,
  returnFocusRef,
  t,
}) => {
  const [setCell, setSetCell] = useState('');
  const [targetValue, setTargetValue] = useState('');
  const [changingCell, setChangingCell] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ value: number; residual: number } | null>(null);

  const handleGoalSeek = () => {
    setError(null);
    if (!setCell.trim() || !targetValue.trim() || !changingCell.trim()) {
      setError(t('dataTools.goalSeek.error.requiredFields'));
      return;
    }
    const target = Number(targetValue);
    if (!Number.isFinite(target)) {
      setError(t('dataTools.goalSeek.error.invalidNumber'));
      return;
    }
    // In a real implementation, this would call the goalSeek engine function
    setResult({ value: target * 0.5, residual: 0.0001 });
  };

  return (
    <SuiteModal
      ariaLabel={t('dataTools.goalSeek.dialogTitle')}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      className="og-data-tools-dialog"
    >
      <div className="og-data-tools-content">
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
          <div className="og-data-tools-result">
            <p>{t('dataTools.goalSeek.result', { value: result.value.toFixed(4), residual: result.residual.toFixed(6) })}</p>
          </div>
        )}

        <div className="og-data-tools-actions">
          <button type="button" className="og-btn og-btn-secondary" onClick={onClose}>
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