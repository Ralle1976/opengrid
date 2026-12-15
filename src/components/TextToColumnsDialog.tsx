import React, { useState, useEffect } from 'react';
import { SuiteModal } from './SuiteModal';
import type { SheetMeta, CellRange } from '../types/grid';
import { colIndexToLabel } from '../engine/address';

type Delimiter = 'comma' | 'semicolon' | 'tab' | 'space' | 'custom';

interface TextToColumnsDialogProps {
  sheet: SheetMeta;
  selection: CellRange;
  onClose: () => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export const TextToColumnsDialog: React.FC<TextToColumnsDialogProps> = ({
  sheet: _sheet,
  selection,
  onClose,
  returnFocusRef,
  t,
}) => {
  const [step, setStep] = useState(1);
  const [delimiter, setDelimiter] = useState<Delimiter>('comma');
  const [customDelimiter, setCustomDelimiter] = useState('');
  const [previewData, setPreviewData] = useState<string[][]>([]);

  useEffect(() => {
    generatePreview();
  }, [delimiter, customDelimiter]);

  const generatePreview = () => {
    const norm = {
      minRow: Math.min(selection.start.row, selection.end.row),
      maxRow: Math.max(selection.start.row, selection.end.row),
      minCol: Math.min(selection.start.col, selection.end.col),
      maxCol: Math.max(selection.start.col, selection.end.col),
    };
    const rows: string[][] = [];
    for (let r = norm.minRow; r <= norm.maxRow; r++) {
      const cellValue = `Cell ${colIndexToLabel(norm.minCol)}${r + 1}`;
      const splitChar = delimiter === 'comma' ? ',' : delimiter === 'semicolon' ? ';' : delimiter === 'tab' ? '\t' : delimiter === 'space' ? ' ' : customDelimiter;
      rows.push(cellValue.split(splitChar));
    }
    setPreviewData(rows);
  };

  const handleNext = () => setStep(2);
  const handleBack = () => setStep(1);

  const handleFinish = () => {
    onClose();
  };

  const delimiterOptions: { value: Delimiter; label: string }[] = [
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
      className="og-data-tools-dialog"
    >
      <div className="og-data-tools-content">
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
                value={customDelimiter}
                onChange={(e) => setCustomDelimiter(e.target.value)}
                placeholder={t('dataTools.textToColumns.customPlaceholder')}
                className="og-data-tools-custom-delimiter"
                maxLength={1}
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

        <div className="og-data-tools-actions">
          {step === 1 && (
            <button type="button" className="og-btn og-btn-primary" onClick={handleNext}>
              {t('dataTools.textToColumns.next')}
            </button>
          )}
          {step === 2 && (
            <>
              <button type="button" className="og-btn og-btn-secondary" onClick={handleBack}>
                {t('dataTools.textToColumns.back')}
              </button>
              <button type="button" className="og-btn og-btn-primary" onClick={handleFinish}>
                {t('dataTools.textToColumns.finish')}
              </button>
            </>
          )}
          <button type="button" className="og-btn og-btn-secondary" onClick={onClose}>
            {t('dataTools.cancel')}
          </button>
        </div>
      </div>
    </SuiteModal>
  );
};