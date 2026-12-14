import React, { useState } from 'react';
import { X } from 'lucide-react';
import { SuiteModal } from './SuiteModal';
import { ConditionalFormatFields, kindNeedsValue } from './ConditionalFormatFields';
import { ConditionalRuleList } from './ConditionalRuleList';
import { useI18n } from '../i18n/I18nContext';
import { newRuleId } from '../engine/conditionalFormat';
import { formatRangeRef, normalizeRange } from '../engine/address';
import type {
  CellRange,
  ConditionalFormatKind,
  ConditionalFormatOperator,
  ConditionalFormatRule,
} from '../types/grid';

interface ConditionalFormatPanelProps {
  /** The range a new rule covers. */
  range: CellRange;
  /** The range a new rule covers, named in the panel. */
  rangeLabel: string;
  /** The rules the sheet already has. */
  rules: ConditionalFormatRule[];
  onAdd: (rule: ConditionalFormatRule) => void;
  /** Rewrites the rule the builder is editing, where it stands. */
  onUpdate: (rule: ConditionalFormatRule) => void;
  /** Swaps a rule of the list with its neighbour. */
  onMove: (id: string, direction: 'up' | 'down') => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}

/**
 * The rule builder of the conditional formatting: a condition over the selection and
 * the look a matching cell wears, plus the list of the rules the sheet already holds.
 */
export const ConditionalFormatPanel: React.FC<ConditionalFormatPanelProps> = ({
  range,
  rangeLabel,
  rules,
  onAdd,
  onUpdate,
  onMove,
  onRemove,
  onClose,
}) => {
  const { t } = useI18n();
  const [kind, setKind] = useState<ConditionalFormatKind>('cellValue');
  const [operator, setOperator] = useState<ConditionalFormatOperator>('greaterThan');
  const [value, setValue] = useState('');
  const [value2, setValue2] = useState('');
  const [fillColor, setFillColor] = useState('');
  const [fontColor, setFontColor] = useState('');
  const [minColor, setMinColor] = useState('FCE4D6');
  const [maxColor, setMaxColor] = useState('C6E0B4');
  const [barColor, setBarColor] = useState('1B5E3F');
  const [bold, setBold] = useState(false);
  const [problem, setProblem] = useState('');
  /** The rule the builder rewrites; empty while it builds a new one. */
  const [editing, setEditing] = useState<ConditionalFormatRule | null>(null);

  // While a rule is edited, the intro names the range the rule already has, not the
  // selection the panel was opened over: an edit does not move a rule's bounds.
  const rangeInView = editing
    ? formatRangeRef({
        start: { row: editing.minRow, col: editing.minCol },
        end: { row: editing.maxRow, col: editing.maxCol },
      })
    : rangeLabel;

  const handleKindChange = (next: ConditionalFormatKind) => {
    setKind(next);
    setProblem('');
    if (next === 'colorScale') {
      if (!minColor) setMinColor('FCE4D6');
      if (!maxColor) setMaxColor('C6E0B4');
    } else if (next === 'dataBar') {
      if (!barColor) setBarColor('1B5E3F');
    }
  };

  const submit = () => {
    const needsVal = kindNeedsValue(kind);
    if (needsVal && !value.trim()) {
      setProblem(t('cond.noValue'));
      return;
    }
    if (kind === 'cellValue' && operator === 'between' && !value2.trim()) {
      setProblem(t('cond.noValue2'));
      return;
    }
    if (kind === 'colorScale') {
      if (!minColor || !maxColor) {
        setProblem(t('cond.noColors'));
        return;
      }
    } else if (kind === 'dataBar') {
      if (!barColor) {
        setProblem(t('cond.noBarColor'));
        return;
      }
    } else if (!fillColor && !fontColor && !bold) {
      setProblem(t('cond.noStyle'));
      return;
    }

    const isVisualScale = kind === 'colorScale' || kind === 'dataBar';
    const look = {
      kind,
      operator,
      value: needsVal ? value.trim() : '',
      value2: kind === 'cellValue' && operator === 'between' ? value2.trim() : undefined,
      fillColor: isVisualScale ? undefined : fillColor || undefined,
      fontColor: isVisualScale ? undefined : fontColor || undefined,
      bold: isVisualScale ? undefined : bold || undefined,
      minColor: kind === 'colorScale' ? minColor : undefined,
      maxColor: kind === 'colorScale' ? maxColor : undefined,
      barColor: kind === 'dataBar' ? barColor : undefined,
    };
    if (editing) {
      // The edit rewrites the rule where it stands: same name, same range, same place
      // in the priority order.
      onUpdate({ ...editing, ...look });
      setEditing(null);
    } else {
      const fresh = normalizeRange(range);
      onAdd({
        id: newRuleId(),
        minRow: fresh.minRow,
        maxRow: fresh.maxRow,
        minCol: fresh.minCol,
        maxCol: fresh.maxCol,
        ...look,
      });
    }
    setValue('');
    setValue2('');
    setProblem('');
  };

  /** Loads a rule of the list into the builder. */
  const startEdit = (rule: ConditionalFormatRule) => {
    setEditing(rule);
    setKind(rule.kind);
    setOperator(rule.operator);
    setValue(rule.value);
    setValue2(rule.value2 ?? '');
    setFillColor(rule.fillColor ?? '');
    setFontColor(rule.fontColor ?? '');
    setMinColor(rule.minColor ?? 'FCE4D6');
    setMaxColor(rule.maxColor ?? 'C6E0B4');
    setBarColor(rule.barColor ?? '1B5E3F');
    setBold(rule.bold === true);
    setProblem('');
  };

  /** Gives the builder its add form back. */
  const stopEdit = () => {
    setEditing(null);
    setProblem('');
  };

  return (
    <SuiteModal ariaLabel={t('cond.aria')} onClose={onClose} className="og-cond-panel og-modal-shell">
      <div className="og-modal-head">
        <h2>{t('cond.title')}</h2>
        <button
          type="button"
          className="og-btn og-btn-icon og-modal-close"
          onClick={onClose}
          aria-label={t('cond.close')}
          title={t('cond.close')}
        >
          <X size={15} />
        </button>
      </div>
      <div className="og-modal-body">
        <p className="og-cond-intro">{t('cond.intro', { range: rangeInView })}</p>

        <ConditionalFormatFields
          kind={kind}
          operator={operator}
          value={value}
          value2={value2}
          fillColor={fillColor}
          fontColor={fontColor}
          minColor={minColor}
          maxColor={maxColor}
          barColor={barColor}
          bold={bold}
          onKindChange={handleKindChange}
          onOperatorChange={setOperator}
          onValueChange={setValue}
          onValue2Change={setValue2}
          onFillColorChange={setFillColor}
          onFontColorChange={setFontColor}
          onMinColorChange={setMinColor}
          onMaxColorChange={setMaxColor}
          onBarColorChange={setBarColor}
          onBoldChange={setBold}
        />

        {problem ? <p className="og-cond-problem">{problem}</p> : null}

        <button
          type="button"
          className="og-btn og-btn-primary"
          onClick={submit}
          title={editing ? t('cond.updateTitle') : t('cond.addTitle')}
        >
          {editing ? t('cond.update') : t('cond.add')}
        </button>
        {editing ? (
          <button type="button" className="og-btn" onClick={stopEdit} aria-label={t('cond.cancelEdit')}>
            {t('cond.cancelEdit')}
          </button>
        ) : null}
        {editing ? <p className="og-cond-note">{t('cond.editing')}</p> : null}

        <h3 className="og-cond-rules-title">{t('cond.rules')}</h3>
        {rules.length === 0 ? (
          <p className="og-cond-empty">{t('cond.empty')}</p>
        ) : (
          <ConditionalRuleList
            rules={rules}
            editingId={editing?.id}
            onEdit={startEdit}
            onMove={onMove}
            onRemove={onRemove}
          />
        )}
      </div>
    </SuiteModal>
  );
};
