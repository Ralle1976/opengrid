import React, { useState } from 'react';
import { X } from 'lucide-react';
import { styleKey } from '../engine/address';
import { SuiteModal } from './SuiteModal';
import type { SheetMeta, CellRange, CellStyle, NumberFormat, VerticalAlign } from '../types/grid';

interface FormatDepthDialogProps {
  sheet: SheetMeta;
  selection: CellRange;
  onApply: (patch: Partial<CellStyle>) => void;
  onClose: () => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export const FormatDepthDialog: React.FC<FormatDepthDialogProps> = ({
  sheet,
  selection,
  onApply,
  onClose,
  returnFocusRef,
  t,
}) => {
  const initialStyle = sheet.styles[styleKey(selection.start.row, selection.start.col)] ?? {};
  const [underline, setUnderline] = useState<boolean>(Boolean(initialStyle.underline));
  const [strikethrough, setStrikethrough] = useState<boolean>(Boolean(initialStyle.strike));
  const [verticalAlign, setVerticalAlign] = useState<VerticalAlign>(initialStyle.valign ?? 'middle');
  const [numberFormat, setNumberFormat] = useState<NumberFormat>(initialStyle.numFmt ?? 'general');
  const [locked, setLocked] = useState<boolean>(initialStyle.locked !== false);

  const handleApply = () => {
    onApply({
      underline,
      strike: strikethrough,
      valign: verticalAlign,
      numFmt: numberFormat,
      locked,
    });
    onClose();
  };

  return (
    <SuiteModal
      ariaLabel={t('dataTools.formatDepth.dialogTitle')}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      className="og-modal-shell og-data-tools-dialog"
    >
      <div className="og-modal-head">
        <h2>{t('dataTools.formatDepth.dialogTitle')}</h2>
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
        <label className="og-data-tools-checkbox">
          <input
            type="checkbox"
            checked={underline}
            onChange={(e) => setUnderline(e.target.checked)}
          />
          <span>{t('dataTools.formatDepth.underline')}</span>
        </label>

        <label className="og-data-tools-checkbox">
          <input
            type="checkbox"
            checked={strikethrough}
            onChange={(e) => setStrikethrough(e.target.checked)}
          />
          <span>{t('dataTools.formatDepth.strikethrough')}</span>
        </label>

        <div className="og-data-tools-field">
          <label htmlFor="og-fmt-valign">{t('dataTools.formatDepth.verticalAlign')}</label>
          <select
            id="og-fmt-valign"
            value={verticalAlign}
            onChange={(e) => setVerticalAlign(e.target.value as VerticalAlign)}
            className="og-data-tools-select"
          >
            <option value="top">{t('dataTools.formatDepth.verticalAlign.top')}</option>
            <option value="middle">{t('dataTools.formatDepth.verticalAlign.middle')}</option>
            <option value="bottom">{t('dataTools.formatDepth.verticalAlign.bottom')}</option>
          </select>
        </div>

        <div className="og-data-tools-field">
          <label htmlFor="og-fmt-num">{t('dataTools.formatDepth.numberFormat')}</label>
          <select
            id="og-fmt-num"
            value={numberFormat}
            onChange={(e) => setNumberFormat(e.target.value as NumberFormat)}
            className="og-data-tools-select"
          >
            <option value="general">{t('toolbar.fmtGeneral')}</option>
            <option value="number">{t('toolbar.fmtNumber')}</option>
            <option value="currency">{t('toolbar.fmtCurrency')}</option>
            <option value="percent">{t('toolbar.fmtPercent')}</option>
            <option value="date">{t('toolbar.fmtDate')}</option>
            <option value="datetime">{t('toolbar.fmtDateTime')}</option>
            <option value="time">{t('toolbar.fmtTime')}</option>
            <option value="scientific">{t('dataTools.formatDepth.numberFormat.scientific')}</option>
            <option value="accounting">{t('dataTools.formatDepth.numberFormat.accounting')}</option>
          </select>
        </div>

        <label className="og-data-tools-checkbox">
          <input
            type="checkbox"
            checked={locked}
            onChange={(e) => setLocked(e.target.checked)}
          />
          <span>{t('dataTools.formatDepth.locked')}</span>
        </label>
      </div>
      <div className="og-modal-foot">
        <span />
        <div className="og-modal-foot-actions">
          <button type="button" className="og-btn" onClick={onClose}>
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