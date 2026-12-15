import React, { useState, useEffect } from 'react';
import { SuiteModal } from './SuiteModal';
import type { SheetMeta, CellRange } from '../types/grid';
import { colIndexToLabel } from '../engine/address';

interface RemoveDuplicatesDialogProps {
  sheet: SheetMeta;
  selection: CellRange;
  onClose: () => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export const RemoveDuplicatesDialog: React.FC<RemoveDuplicatesDialogProps> = ({
  sheet: _sheet,
  selection,
  onClose,
  returnFocusRef,
  t,
}) => {
  const [columns, setColumns] = useState<boolean[]>([]);
  const [hasHeader, setHasHeader] = useState(true);
  const [result, setResult] = useState<{ duplicates: number; remaining: number } | null>(null);

  useEffect(() => {
    const norm = {
      minRow: Math.min(selection.start.row, selection.end.row),
      maxRow: Math.max(selection.start.row, selection.end.row),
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
    const selectedCount = columns.filter(Boolean).length;
    if (selectedCount === 0) return;
    // In a real implementation, this would call the engine's remove duplicates function
    setResult({ duplicates: 5, remaining: 20 });
  };

  return (
    <SuiteModal
      ariaLabel={t('dataTools.removeDuplicates.dialogTitle')}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      className="og-data-tools-dialog"
    >
      <div className="og-data-tools-content">
        <p className="og-data-tools-description">{t('dataTools.removeDuplicates.selectColumns')}</p>
        
        <div className="og-data-tools-column-list">
          <div className="og-data-tools-column-header">
            <input
              type="checkbox"
              checked={columns.every(Boolean) && columns.length > 0}
              onChange={(e) => (e.target.checked ? handleSelectAll() : handleClearAll())}
            />
            <span>{t('dataTools.removeDuplicates.columns')}</span>
          </div>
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
          {t('dataTools.removeDuplicates.hasHeader')}
        </label>

        {result && (
          <div className="og-data-tools-result">
            {result.duplicates > 0 ? (
              <p>{t('dataTools.removeDuplicates.duplicateCount', { count: result.duplicates, remaining: result.remaining })}</p>
            ) : (
              <p>{t('dataTools.removeDuplicates.noDuplicates')}</p>
            )}
          </div>
        )}

        <div className="og-data-tools-actions">
          <button type="button" className="og-btn og-btn-secondary" onClick={onClose}>
            {t('dataTools.cancel')}
          </button>
          <button type="button" className="og-btn og-btn-primary" onClick={handleRemove} disabled={!columns.some(Boolean)}>
            {t('dataTools.ok')}
          </button>
        </div>
      </div>
    </SuiteModal>
  );
};