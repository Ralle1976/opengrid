import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { FilterCriteriaSection } from './FilterCriteriaSection';
import type { ColumnFilterCriteria } from '../types/grid';
import type { SortDirection } from '../engine/sort';

interface FilterColumnMenuProps {
  /** The column letter the list belongs to, named for the screen reader. */
  columnLabel: string;
  /** The distinct values of the column, blanks among them. */
  values: string[];
  /** The values that pass; undefined means the column is not narrowed at all. */
  allowed: string[] | undefined;
  /** The conditions the column is narrowed by, instead of its list of values. */
  criteria: ColumnFilterCriteria | undefined;
  /** How many rows the filter hides in the whole sheet. */
  hiddenCount: number;
  /** The place the list hangs at, taken from the button that opened it. */
  anchor: { left: number; top: number; bottom: number };
  /** The new set of values that pass; undefined lets the column through again. */
  onChange: (values: string[] | undefined) => void;
  /** The new conditions the column is narrowed by; undefined drops them. */
  onCriteriaChange: (criteria: ColumnFilterCriteria | undefined) => void;
  onClose: () => void;
  /** Sorts the range of the filter by this column; absent while no sort is at hand. */
  onSort?: (direction: SortDirection) => void;
  /** Opens the sort dialog on the range of the filter; absent while no sort is at hand. */
  onSortDialog?: () => void;
}

/**
 * The list of the values of one column, with a box next to every value. The list is
 * the filter of that column: a value whose box is ticked passes, the others do not.
 */
export const FilterColumnMenu: React.FC<FilterColumnMenuProps> = ({
  columnLabel,
  values,
  allowed,
  criteria,
  hiddenCount,
  anchor,
  onChange,
  onCriteriaChange,
  onClose,
  onSort,
  onSortDialog,
}) => {
  const { t } = useI18n();
  const rootRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) onClose();
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEscape);
    };
  }, [onClose]);

  // The list hangs under its button. It slides in from the window's edge, and opens
  // upwards where the window ends below it.
  useLayoutEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const { offsetWidth: width, offsetHeight: height } = node;
    node.style.left = `${Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8))}px`;
    const over = anchor.bottom + height + 8 > window.innerHeight;
    node.style.top = `${over ? Math.max(8, anchor.top - height - 4) : anchor.bottom}px`;
  }, [anchor]);

  // The search narrows the list the user looks at, not the filter itself: the values it
  // keeps off the screen hold the state they had.
  const shown = search
    ? values.filter((value) => value.toLowerCase().includes(search.toLowerCase()))
    : values;

  // While a column is narrowed by its conditions, its boxes all stand ticked: the
  // conditions take in what they take in, whatever the list holds. Ticking a box is
  // how the user goes back to the list of values.
  const shownAllowed = criteria ? undefined : allowed;
  const isChecked = (value: string): boolean =>
    shownAllowed === undefined || shownAllowed.includes(value);
  const allChecked = shownAllowed === undefined || shown.every((value) => isChecked(value));

  // Naming every value of the column is no filter, so the column is let through.
  const normalize = (next: string[]): string[] | undefined =>
    values.every((value) => next.includes(value)) ? undefined : next;

  const toggle = (value: string) => {
    const current = shownAllowed ?? values;
    const next = current.includes(value)
      ? current.filter((other) => other !== value)
      : [...current, value];
    onChange(normalize(next));
  };

  const toggleAll = () => {
    // Unticking the box over all values hides every row; ticking it lets them through.
    // With a search going, the box stands for the values the search shows, the way a
    // spreadsheet ticks its search results and leaves the others as they are.
    if (search) {
      const current = shownAllowed ?? values;
      if (shown.every((value) => current.includes(value))) {
        onChange(normalize(current.filter((value) => !shown.includes(value))));
      } else {
        onChange(normalize([...new Set([...current, ...shown])]));
      }
      return;
    }
    onChange(shownAllowed === undefined ? [] : undefined);
  };

  // The first Escape empties the search, the second closes the list.
  const onSearchKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    if (search) {
      e.stopPropagation();
      setSearch('');
    }
  };

  return (
    <div
      ref={rootRef}
      className="og-filter-menu"
      role="dialog"
      aria-label={t('filter.aria', { column: columnLabel })}
      style={{ left: anchor.left, top: anchor.bottom }}
    >
      <div className="og-filter-menu-head">
        <label className="og-filter-check">
          <input type="checkbox" checked={allChecked} onChange={toggleAll} />
          <span>{t('filter.selectAll')}</span>
        </label>
        <button
          type="button"
          className="og-btn og-btn-icon"
          onClick={onClose}
          title={t('filter.closeTitle')}
          aria-label={t('filter.close')}
        >
          ×
        </button>
      </div>

      {onSort ? (
        <div className="og-filter-sort">
          <button type="button" className="og-btn" onClick={() => onSort('asc')}>
            {t('filter.sortAsc')}
          </button>
          <button type="button" className="og-btn" onClick={() => onSort('desc')}>
            {t('filter.sortDesc')}
          </button>
          {onSortDialog ? (
            <button type="button" className="og-btn" onClick={onSortDialog}>
              {t('filter.sortDialog')}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="og-filter-search">
        <input
          type="text"
          className="og-input"
          value={search}
          placeholder={t('filter.search')}
          aria-label={t('filter.search')}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={onSearchKeyDown}
        />
      </div>

      <div className="og-filter-menu-list">
        {values.length === 0 ? (
          <p className="og-filter-empty">{t('filter.none')}</p>
        ) : shown.length === 0 ? (
          <p className="og-filter-empty">{t('filter.noMatch')}</p>
        ) : (
          shown.map((value) => (
            <label key={value} className="og-filter-check">
              <input
                type="checkbox"
                checked={isChecked(value)}
                onChange={() => toggle(value)}
              />
              <span>{value === '' ? t('filter.blanks') : value}</span>
            </label>
          ))
        )}
      </div>

      <FilterCriteriaSection criteria={criteria} onCriteriaChange={onCriteriaChange} />

      <div className="og-filter-menu-foot">
        <span>
          {hiddenCount === 1 ? t('filter.hiddenOne') : t('filter.hidden', { n: hiddenCount })}
        </span>
      </div>
    </div>
  );
};
