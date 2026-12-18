import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { SuiteModal } from './SuiteModal';
import type { ValidationRule, ValidationType } from '../types/validation';
import { ValidationRuleEditor } from './ValidationRuleEditor';

interface ValidationDialogProps {
  /** The cell or range the dialog was opened for. */
  range: { minRow: number; maxRow: number; minCol: number; maxCol: number };
  /** The label of the range for display. */
  rangeLabel: string;
  /** The current validation rules for the range. */
  rules: ValidationRule[];
  /** Sheet names in the workbook, for cross-sheet list ranges. */
  sheetNames?: string[];
  /** Called when a rule is added. */
  onAdd: (rule: ValidationRule) => void;
  /** Called when a rule is updated. */
  onUpdate: (oldRule: ValidationRule, newRule: ValidationRule) => void;
  /** Called when a rule is removed. */
  onRemove: (rule: ValidationRule) => void;
  /** Called when the dialog is closed. */
  onClose: () => void;
  /** A ref to the element that should receive focus when the dialog closes. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const DEFAULT_RULES: Omit<ValidationRule, 'minRow' | 'maxRow' | 'minCol' | 'maxCol'>[] = [
  { type: 'list', formula1: '', operator: 'between', allowBlank: true, hideDropdown: false, errorStyle: 'stop' },
  { type: 'whole', operator: 'between', formula1: '1', formula2: '100', errorStyle: 'stop' },
  { type: 'decimal', operator: 'between', formula1: '0', formula2: '100', errorStyle: 'stop' },
  { type: 'date', operator: 'between', formula1: '2024-01-01', formula2: '2024-12-31', errorStyle: 'stop' },
  { type: 'textLength', operator: 'between', formula1: '1', formula2: '255', errorStyle: 'stop' },
];

export const ValidationDialog: React.FC<ValidationDialogProps> = ({
  range,
  rangeLabel,
  rules,
  sheetNames = [],
  onAdd,
  onUpdate,
  onRemove,
  onClose,
  returnFocusRef,
  t,
}) => {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [newRuleType, setNewRuleType] = useState<ValidationType>('list');

  useEffect(() => {
    const focusable = document.querySelector<HTMLElement>('[data-focus-initial]');
    focusable?.focus();
  }, []);

  const handleAdd = () => {
    const base = DEFAULT_RULES.find((r) => r.type === newRuleType)!;
    const rule: ValidationRule = {
      ...base,
      formula1: newRuleType === 'list' ? 'Yes,No' : base.formula1,
      minRow: range.minRow,
      maxRow: range.maxRow,
      minCol: range.minCol,
      maxCol: range.maxCol,
    };
    onAdd(rule);
    setEditingIndex(rules.length);
  };

  const handleSave = (oldRule: ValidationRule, newRule: ValidationRule) => {
    onUpdate(oldRule, newRule);
    setEditingIndex(null);
  };

  const handleCancel = () => {
    setEditingIndex(null);
  };

  const handleRemove = (rule: ValidationRule) => {
    onRemove(rule);
    if (editingIndex !== null && editingIndex >= rules.indexOf(rule)) {
      setEditingIndex(null);
    }
  };

  const title = `${t('validation.dialog.title')} (${rangeLabel})`;

  return (
    <SuiteModal
      ariaLabel={title}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      className="og-modal-shell og-validation-dialog"
    >
      <div className="og-modal-head">
        <h2>{title}</h2>
        <button
          type="button"
          className="og-btn og-btn-icon og-modal-close"
          onClick={onClose}
          aria-label={t('common.close')}
        >
          <X size={15} />
        </button>
      </div>
      <div className="og-modal-body og-validation-dialog-content">
        <div className="og-validation-rules">
          <h3>{t('validation.existingRules')}</h3>
          {rules.length === 0 ? (
            <p className="og-validation-empty">{t('validation.noRules')}</p>
          ) : (
            <ul className="og-validation-rule-list">
              {rules.map((rule, index) => (
                <li key={index} className="og-validation-rule-item">
                  <ValidationRuleEditor
                    rule={rule}
                    isEditing={editingIndex === index}
                    sheetNames={sheetNames}
                    onEdit={() => setEditingIndex(index)}
                    onSave={(newRule) => handleSave(rule, newRule)}
                    onCancel={handleCancel}
                    onRemove={() => handleRemove(rule)}
                    t={t}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="og-validation-add">
          <h3>{t('validation.addRule')}</h3>
          <div className="og-validation-type-selector">
            {(['list', 'whole', 'decimal', 'date', 'textLength'] as ValidationType[]).map((type) => (
              <button
                key={type}
                type="button"
                className={`og-btn og-validation-type-btn ${newRuleType === type ? 'og-btn-active' : ''}`}
                onClick={() => setNewRuleType(type)}
              >
                {t(`validation.type.${type}`)}
              </button>
            ))}
          </div>
          <button type="button" className="og-btn og-btn-primary" onClick={handleAdd} data-focus-initial="true">
            {t('validation.add')}
          </button>
        </div>
      </div>
      <div className="og-modal-foot">
        <span />
        <button type="button" className="og-btn" onClick={onClose}>
          {t('common.close')}
        </button>
      </div>
    </SuiteModal>
  );
};