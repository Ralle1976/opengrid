import React, { useState } from 'react';
import { SuiteModal } from './SuiteModal';

interface ValidationListSourcePickerProps {
  /** Sheet names available in the workbook. */
  sheetNames?: string[];
  /** Called when a range is picked. */
  onPick: (range: string) => void;
  /** Called when the picker is cancelled. */
  onCancel: () => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export const ValidationListSourcePicker: React.FC<ValidationListSourcePickerProps> = ({
  sheetNames = [],
  onPick,
  onCancel,
  t,
}) => {
  const [selectedSheet, setSelectedSheet] = useState<string>('current');
  const [rangeInput, setRangeInput] = useState<string>('');

  const handleSubmit = () => {
    const cleanRange = rangeInput.trim().replace(/^=/, '');
    if (!cleanRange) return;
    if (selectedSheet === 'current') {
      onPick(`=${cleanRange}`);
      return;
    }
    const quoted = /^[A-Za-z0-9_]+$/.test(selectedSheet)
      ? selectedSheet
      : `'${selectedSheet.replace(/'/g, "''")}'`;
    onPick(`=${quoted}!${cleanRange}`);
  };

  return (
    <SuiteModal
      ariaLabel={t('validation.pickRangeTitle')}
      onClose={onCancel}
      returnFocusRef={{ current: null }}
      className="og-modal-shell og-validation-source-picker"
    >
      <div className="og-modal-head">
        <h2>{t('validation.pickRangeTitle')}</h2>
      </div>
      <div className="og-modal-body og-source-picker-content">
        <div className="og-source-picker-field">
          <label htmlFor="og-source-sheet">{t('validation.sheet')}</label>
          <select
            id="og-source-sheet"
            value={selectedSheet}
            onChange={(e) => setSelectedSheet(e.target.value)}
            className="og-source-picker-select"
          >
            <option value="current">{t('validation.currentSheet')}</option>
            {sheetNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className="og-source-picker-field">
          <label htmlFor="og-source-range">{t('validation.range')}</label>
          <input
            id="og-source-range"
            type="text"
            value={rangeInput}
            onChange={(e) => setRangeInput(e.target.value)}
            placeholder="A1:A10"
            className="og-source-picker-input"
          />
          <p className="og-source-picker-hint">{t('validation.rangeHint')}</p>
        </div>

        <div className="og-source-picker-actions">
          <button type="button" className="og-btn" onClick={onCancel}>
            {t('validation.cancel')}
          </button>
          <button type="button" className="og-btn og-btn-primary" onClick={handleSubmit}>
            {t('validation.ok')}
          </button>
        </div>
      </div>
    </SuiteModal>
  );
};