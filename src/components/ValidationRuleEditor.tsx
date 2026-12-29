import React, { useState, useEffect, useRef } from 'react';
import { ValidationListSourcePicker } from './ValidationListSourcePicker';
import type { ValidationRule, ValidationType, ValidationOperator, ValidationErrorStyle } from '../types/validation';

interface ValidationRuleEditorProps {
  rule: ValidationRule;
  isEditing: boolean;
  sheetNames?: string[];
  onEdit: () => void;
  onSave: (rule: ValidationRule) => void;
  onCancel: () => void;
  onRemove: () => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export type ValidationRuleDefaults = Omit<
  ValidationRule,
  'minRow' | 'maxRow' | 'minCol' | 'maxCol'
>;

const DEFAULT_RULES: Record<ValidationType, ValidationRuleDefaults> = {
  list: { type: 'list', formula1: 'Yes,No', allowBlank: true, hideDropdown: false, errorStyle: 'stop' },
  whole: { type: 'whole', operator: 'between', formula1: '1', formula2: '100', errorStyle: 'stop' },
  decimal: { type: 'decimal', operator: 'between', formula1: '0', formula2: '100', errorStyle: 'stop' },
  date: { type: 'date', operator: 'between', formula1: '2024-01-01', formula2: '2024-12-31', errorStyle: 'stop' },
  textLength: { type: 'textLength', operator: 'between', formula1: '1', formula2: '255', errorStyle: 'stop' },
};

export function defaultRuleForType(type: ValidationType): ValidationRuleDefaults {
  return { ...DEFAULT_RULES[type] };
}

const OPERATORS: { type: ValidationType; operators: ValidationOperator[] }[] = [
  { type: 'list', operators: [] },
  { type: 'whole', operators: ['between', 'notBetween', 'equal', 'notEqual', 'greaterThan', 'lessThan', 'greaterOrEqual', 'lessOrEqual'] },
  { type: 'decimal', operators: ['between', 'notBetween', 'equal', 'notEqual', 'greaterThan', 'lessThan', 'greaterOrEqual', 'lessOrEqual'] },
  { type: 'date', operators: ['between', 'notBetween', 'equal', 'notEqual', 'greaterThan', 'lessThan', 'greaterOrEqual', 'lessOrEqual'] },
  { type: 'textLength', operators: ['between', 'notBetween', 'equal', 'notEqual', 'greaterThan', 'lessThan', 'greaterOrEqual', 'lessOrEqual'] },
];

const ERROR_STYLES: { value: ValidationErrorStyle; label: string }[] = [
  { value: 'stop', label: 'validation.errorStyle.stop' },
  { value: 'warning', label: 'validation.errorStyle.warning' },
  { value: 'info', label: 'validation.errorStyle.info' },
];

export const ValidationRuleEditor: React.FC<ValidationRuleEditorProps> = ({
  rule,
  isEditing,
  sheetNames = [],
  onEdit,
  onSave,
  onCancel,
  onRemove,
  t,
}) => {
  const [editRule, setEditRule] = useState<ValidationRule>(rule);
  const [showSourcePicker, setShowSourcePicker] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setEditRule(rule);
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
    }
  }, [rule, isEditing]);

  const operators = OPERATORS.find((o) => o.type === editRule.type)?.operators ?? [];

  const handleChange = <K extends keyof ValidationRule>(key: K, value: ValidationRule[K]) => {
    setEditRule((prev) => ({ ...prev, [key]: value }));
  };

  const handleTypeChange = (nextType: ValidationType) => {
    setEditRule((prev) => {
      if (prev.type === nextType) return prev;
      const defaults = defaultRuleForType(nextType);
      return {
        minRow: prev.minRow,
        maxRow: prev.maxRow,
        minCol: prev.minCol,
        maxCol: prev.maxCol,
        ...defaults,
        allowBlank: prev.allowBlank ?? defaults.allowBlank,
        promptTitle: prev.promptTitle,
        prompt: prev.prompt,
        errorStyle: prev.errorStyle ?? defaults.errorStyle,
        errorTitle: prev.errorTitle,
        error: prev.error,
      };
    });
  };

  const handleOperatorChange = (nextOperator: ValidationOperator) => {
    const nextTwoSided = nextOperator === 'between' || nextOperator === 'notBetween';
    setEditRule((prev) => ({
      ...prev,
      operator: nextOperator,
      formula2: nextTwoSided
        ? prev.formula2 && prev.formula2.trim() !== ''
          ? prev.formula2
          : defaultRuleForType(prev.type).formula2
        : undefined,
    }));
  };

  const handleSaveClick = () => {
    onSave(editRule);
  };

  const handleCancelClick = () => {
    setEditRule(rule);
    onCancel();
  };

  const isTwoSided = editRule.operator === 'between' || editRule.operator === 'notBetween';

  if (!isEditing) {
    return (
      <div className="og-validation-rule-view">
        <span className="og-validation-rule-type">{t(`validation.type.${rule.type}`)}</span>
        {rule.type === 'list' ? (
          <>
            <span className="og-validation-rule-detail">
              {`${t('validation.listSource')}: ${rule.formula1 || t('validation.manualEntry')}`}
            </span>
            {rule.allowBlank && <span className="og-validation-rule-badge">{t('validation.allowBlank')}</span>}
            {rule.hideDropdown && <span className="og-validation-rule-badge">{t('validation.hideDropdown')}</span>}
          </>
        ) : (
          <>
            <span className="og-validation-rule-detail">
              {t(`validation.operator.${rule.operator ?? 'between'}`)}: {rule.formula1}
              {isTwoSided && ` - ${rule.formula2}`}
            </span>
          </>
        )}
        <span className="og-validation-rule-error-style">{t(`validation.errorStyle.${rule.errorStyle ?? 'stop'}`)}</span>
        <div className="og-validation-rule-actions">
          <button type="button" className="og-btn og-btn-sm" onClick={onEdit}>
            {t('validation.edit')}
          </button>
          <button type="button" className="og-btn og-btn-sm og-btn-danger" onClick={onRemove}>
            {t('validation.remove')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="og-validation-rule-edit">
      <div className="og-validation-edit-row">
        <label className="og-validation-edit-label">
          {t('validation.type')}
          <select
            value={editRule.type}
            onChange={(e) => handleTypeChange(e.target.value as ValidationType)}
            className="og-validation-edit-select"
          >
            {(['list', 'whole', 'decimal', 'date', 'textLength'] as ValidationType[]).map((type) => (
              <option key={type} value={type}>
                {t(`validation.type.${type}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {editRule.type === 'list' ? (
        <div className="og-validation-edit-row">
          <div className="og-validation-edit-label">
            <label htmlFor="og-validation-source">{t('validation.listSource')}</label>
            <div className="og-validation-list-source">
              <input
                ref={inputRef}
                id="og-validation-source"
                type="text"
                value={editRule.formula1}
                onChange={(e) => handleChange('formula1', e.target.value)}
                placeholder={t('validation.listPlaceholder')}
                className="og-validation-edit-input"
              />
              <button
                type="button"
                className="og-btn og-btn-secondary og-btn-sm"
                onClick={() => setShowSourcePicker(true)}
              >
                {t('validation.pickRange')}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="og-validation-edit-row">
            <label className="og-validation-edit-label">
              {t('validation.operator')}
              <select
                value={editRule.operator ?? 'between'}
                onChange={(e) => handleOperatorChange(e.target.value as ValidationOperator)}
                className="og-validation-edit-select"
                disabled={operators.length === 0}
              >
                {operators.map((op) => (
                  <option key={op} value={op}>
                    {t(`validation.operator.${op}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="og-validation-edit-row">
            <label className="og-validation-edit-label">
              {t('validation.formula1')}
              <input
                ref={inputRef}
                type="text"
                value={editRule.formula1}
                onChange={(e) => handleChange('formula1', e.target.value)}
                placeholder={t('validation.formula1Placeholder')}
                className="og-validation-edit-input"
              />
            </label>
          </div>

          {isTwoSided && (
            <div className="og-validation-edit-row">
              <label className="og-validation-edit-label">
                {t('validation.formula2')}
                <input
                  type="text"
                  value={editRule.formula2 ?? ''}
                  onChange={(e) => handleChange('formula2', e.target.value || undefined)}
                  placeholder={t('validation.formula2Placeholder')}
                  className="og-validation-edit-input"
                />
              </label>
            </div>
          )}
        </>
      )}

      <div className="og-validation-edit-row">
        <label className="og-validation-edit-label">
          {t('validation.allowBlank')}
          <input
            type="checkbox"
            checked={editRule.allowBlank ?? false}
            onChange={(e) => handleChange('allowBlank', e.target.checked)}
          />
        </label>
      </div>

      {editRule.type === 'list' && (
        <div className="og-validation-edit-row">
          <label className="og-validation-edit-label">
            {t('validation.hideDropdown')}
            <input
              type="checkbox"
              checked={editRule.hideDropdown ?? false}
              onChange={(e) => handleChange('hideDropdown', e.target.checked)}
            />
          </label>
        </div>
      )}

      <div className="og-validation-edit-row">
        {/* Three controls of one subject: each names itself, for a label names one control. */}
        <div className="og-validation-edit-label">
          <label htmlFor="og-validation-prompt-title">{t('validation.inputMessage')}</label>
          <input
            id="og-validation-prompt-title"
            type="text"
            aria-label={t('validation.promptTitlePlaceholder')}
            value={editRule.promptTitle ?? ''}
            onChange={(e) => handleChange('promptTitle', e.target.value || undefined)}
            placeholder={t('validation.promptTitlePlaceholder')}
            className="og-validation-edit-input og-validation-edit-input-small"
          />
          <input
            type="text"
            aria-label={t('validation.promptPlaceholder')}
            value={editRule.prompt ?? ''}
            onChange={(e) => handleChange('prompt', e.target.value || undefined)}
            placeholder={t('validation.promptPlaceholder')}
            className="og-validation-edit-input"
          />
        </div>
      </div>

      <div className="og-validation-edit-row">
        <div className="og-validation-edit-label">
          <label htmlFor="og-validation-error-style">{t('validation.errorAlert')}</label>
          <select
            id="og-validation-error-style"
            value={editRule.errorStyle ?? 'stop'}
            onChange={(e) => handleChange('errorStyle', e.target.value as ValidationErrorStyle)}
            className="og-validation-edit-select"
          >
            {ERROR_STYLES.map((style) => (
              <option key={style.value} value={style.value}>
                {t(style.label)}
              </option>
            ))}
          </select>
          <input
            type="text"
            aria-label={t('validation.errorTitlePlaceholder')}
            value={editRule.errorTitle ?? ''}
            onChange={(e) => handleChange('errorTitle', e.target.value || undefined)}
            placeholder={t('validation.errorTitlePlaceholder')}
            className="og-validation-edit-input og-validation-edit-input-small"
          />
          <input
            type="text"
            aria-label={t('validation.error.placeholder')}
            value={editRule.error ?? ''}
            onChange={(e) => handleChange('error', e.target.value || undefined)}
            placeholder={t('validation.error.placeholder')}
            className="og-validation-edit-input"
          />
        </div>
      </div>

      <div className="og-validation-edit-actions">
        <button type="button" className="og-btn og-btn-primary" onClick={handleSaveClick}>
          {t('validation.save')}
        </button>
        <button type="button" className="og-btn og-btn-secondary" onClick={handleCancelClick}>
          {t('validation.cancel')}
        </button>
        <button type="button" className="og-btn og-btn-ghost og-btn-danger" onClick={onRemove}>
          {t('validation.remove')}
        </button>
      </div>

      {showSourcePicker && (
        <ValidationListSourcePicker
          sheetNames={sheetNames}
          onPick={(range) => {
            handleChange('formula1', range);
            setShowSourcePicker(false);
          }}
          onCancel={() => setShowSourcePicker(false)}
          t={t}
        />
      )}
    </div>
  );
};