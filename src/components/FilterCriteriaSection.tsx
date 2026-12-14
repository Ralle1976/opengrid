import React, { useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { sanitizeCriteria } from '../engine/filterCriteria';
import type { ColumnFilterCriteria, FilterCriteriaOperator } from '../types/grid';

/** The conditions the menu offers, in the order a spreadsheet lists them. */
const CONDITION_OPS: FilterCriteriaOperator[] = [
  'greaterThan',
  'greaterOrEqual',
  'lessThan',
  'lessOrEqual',
  'equal',
  'notEqual',
  'beginsWith',
  'endsWith',
  'contains',
];

interface FilterCriteriaSectionProps {
  /** The conditions the column is narrowed by, instead of its list of values. */
  criteria: ColumnFilterCriteria | undefined;
  /** The new conditions the column is narrowed by; undefined drops them. */
  onCriteriaChange: (criteria: ColumnFilterCriteria | undefined) => void;
}

/**
 * The two rows of condition and value that narrow a column by its look - greater
 * than, begins with, the like. Apply commits them as the column's custom filter;
 * while a custom filter stands, the list of values above stands all ticked.
 */
export const FilterCriteriaSection: React.FC<FilterCriteriaSectionProps> = ({
  criteria,
  onCriteriaChange,
}) => {
  const { t } = useI18n();

  // The conditions a user is typing stand as a draft until Apply commits them. The
  // menu mounts anew at every opening, so the draft starts from the criteria.
  const EMPTY_DRAFT: ColumnFilterCriteria = {
    join: 'and',
    conditions: [
      { op: 'greaterThan', value: '' },
      { op: 'lessThan', value: '' },
    ],
  };
  const [draft, setDraft] = useState<ColumnFilterCriteria>(() => {
    const kept = sanitizeCriteria(criteria);
    const empty = EMPTY_DRAFT.conditions;
    if (!kept) return EMPTY_DRAFT;
    return {
      join: kept.join,
      conditions: [
        kept.conditions[0] ?? empty[0],
        kept.conditions[1] ?? empty[1],
      ],
    };
  });

  const setCondition = (slot: number, patch: Partial<ColumnFilterCriteria['conditions'][number]>) => {
    setDraft((current) => ({
      join: current.join,
      conditions: current.conditions.map((condition, index) =>
        index === slot ? { ...condition, ...patch } : condition
      ),
    }));
  };

  // Apply keeps the conditions that name a value; without any, the column is
  // let through again.
  const applyCriteria = () => {
    const kept = draft.conditions.filter((condition) => condition.value.trim() !== '');
    onCriteriaChange(kept.length === 0 ? undefined : sanitizeCriteria({ join: draft.join, conditions: kept }));
  };

  const clearCriteria = () => {
    setDraft(EMPTY_DRAFT);
    onCriteriaChange(undefined);
  };

  return (
    <div className="og-filter-criteria">
      <div className="og-filter-criteria-title">{t('filter.custom')}</div>
      {draft.conditions.map((condition, slot) => (
        <div key={slot} className="og-filter-cond">
          <select
            className="og-select"
            aria-label={t('filter.custom')}
            value={condition.op}
            onChange={(e) => setCondition(slot, { op: e.target.value as FilterCriteriaOperator })}
          >
            {CONDITION_OPS.map((op) => (
              <option key={op} value={op}>
                {t(`filter.op.${op}`)}
              </option>
            ))}
          </select>
          <input
            type="text"
            className="og-input"
            aria-label={t('filter.custom')}
            value={condition.value}
            onChange={(e) => setCondition(slot, { value: e.target.value })}
          />
        </div>
      ))}
      <div className="og-filter-cond og-filter-cond-join">
        <select
          className="og-select"
          aria-label={t('filter.join')}
          value={draft.join}
          onChange={(e) =>
            setDraft((current) => ({ ...current, join: e.target.value === 'or' ? 'or' : 'and' }))
          }
        >
          <option value="and">{t('filter.join.and')}</option>
          <option value="or">{t('filter.join.or')}</option>
        </select>
      </div>
      <div className="og-filter-criteria-actions">
        <button type="button" className="og-btn" onClick={applyCriteria}>
          {t('filter.apply')}
        </button>
        <button type="button" className="og-btn" onClick={clearCriteria}>
          {t('filter.clear')}
        </button>
      </div>
    </div>
  );
};
