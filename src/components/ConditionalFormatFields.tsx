import React from 'react';
import { SwatchPicker } from './SwatchPicker';
import { operatorLabel } from './condLabels';
import { useI18n } from '../i18n/I18nContext';
import type { ConditionalFormatKind, ConditionalFormatOperator } from '../types/grid';

export const FILL_COLORS = ['FFF2CC', 'FCE4D6', 'E2EFDA', 'DDEBF7', 'E4DFEC', 'C6E0B4', 'F8CBAD', 'D9D9D9'];
export const FONT_COLORS = ['000000', '7F5F00', 'C00000', 'E36C09', '2E7D32', '1F6FB2', '6C3FA0', '595959'];
export const BAR_COLORS = ['1B5E3F', '1F6FB2', '2E7D32', 'E36C09', 'C00000', '6C3FA0', '7F5F00', '595959'];

export const OPERATORS: ConditionalFormatOperator[] = [
  'greaterThan',
  'lessThan',
  'greaterOrEqual',
  'lessOrEqual',
  'equal',
  'notEqual',
  'between',
];

const KIND_OPTIONS: Array<{ value: ConditionalFormatKind; labelKey: 'cond.kindValue' | 'cond.kindText' | 'cond.kindStartsWith' | 'cond.kindEndsWith' | 'cond.kindDuplicate' | 'cond.kindUnique' | 'cond.kindColorScale' | 'cond.kindDataBar' }> = [
  { value: 'cellValue', labelKey: 'cond.kindValue' },
  { value: 'textContains', labelKey: 'cond.kindText' },
  { value: 'textStartsWith', labelKey: 'cond.kindStartsWith' },
  { value: 'textEndsWith', labelKey: 'cond.kindEndsWith' },
  { value: 'duplicateValues', labelKey: 'cond.kindDuplicate' },
  { value: 'uniqueValues', labelKey: 'cond.kindUnique' },
  { value: 'colorScale', labelKey: 'cond.kindColorScale' },
  { value: 'dataBar', labelKey: 'cond.kindDataBar' },
];

export function kindNeedsValue(kind: ConditionalFormatKind): boolean {
  return (
    kind === 'cellValue' ||
    kind === 'textContains' ||
    kind === 'textStartsWith' ||
    kind === 'textEndsWith'
  );
}

interface ConditionalFormatFieldsProps {
  kind: ConditionalFormatKind;
  operator: ConditionalFormatOperator;
  value: string;
  value2: string;
  fillColor: string;
  fontColor: string;
  minColor: string;
  maxColor: string;
  barColor: string;
  bold: boolean;
  onKindChange: (kind: ConditionalFormatKind) => void;
  onOperatorChange: (op: ConditionalFormatOperator) => void;
  onValueChange: (val: string) => void;
  onValue2Change: (val: string) => void;
  onFillColorChange: (color: string) => void;
  onFontColorChange: (color: string) => void;
  onMinColorChange: (color: string) => void;
  onMaxColorChange: (color: string) => void;
  onBarColorChange: (color: string) => void;
  onBoldChange: (bold: boolean) => void;
}

/** Form inputs and colour swatch pickers for building or editing a conditional format rule. */
export const ConditionalFormatFields: React.FC<ConditionalFormatFieldsProps> = ({
  kind,
  operator,
  value,
  value2,
  fillColor,
  fontColor,
  minColor,
  maxColor,
  barColor,
  bold,
  onKindChange,
  onOperatorChange,
  onValueChange,
  onValue2Change,
  onFillColorChange,
  onFontColorChange,
  onMinColorChange,
  onMaxColorChange,
  onBarColorChange,
  onBoldChange,
}) => {
  const { t } = useI18n();
  const showValue = kindNeedsValue(kind);
  const showBetween = kind === 'cellValue' && operator === 'between';

  return (
    <div className="og-cond-grid">
      <label className="og-cond-field">
        <span>{t('cond.kind')}</span>
        <select
          className="og-select"
          value={kind}
          onChange={(e) => onKindChange(e.target.value as ConditionalFormatKind)}
        >
          {KIND_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {t(opt.labelKey)}
            </option>
          ))}
        </select>
      </label>

      {kind === 'cellValue' ? (
        <label className="og-cond-field">
          <span>{t('cond.operator')}</span>
          <select
            className="og-select"
            value={operator}
            onChange={(e) => onOperatorChange(e.target.value as ConditionalFormatOperator)}
          >
            {OPERATORS.map((op) => (
              <option key={op} value={op}>
                {operatorLabel(op, t)}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {showValue ? (
        <label className="og-cond-field">
          <span>{showBetween ? t('cond.valueMin') : t('cond.value')}</span>
          <input
            type="text"
            className="og-input"
            value={value}
            placeholder={t('cond.valuePlaceholder')}
            onChange={(e) => onValueChange(e.target.value)}
          />
        </label>
      ) : null}

      {showBetween ? (
        <label className="og-cond-field">
          <span>{t('cond.valueMax')}</span>
          <input
            type="text"
            className="og-input"
            value={value2}
            placeholder={t('cond.valueMaxPlaceholder')}
            onChange={(e) => onValue2Change(e.target.value)}
          />
        </label>
      ) : null}

      {kind === 'colorScale' ? (
        <>
          <SwatchPicker
            label={t('cond.minColor')}
            colors={FILL_COLORS}
            value={minColor}
            noneLabel={t('cond.none')}
            onChange={onMinColorChange}
          />
          <SwatchPicker
            label={t('cond.maxColor')}
            colors={FILL_COLORS}
            value={maxColor}
            noneLabel={t('cond.none')}
            onChange={onMaxColorChange}
          />
        </>
      ) : kind === 'dataBar' ? (
        <SwatchPicker
          label={t('cond.barColor')}
          colors={BAR_COLORS}
          value={barColor}
          noneLabel={t('cond.none')}
          onChange={onBarColorChange}
        />
      ) : (
        <>
          <label className="og-cond-field og-cond-check">
            <input
              type="checkbox"
              checked={bold}
              onChange={(e) => onBoldChange(e.target.checked)}
            />
            <span>{t('cond.bold')}</span>
          </label>

          <SwatchPicker
            label={t('cond.fill')}
            colors={FILL_COLORS}
            value={fillColor}
            noneLabel={t('cond.none')}
            onChange={onFillColorChange}
          />

          <SwatchPicker
            label={t('cond.font')}
            colors={FONT_COLORS}
            value={fontColor}
            noneLabel={t('cond.none')}
            onChange={onFontColorChange}
          />
        </>
      )}
    </div>
  );
};
