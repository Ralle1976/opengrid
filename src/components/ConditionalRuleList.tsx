import { useI18n } from '../i18n/I18nContext';
import { formatRangeRef } from '../engine/address';
import { lookLabel, ruleConditionLabel } from './condLabels';
import type { ConditionalFormatRule } from '../types/grid';

interface ConditionalRuleListProps {
  rules: ConditionalFormatRule[];
  editingId: string | undefined;
  onEdit: (rule: ConditionalFormatRule) => void;
  onMove: (id: string, direction: 'up' | 'down') => void;
  onRemove: (id: string) => void;
}

function RulePreviewChip({ rule }: { rule: ConditionalFormatRule }) {
  if (rule.kind === 'colorScale') {
    return (
      <span className="og-cond-rule-chip og-cond-chip-scale" aria-hidden="true">
        <span style={{ background: `#${rule.minColor ?? 'FCE4D6'}` }} />
        <span style={{ background: `#${rule.maxColor ?? 'C6E0B4'}` }} />
      </span>
    );
  }
  if (rule.kind === 'dataBar') {
    return (
      <span className="og-cond-rule-chip og-cond-chip-bar" aria-hidden="true">
        <span style={{ background: `#${rule.barColor ?? '1B5E3F'}` }} />
      </span>
    );
  }
  return (
    <span
      className="og-cond-rule-chip"
      style={{
        background: rule.fillColor ? `#${rule.fillColor}` : undefined,
        color: rule.fontColor ? `#${rule.fontColor}` : undefined,
        fontWeight: rule.bold ? 700 : undefined,
      }}
      aria-hidden="true"
    >
      Aa
    </span>
  );
}

export const ConditionalRuleList = ({
  rules,
  editingId,
  onEdit,
  onMove,
  onRemove,
}: ConditionalRuleListProps) => {
  const { t } = useI18n();
  return (
    <ul className="og-cond-rules">
      {rules.map((rule, at) => (
        <li key={rule.id} className={rule.id === editingId ? 'is-editing' : undefined}>
          <RulePreviewChip rule={rule} />
          <span className="og-cond-rule-text">
            <span>{ruleConditionLabel(rule, t)}</span>
            <span className="og-cond-rule-where">
              {formatRangeRef({
                start: { row: rule.minRow, col: rule.minCol },
                end: { row: rule.maxRow, col: rule.maxCol },
              })}
              {lookLabel(rule, t) ? ` · ${lookLabel(rule, t)}` : ''}
            </span>
          </span>
          <span className="og-cond-rule-actions">
            <button
              type="button"
              className="og-btn og-btn-icon"
              disabled={at === 0}
              onClick={() => onMove(rule.id, 'up')}
              aria-label={t('cond.moveUp')}
              title={t('cond.moveUp')}
            >
              ↑
            </button>
            <button
              type="button"
              className="og-btn og-btn-icon"
              disabled={at === rules.length - 1}
              onClick={() => onMove(rule.id, 'down')}
              aria-label={t('cond.moveDown')}
              title={t('cond.moveDown')}
            >
              ↓
            </button>
            <button
              type="button"
              className="og-btn og-btn-icon"
              onClick={() => onEdit(rule)}
              aria-label={t('cond.edit')}
              title={t('cond.edit')}
            >
              ✎
            </button>
            <button
              type="button"
              className="og-btn og-btn-icon"
              onClick={() => onRemove(rule.id)}
              aria-label={t('cond.remove')}
              title={t('cond.removeTitle')}
            >
              ×
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
};
