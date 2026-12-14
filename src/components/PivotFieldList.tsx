import React, { useRef, useEffect, useState } from 'react';
import { useDragDrop } from './useDragDrop';
import type { PivotValueField } from '../extensions/pivot';

interface PivotFieldListProps {
  /** Title of the list (Rows, Columns, Values, Filters) */
  title: string;
  /** Fields currently in this list */
  fields: PivotValueField[];
  /** Available fields from source that can be added */
  availableFields: { col: number; name: string }[];
  /** Called when fields change */
  onChange: (fields: PivotValueField[]) => void;
  /** Called when a field is removed */
  onRemove: (col: number, index: number) => void;
  /** Called when aggregation changes (for Values list) */
  onAggChange?: (col: number, agg: PivotValueField['agg'], index: number) => void;
  /** Whether the same source column can appear multiple times with different aggregations */
  allowDuplicates?: boolean;
  /** Whether this list accepts multiple fields */
  multiple?: boolean;
  /** Aria label for the list */
  ariaLabel: string;
  /** Empty state message */
  emptyMessage: string;
  /** Button text for adding fields */
  addButtonText: string;
  /** What the add menu says when it holds no field to offer; absent, that every field is added */
  nothingToAdd?: string;
  /** Translate function for the aggregation names and the field actions */
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const AGGREGATIONS: { value: PivotValueField['agg']; labelKey: string }[] = [
  { value: 'sum', labelKey: 'pivot.agg.sum' },
  { value: 'count', labelKey: 'pivot.agg.count' },
  { value: 'average', labelKey: 'pivot.agg.average' },
  { value: 'min', labelKey: 'pivot.agg.min' },
  { value: 'max', labelKey: 'pivot.agg.max' },
];

export const PivotFieldList: React.FC<PivotFieldListProps> = ({
  title,
  fields,
  availableFields,
  onChange,
  onRemove,
  onAggChange,
  allowDuplicates = false,
  multiple = true,
  ariaLabel,
  emptyMessage,
  addButtonText,
  nothingToAdd,
  t,
}) => {
  const listRef = useRef<HTMLDivElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const addMenuRef = useRef<HTMLDivElement>(null);
  const [openMenu, setOpenMenu] = useState(false);

  // A pointer that goes elsewhere closes the menu. The add button of the list is left alone:
  // its click toggles the menu, and a press that closed it here would be undone by that click.
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      const menu = addMenuRef.current;
      if (!menu) return;
      const target = e.target as Node;
      if (!menu.contains(target) && !addButtonRef.current?.contains(target)) {
        setOpenMenu(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  const canAddField = (col: number): boolean => {
    if (!allowDuplicates) {
      return !fields.some((f) => f.col === col);
    }
    return AGGREGATIONS.some(
      (a) => !fields.some((f) => f.col === col && (f.agg ?? 'sum') === a.value)
    );
  };

  const addField = (col: number) => {
    if (!canAddField(col)) return;
    const fieldName = availableFields.find((f) => f.col === col)?.name ?? '';
    const nextAgg = allowDuplicates
      ? (AGGREGATIONS.find(
          (a) => !fields.some((f) => f.col === col && (f.agg ?? 'sum') === a.value)
        )?.value ?? 'sum')
      : 'sum';
    const newField: PivotValueField = { col, name: fieldName, agg: nextAgg };
    onChange([...fields, newField]);
    setOpenMenu(false);
  };

  const removeField = (col: number, index: number) => {
    onRemove(col, index);
  };

  const handleAggChange = (col: number, agg: PivotValueField['agg'], index: number) => {
    onAggChange?.(col, agg, index);
  };

  const { dropTargetProps, isOver, canDrop } = useDragDrop({
    accept: 'pivot-field',
    onDrop: (data) => {
      if (typeof data === 'object' && data && 'col' in data) {
        addField(Number(data.col));
      }
    },
  });

  return (
    <div className="pivot-dialog__field-list">
      <div className="pivot-dialog__field-list-label">
        <span>{title}</span>
        <button
          ref={addButtonRef}
          type="button"
          className="pivot-dialog__field-list-add og-btn og-btn--small"
          onClick={() => setOpenMenu(!openMenu)}
          aria-haspopup="listbox"
          aria-expanded={openMenu}
          aria-label={addButtonText}
        >
          + {addButtonText}
        </button>
      </div>

      <div
        ref={listRef}
        className="pivot-dialog__field-list-items"
        role="listbox"
        aria-label={ariaLabel}
        aria-multiselectable={multiple}
        {...dropTargetProps}
        data-drag-over={isOver && canDrop}
      >
        {fields.length === 0 ? (
          <div className="pivot-dialog__field-list-empty" role="option" aria-disabled="true">
            {emptyMessage}
          </div>
        ) : (
          fields.map((field, index) => (
            <div
              key={`${field.col}-${index}`}
              className="pivot-dialog__field-item"
              role="option"
              data-index={index}
              data-col={field.col}
              draggable
              data-drag-type="pivot-field"
              data-drag-data={{ col: field.col, name: field.name, agg: field.agg }}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('application/json', JSON.stringify({
                  col: field.col,
                  name: field.name,
                  agg: field.agg,
                }));
              }}
            >
              <span className="pivot-dialog__field-item-name" title={field.name}>
                {field.name}
              </span>
              {onAggChange && (
                <select
                  className="pivot-dialog__field-item-agg"
                  value={field.agg ?? 'sum'}
                  onChange={(e) => handleAggChange(field.col, e.target.value as PivotValueField['agg'], index)}
                  aria-label={t('pivot.field.aggAria', { field: field.name ?? '' })}
                >
                  {AGGREGATIONS.map((a) => (
                    <option key={a.value} value={a.value}>
                      {t(a.labelKey)}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                className="pivot-dialog__field-item-remove og-btn og-btn--small og-btn--ghost"
                onClick={() => removeField(field.col, index)}
                aria-label={t('pivot.field.removeAria', { field: field.name ?? '' })}
              >
                ×
              </button>
            </div>
          ))
        )}
      </div>

      {openMenu && (
        <div
          ref={addMenuRef}
          className="pivot-dialog__add-menu-list"
          role="listbox"
          aria-label={t('pivot.field.addMenuAria')}
        >
          {availableFields
            .filter((f) => canAddField(f.col))
            .map((field) => (
              <div
                key={field.col}
                className="pivot-dialog__add-menu-item"
                role="option"
                onClick={() => addField(field.col)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    addField(field.col);
                  }
                }}
                tabIndex={0}
              >
                {field.name}
              </div>
            ))}
          {availableFields.every((f) => !canAddField(f.col)) && (
            <div className="pivot-dialog__add-menu-item" style={{ color: 'var(--og-text-muted)' }}>
              {nothingToAdd ?? t('pivot.field.allAdded')}
            </div>
          )}
        </div>
      )}
    </div>
  );
};