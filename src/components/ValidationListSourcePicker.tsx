import React, { useState } from 'react';
import { SuiteModal } from './SuiteModal';

interface ValidationListSourcePickerProps {
  /** Called when a range is picked. */
  onPick: (range: string) => void;
  /** Called when the picker is cancelled. */
  onCancel: () => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export const ValidationListSourcePicker: React.FC<ValidationListSourcePickerProps> = ({
  onPick,
  onCancel,
  t,
}) => {
  const [selectedSheet, setSelectedSheet] = useState<string>('current');
  const [rangeInput, setRangeInput] = useState<string>('');

  const handleSubmit = () => {
    if (!rangeInput.trim()) return;
    const range = selectedSheet === 'current' ? rangeInput.trim() : `'${selectedSheet}'!${rangeInput.trim()}`;
    onPick(range);
  };

  return (
    <SuiteModal
      ariaLabel={t('validation.pickRangeTitle')}
      onClose={onCancel}
      returnFocusRef={{ current: null }}
      className="og-validation-source-picker"
    >
      <div className="og-source-picker-content">
        <div className="og-source-picker-field">
          <label>{t('validation.sheet')}</label>
          <select
            value={selectedSheet}
            onChange={(e) => setSelectedSheet(e.target.value)}
            className="og-source-picker-select"
          >
            <option value="current">{t('validation.currentSheet')}</option>
            {/* In real implementation, sheets would be listed here */}
          </select>
        </div>

        <div className="og-source-picker-field">
          <label>{t('validation.range')}</label>
          <input
            type="text"
            value={rangeInput}
            onChange={(e) => setRangeInput(e.target.value)}
            placeholder="A1:A10"
            className="og-source-picker-input"
          />
          <p className="og-source-picker-hint">{t('validation.rangeHint')}</p>
        </div>

        <div className="og-source-picker-actions">
          <button type="button" className="og-btn og-btn-secondary" onClick={onCancel}>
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