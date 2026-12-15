import React, { useState } from 'react';
import { SuiteModal } from './SuiteModal';
import type { SheetMeta, CellRange } from '../types/grid';

interface FormatDepthDialogProps {
  sheet: SheetMeta;
  selection: CellRange;
  onClose: () => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export const FormatDepthDialog: React.FC<FormatDepthDialogProps> = ({
  sheet: _sheet,
  selection: _selection,
  onClose,
  returnFocusRef,
  t,
}) => {
  const [underline, setUnderline] = useState<'none' | 'single' | 'double'>('none');
  const [strikethrough, setStrikethrough] = useState(false);
  const [verticalAlign, setVerticalAlign] = useState<'top' | 'middle' | 'bottom'>('middle');
  const [numberFormat, setNumberFormat] = useState<'none' | 'scientific' | 'accounting' | 'custom'>('none');
  const [customFormat, setCustomFormat] = useState('');

  const handleApply = () => {
    onClose();
  };

  return (
    <SuiteModal
      ariaLabel={t('dataTools.formatDepth.dialogTitle')}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      className="og-data-tools-dialog"
    >
      <div className="og-data-tools-content">
        <div className="og-data-tools-field">
          <label>{t('dataTools.formatDepth.underline')}</label>
          <select
            value={underline}
            onChange={(e) => setUnderline(e.target.value as 'none' | 'single' | 'double')}
            className="og-data-tools-select"
          >
            <option value="none">{t('dataTools.formatDepth.underline.none')}</option>
            <option value="single">{t('dataTools.formatDepth.underline.single')}</option>
            <option value="double">{t('dataTools.formatDepth.underline.double')}</option>
          </select>
        </div>

        <label className="og-data-tools-checkbox">
          <input
            type="checkbox"
            checked={strikethrough}
            onChange={(e) => setStrikethrough(e.target.checked)}
          />
          {t('dataTools.formatDepth.strikethrough')}
        </label>

        <div className="og-data-tools-field">
          <label>{t('dataTools.formatDepth.verticalAlign')}</label>
          <select
            value={verticalAlign}
            onChange={(e) => setVerticalAlign(e.target.value as 'top' | 'middle' | 'bottom')}
            className="og-data-tools-select"
          >
            <option value="top">{t('dataTools.formatDepth.verticalAlign.top')}</option>
            <option value="middle">{t('dataTools.formatDepth.verticalAlign.middle')}</option>
            <option value="bottom">{t('dataTools.formatDepth.verticalAlign.bottom')}</option>
          </select>
        </div>

        <div className="og-data-tools-field">
          <label>{t('dataTools.formatDepth.numberFormat')}</label>
          <select
            value={numberFormat}
            onChange={(e) => setNumberFormat(e.target.value as 'none' | 'scientific' | 'accounting' | 'custom')}
            className="og-data-tools-select"
          >
            <option value="none">{t('dataTools.formatDepth.numberFormat.none')}</option>
            <option value="scientific">{t('dataTools.formatDepth.numberFormat.scientific')}</option>
            <option value="accounting">{t('dataTools.formatDepth.numberFormat.accounting')}</option>
            <option value="custom">{t('dataTools.formatDepth.numberFormat.custom')}</option>
          </select>
        </div>

        {numberFormat === 'custom' && (
          <div className="og-data-tools-field">
            <input
              type="text"
              value={customFormat}
              onChange={(e) => setCustomFormat(e.target.value)}
              placeholder={t('dataTools.formatDepth.numberFormat.customPlaceholder')}
              className="og-data-tools-input"
            />
          </div>
        )}

        <div className="og-data-tools-actions">
          <button type="button" className="og-btn og-btn-secondary" onClick={onClose}>
            {t('dataTools.cancel')}
          </button>
          <button type="button" className="og-btn og-btn-primary" onClick={handleApply}>
            {t('dataTools.apply')}
          </button>
        </div>
      </div>
    </SuiteModal>
  );
};