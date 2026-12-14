import React from 'react';
import { useI18n } from '../i18n/I18nContext';
import { ASCENDING, DESCENDING, NEW_LIST, NO_PLACE, type SortLevel } from './sortLevels';

/** A place a level can sort by, as the list of the level offers it. */
export interface SortPlace {
  place: number;
  label: string;
  /** Whether a level before this one sorts by the place already. */
  taken: boolean;
}

/** A custom list the order of a level can be. */
export interface SortListChoice {
  key: string;
  label: string;
}

interface SortLevelFieldsProps {
  level: SortLevel;
  /** The number of the level, as its two fields are named. */
  n: number;
  /** What the level is called in the form: the first, or one after it. */
  name: string;
  /** The key of the name of the place: a column, or a row from left to right. */
  placeName: 'sort.levelColumn' | 'sort.levelRow';
  /** Whether the level has nothing to add to the sort; its fields wait. */
  locked: boolean;
  places: readonly SortPlace[];
  lists: readonly SortListChoice[];
  /** Takes the list of orders, so the focus can return to it from the editor of the lists. */
  orderRef: (element: HTMLSelectElement | null) => void;
  onPlace: (place: number) => void;
  onOrder: (order: string) => void;
}

/** One level of the sort: the place whose values give the order, and the order itself. */
export const SortLevelFields: React.FC<SortLevelFieldsProps> = ({
  level,
  n,
  name,
  placeName,
  locked,
  places,
  lists,
  orderRef,
  onPlace,
  onOrder,
}) => {
  const { t } = useI18n();
  return (
    <div className="og-sort-level">
      <span className="og-sort-level-name">{name}</span>
      <select
        className="og-select"
        aria-label={t(placeName, { n })}
        value={level.by}
        disabled={locked}
        onChange={(e) => onPlace(Number(e.target.value))}
      >
        <option value={NO_PLACE}>{t('sort.none')}</option>
        {places.map(({ place, label, taken }) => (
          <option key={place} value={place} disabled={taken}>
            {label}
          </option>
        ))}
      </select>
      <select
        ref={orderRef}
        className="og-select og-sort-order"
        aria-label={t('sort.levelOrder', { n })}
        value={level.order}
        disabled={locked || level.by < 0}
        onChange={(e) => onOrder(e.target.value)}
      >
        <option value={ASCENDING}>{t('sort.asc')}</option>
        <option value={DESCENDING}>{t('sort.desc')}</option>
        <optgroup label={t('sort.customLists')}>
          {lists.map(({ key, label }) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
          <option value={NEW_LIST}>{t('sort.newList')}</option>
        </optgroup>
      </select>
    </div>
  );
};
