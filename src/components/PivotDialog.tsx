import React, { useRef, useEffect } from 'react';
import { SuiteModal } from './SuiteModal';
import { PivotFieldList } from './PivotFieldList';
import { AlertCircle, RefreshCw } from 'lucide-react';
import type { PivotValueField } from '../extensions/pivot';
import type { PivotValueFormat } from '../types/pivot';

interface PivotDialogProps {
  /** Whether the dialog is open */
  open: boolean;
  /** Called when the dialog should close */
  onClose: () => void;
  /** Source range string (e.g., "Data!A1:F8") */
  source: string;
  /** Called when source changes */
  onSourceChange: (source: string) => void;
  /** Whether the first row has headers */
  hasHeader: boolean;
  /** Called when header toggle changes */
  onHasHeaderChange: (hasHeader: boolean) => void;
  /** Row fields */
  rowFields: PivotValueField[];
  /** Called when row fields change */
  onRowFieldsChange: (fields: PivotValueField[]) => void;
  /** Column fields */
  columnFields: PivotValueField[];
  /** Called when column fields change */
  onColumnFieldsChange: (fields: PivotValueField[]) => void;
  /** Value fields */
  valueFields: PivotValueField[];
  /** Called when value fields change */
  onValueFieldsChange: (fields: PivotValueField[]) => void;
  /** Totals & target */
  /** Row totals enabled */
  totalsRows: boolean;
  /** Called when row totals toggle changes */
  onTotalsRowsChange: (enabled: boolean) => void;
  /** Column totals enabled */
  totalsColumns: boolean;
  /** Called when column totals toggle changes */
  onTotalsColumnsChange: (enabled: boolean) => void;
  /** Display format for generated value cells and totals */
  valueFormat?: PivotValueFormat;
  /** Called when value format changes */
  onValueFormatChange?: (format: PivotValueFormat) => void;
  /** Whether an existing pivot sheet can be refreshed from here */
  hasStoredPivot?: boolean;
  /** Trigger 1-click refresh of existing workbook pivot(s) */
  onRefreshPivot?: () => void;
  /** Target sheet name */
  target: string;
  /** Called when target changes */
  onTargetChange: (target: string) => void;
  /** Available columns for the current source */
  availableFields: { col: number; name: string }[];
  /** Current refusal message, if any */
  refusal: string | null;
  /** Called when Create is clicked */
  onCreate: () => void;
  /** Translate function */
  t: (key: string, vars?: Record<string, string | number>) => string;
  /** Ref for the grid to return focus to */
  returnFocusRef: React.RefObject<HTMLElement | null>;
}

export const PivotDialog: React.FC<PivotDialogProps> = ({
  open,
  onClose,
  source,
  onSourceChange,
  hasHeader,
  onHasHeaderChange,
  rowFields,
  onRowFieldsChange,
  columnFields,
  onColumnFieldsChange,
  valueFields,
  onValueFieldsChange,
  totalsRows,
  onTotalsRowsChange,
  totalsColumns,
  onTotalsColumnsChange,
  valueFormat = 'auto',
  onValueFormatChange,
  hasStoredPivot = false,
  onRefreshPivot,
  target,
  onTargetChange,
  availableFields,
  refusal,
  onCreate,
  t,
  returnFocusRef,
}) => {
  const initialFocusRef = useRef<HTMLInputElement>(null);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, onClose]);

  // Focus management
  useEffect(() => {
    if (open && initialFocusRef.current) {
      initialFocusRef.current.focus();
    }
  }, [open]);

  const removeRowField = (_col: number, index: number) => {
    onRowFieldsChange(rowFields.filter((_, i) => i !== index));
  };

  const removeColumnField = (_col: number, index: number) => {
    onColumnFieldsChange(columnFields.filter((_, i) => i !== index));
  };

  const removeValueField = (_col: number, index: number) => {
    onValueFieldsChange(valueFields.filter((_, i) => i !== index));
  };

  const handleValueAggChange = (_col: number, agg: PivotValueField['agg'], index: number) => {
    onValueFieldsChange(valueFields.map((f, i) => (i === index ? { ...f, agg } : f)));
  };

  const canCreate = Boolean(
    source.trim() &&
    (rowFields.length > 0 || columnFields.length > 0) &&
    valueFields.length > 0 &&
    target.trim() &&
    !refusal
  );

  return (
    <SuiteModal
      ariaLabel={t('pivot.dialog.title')}
      onClose={onClose}
      initialFocusRef={initialFocusRef}
      returnFocusRef={returnFocusRef}
      className="pivot-dialog"
    >
      <h2>{t('pivot.dialog.title')}</h2>

      <div className="pivot-dialog__section pivot-dialog__source-row">
        <label htmlFor="pivot-source" className="pivot-dialog__section-title" style={{ marginBottom: 0, marginRight: 8, whiteSpace: 'nowrap' }}>
          {t('pivot.field.source')}
        </label>
        <input
          ref={initialFocusRef}
          id="pivot-source"
          type="text"
          className="pivot-dialog__source-input"
          value={source}
          onChange={(e) => onSourceChange(e.target.value)}
          placeholder={t('pivot.source.placeholder')}
          aria-describedby="pivot-source-desc"
        />
        <span id="pivot-source-desc" className="pivot-dialog__field-list-empty" style={{ padding: 0, fontSize: '11px' }}>
          {t('pivot.source.hint')}
        </span>
      </div>

      <div className="pivot-dialog__section pivot-dialog__source-row">
        <label className="pivot-dialog__checkbox">
          <input
            type="checkbox"
            checked={hasHeader}
            onChange={(e) => onHasHeaderChange(e.target.checked)}
          />
          {t('pivot.field.hasHeader')}
        </label>
      </div>

      <div className="pivot-dialog__section">
        <div className="pivot-dialog__fields">
          <PivotFieldList
            title={t('pivot.field.rows')}
            fields={rowFields}
            availableFields={availableFields}
            onChange={onRowFieldsChange}
            onRemove={removeRowField}
            multiple={true}
            ariaLabel={t('pivot.field.rowsAria')}
            emptyMessage={t('pivot.field.rowsEmpty')}
            addButtonText={t('pivot.field.add')}
            t={t}
          />
          <PivotFieldList
            title={t('pivot.field.columns')}
            fields={columnFields}
            availableFields={availableFields}
            onChange={onColumnFieldsChange}
            onRemove={removeColumnField}
            multiple={false}
            ariaLabel={t('pivot.field.columnsAria')}
            emptyMessage={t('pivot.field.columnsEmpty')}
            addButtonText={t('pivot.field.add')}
            t={t}
          />
          <PivotFieldList
            title={t('pivot.field.values')}
            fields={valueFields}
            availableFields={availableFields}
            onChange={onValueFieldsChange}
            onRemove={removeValueField}
            onAggChange={handleValueAggChange}
            allowDuplicates={true}
            multiple={true}
            ariaLabel={t('pivot.field.valuesAria')}
            emptyMessage={t('pivot.field.valuesEmpty')}
            addButtonText={t('pivot.field.add')}
            t={t}
          />
          <PivotFieldList
            title={t('pivot.field.filters')}
            fields={[]}
            availableFields={[]}
            onChange={() => {}}
            onRemove={() => {}}
            multiple={false}
            ariaLabel={t('pivot.field.filtersAria')}
            emptyMessage={t('pivot.field.filtersEmpty')}
            addButtonText={t('pivot.field.add')}
            nothingToAdd={t('pivot.field.filtersEmpty')}
            t={t}
          />
        </div>
      </div>

      <div className="pivot-dialog__section pivot-dialog__totals">
        <label className="pivot-dialog__total-option">
          <input
            type="checkbox"
            checked={totalsRows}
            onChange={(e) => onTotalsRowsChange(e.target.checked)}
          />
          {t('pivot.field.totalsRows')}
        </label>
        <label className="pivot-dialog__total-option">
          <input
            type="checkbox"
            checked={totalsColumns}
            onChange={(e) => onTotalsColumnsChange(e.target.checked)}
          />
          {t('pivot.field.totalsColumns')}
        </label>
        <label className="pivot-dialog__format-option">
          <span>{t('pivot.field.valueFormat')}</span>
          <select
            id="pivot-value-format"
            className="pivot-dialog__format-select"
            value={valueFormat}
            onChange={(e) => onValueFormatChange?.(e.target.value as PivotValueFormat)}
          >
            <option value="auto">{t('pivot.format.auto')}</option>
            <option value="integer">{t('pivot.format.integer')}</option>
            <option value="decimal2">{t('pivot.format.decimal2')}</option>
            <option value="currencyEur">{t('pivot.format.currencyEur')}</option>
            <option value="currencyUsd">{t('pivot.format.currencyUsd')}</option>
            <option value="percent">{t('pivot.format.percent')}</option>
          </select>
        </label>
      </div>

      <div className="pivot-dialog__section pivot-dialog__target">
        <label htmlFor="pivot-target" className="pivot-dialog__target-label">
          {t('pivot.field.target')}
        </label>
        <input
          id="pivot-target"
          type="text"
          className="pivot-dialog__target-input"
          value={target}
          onChange={(e) => onTargetChange(e.target.value)}
          placeholder={t('pivot.target.placeholder')}
        />
      </div>

      <div className="pivot-dialog__limits">
        <p>{t('pivot.form.limits')}</p>
        <p>{t('pivot.form.later')}</p>
        <p>{t('pivot.form.native')}</p>
      </div>

      {/* What the form ends by stands together: the refusal beside the button it stops, where the
          eye falls on a button that will not — in a window that shows less than the whole form. */}
      <div className="pivot-dialog__footer">
        {refusal && (
          <div className="pivot-dialog__refusal" role="alert">
            <AlertCircle size={16} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
            {refusal}
          </div>
        )}

        <div className="pivot-dialog__actions">
          {hasStoredPivot && onRefreshPivot && (
            <button
              type="button"
              className="pivot-dialog__btn pivot-dialog__btn--refresh"
              data-pivot="dialog-refresh"
              onClick={onRefreshPivot}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>{t('pivot.command.refresh')}</span>
            </button>
          )}
          <button
            type="button"
            className="pivot-dialog__btn"
            onClick={onClose}
          >
            {t('pivot.cancel')}
          </button>
          <button
            type="button"
            className={`pivot-dialog__btn pivot-dialog__btn--primary ${!canCreate ? 'disabled' : ''}`}
            onClick={onCreate}
            disabled={!canCreate}
          >
            {t('pivot.command.insert')}
          </button>
        </div>
      </div>
    </SuiteModal>
  );
};