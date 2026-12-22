import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { SuiteModal } from './SuiteModal';
import type { SheetMeta, CellRange } from '../types/grid';
import { colIndexToLabel } from '../engine/address';

interface RemoveDuplicatesDialogProps {
  sheet: SheetMeta;
  selection: CellRange;
  onApply: (columns: number[], hasHeader: boolean) => { removed: number; remaining: number };
  onClose: () => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export const RemoveDuplicatesDialog: React.FC<RemoveDuplicatesDialogProps> = ({
  sheet: _sheet,
  selection,
  onApply,
  onClose,
  returnFocusRef,
  t,
}) => {
  const [columns, setColumns] = useState<boolean[]>([]);
  const [hasHeader, setHasHeader] = useState(true);
  const [result, setResult] = useState<{ duplicates: number; remaining: number } | null>(null);

  useEffect(() => {
    const norm = {
      minCol: Math.min(selection.start.col, selection.end.col),
      maxCol: Math.max(selection.start.col, selection.end.col),
    };
    const numCols = norm.maxCol - norm.minCol + 1;
    setColumns(new Array(numCols).fill(true));
  }, [selection]);

  const handleToggleColumn = (index: number) => {
    setColumns((prev) => prev.map((val, i) => (i === index ? !val : val)));
  };

  const handleSelectAll = () => setColumns((prev) => prev.map(() => true));
  const handleClearAll = () => setColumns((prev) => prev.map(() => false));

  const handleRemove = () => {
    const selectedOffsets = columns
      .map((checked, idx) => (checked ? idx : -1))
      .filter((idx) => idx >= 0);
    if (selectedOffsets.length === 0) return;
    const outcome = onApply(selectedOffsets, hasHeader);
    setResult({ duplicates: outcome.removed, remaining: outcome.remaining });
    if (outcome.removed > 0) {
      onClose();
    }
  };

  return (
    <SuiteModal
      ariaLabel={t('dataTools.removeDuplicates.dialogTitle')}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      className="og-modal-shell og-data-tools-dialog"
    >
      <div className="og-modal-head">
        <h2>{t('dataTools.removeDuplicates.dialogTitle')}</h2>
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
        <p className="og-data-tools-description">{t('dataTools.removeDuplicates.selectColumns')}</p>

        <div className="og-data-tools-column-list">
          <label className="og-data-tools-column-header">
            <input
              type="checkbox"
              aria-label={t('dataTools.removeDuplicates.selectAll')}
              checked={columns.every(Boolean) && columns.length > 0}
              onChange={(e) => (e.target.checked ? handleSelectAll() : handleClearAll())}
            />
            <span>{t('dataTools.removeDuplicates.columns')}</span>
          </label>
          {columns.map((checked, index) => {
            const colIndex = Math.min(selection.start.col, selection.end.col) + index;
            const header = colIndexToLabel(colIndex);
            return (
              <label key={index} className="og-data-tools-column-item">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => handleToggleColumn(index)}
                />
                <span>{header}</span>
              </label>
            );
          })}
        </div>

        <label className="og-data-tools-checkbox">
          <input
            type="checkbox"
            checked={hasHeader}
            onChange={(e) => setHasHeader(e.target.checked)}
          />
          <span>{t('dataTools.removeDuplicates.hasHeader')}</span>
        </label>

        {result && (
          <div className="og-data-tools-result" role="status">
            {result.duplicates > 0 ? (
              <p>{t('dataTools.removeDuplicates.duplicateCount', { count: result.duplicates, remaining: result.remaining })}</p>
            ) : (
              <p>{t('dataTools.removeDuplicates.noDuplicates')}</p>
            )}
          </div>
        )}
      </div>
      <div className="og-modal-foot">
        <span />
        <div className="og-modal-foot-actions">
          <button type="button" className="og-btn" onClick={onClose}>
            {t('dataTools.cancel')}
          </button>
          <button
            type="button"
            className="og-btn og-btn-primary"
            onClick={handleRemove}
            disabled={!columns.some(Boolean)}
          >
            {t('dataTools.ok')}
          </button>
        </div>
      </div>
    </SuiteModal>
  );
};