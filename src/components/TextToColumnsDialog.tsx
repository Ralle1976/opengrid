import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { splitText, type TextDelimiter } from '../engine/dataTools';
import { normalizeRange } from '../engine/address';
import { SuiteModal } from './SuiteModal';
import type { SheetMeta, CellRange } from '../types/grid';

interface TextToColumnsDialogProps {
  sheet: SheetMeta;
  selection: CellRange;
  readCellDisplay: (row: number, col: number) => string;
  onApply: (delimiter: TextDelimiter, custom?: string) => number;
  onClose: () => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export const TextToColumnsDialog: React.FC<TextToColumnsDialogProps> = ({
  selection,
  readCellDisplay,
  onApply,
  onClose,
  returnFocusRef,
  t,
}) => {
  const [step, setStep] = useState(1);
  const [delimiter, setDelimiter] = useState<TextDelimiter>('comma');
  const [customDelimiter, setCustomDelimiter] = useState('');

  const previewData = useMemo(() => {
    const norm = normalizeRange(selection);
    const maxPreview = Math.min(norm.maxRow, norm.minRow + 19);
    const rows: string[][] = [];
    for (let r = norm.minRow; r <= maxPreview; r++) {
      rows.push(splitText(readCellDisplay(r, norm.minCol), delimiter, customDelimiter));
    }
    return rows;
  }, [selection, readCellDisplay, delimiter, customDelimiter]);

  const handleFinish = () => {
    onApply(delimiter, customDelimiter);
    onClose();
  };

  const delimiterOptions: { value: TextDelimiter; label: string }[] = [
    { value: 'comma', label: t('dataTools.textToColumns.delimiter.comma') },
    { value: 'semicolon', label: t('dataTools.textToColumns.delimiter.semicolon') },
    { value: 'tab', label: t('dataTools.textToColumns.delimiter.tab') },
    { value: 'space', label: t('dataTools.textToColumns.delimiter.space') },
    { value: 'custom', label: t('dataTools.textToColumns.delimiter.custom') },
  ];

  return (
    <SuiteModal
      ariaLabel={t('dataTools.textToColumns.dialogTitle')}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      className="og-modal-shell og-data-tools-dialog"
    >
      <div className="og-modal-head">
        <h2>{t('dataTools.textToColumns.dialogTitle')}</h2>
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
        <p className="og-data-tools-step">
          {step === 1 ? t('dataTools.textToColumns.step1') : t('dataTools.textToColumns.step2')}
        </p>

        {step === 1 && (
          <div className="og-data-tools-field">
            <label>{t('dataTools.textToColumns.delimiter')}</label>
            <div className="og-data-tools-delimiter-options">
              {delimiterOptions.map((opt) => (
                <label key={opt.value} className="og-data-tools-delimiter-option">
                  <input
                    type="radio"
                    name="delimiter"
                    value={opt.value}
                    checked={delimiter === opt.value}
                    onChange={() => setDelimiter(opt.value)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
            {delimiter === 'custom' && (
              <input
                type="text"
                aria-label={t('dataTools.textToColumns.delimiter.custom')}
                value={customDelimiter}
                onChange={(e) => setCustomDelimiter(e.target.value)}
                placeholder={t('dataTools.textToColumns.customPlaceholder')}
                className="og-data-tools-custom-delimiter"
                maxLength={4}
              />
            )}
          </div>
        )}

        {step === 2 && (
          <div className="og-data-tools-preview">
            <h4>{t('dataTools.textToColumns.previewHeader')}</h4>
            <table className="og-data-tools-preview-table">
              <tbody>
                {previewData.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="og-modal-foot">
        <span />
        <div className="og-modal-foot-actions">
          <button type="button" className="og-btn" onClick={onClose}>
            {t('dataTools.cancel')}
          </button>
          {step === 1 && (
            <button type="button" className="og-btn og-btn-primary" onClick={() => setStep(2)}>
              {t('dataTools.textToColumns.next')}
            </button>
          )}
          {step === 2 && (
            <>
              <button type="button" className="og-btn" onClick={() => setStep(1)}>
                {t('dataTools.textToColumns.back')}
              </button>
              <button type="button" className="og-btn og-btn-primary" onClick={handleFinish}>
                {t('dataTools.textToColumns.finish')}
              </button>
            </>
          )}
        </div>
      </div>
    </SuiteModal>
  );
};