import React from 'react';
import type { SortOrientation } from '../engine/sort';
import { useI18n } from '../i18n/I18nContext';

interface SortWaysProps {
  orientation: SortOrientation;
  onTurn: (way: SortOrientation) => void;
  hasHeaders: boolean;
  onHeaders: (has: boolean) => void;
  caseSensitive: boolean;
  onCase: (sensitive: boolean) => void;
}

const WAYS: readonly SortOrientation[] = ['topToBottom', 'leftToRight'];

/**
 * Which way the lines of the range run - the rows from top to bottom, or the columns from
 * left to right - and what counts: a line of headers, and the case of the letters.
 */
export const SortWays: React.FC<SortWaysProps> = ({
  orientation,
  onTurn,
  hasHeaders,
  onHeaders,
  caseSensitive,
  onCase,
}) => {
  const { t } = useI18n();
  return (
    <>
      <fieldset className="og-sort-choices">
        <legend className="og-sort-legend">{t('sort.orientation')}</legend>
        <div className="og-sort-ways">
          {WAYS.map((way) => (
            <label className="og-sort-choice" key={way}>
              <input
                type="radio"
                name="og-sort-orientation"
                value={way}
                checked={orientation === way}
                onChange={() => onTurn(way)}
              />
              <span>{t(way === 'topToBottom' ? 'sort.topToBottom' : 'sort.leftToRight')}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="og-sort-checks">
        <label className="og-sort-check">
          <input type="checkbox" checked={hasHeaders} onChange={(e) => onHeaders(e.target.checked)} />
          <span>{t('sort.hasHeaders')}</span>
        </label>
        <label className="og-sort-check">
          <input type="checkbox" checked={caseSensitive} onChange={(e) => onCase(e.target.checked)} />
          <span>{t('sort.caseSensitive')}</span>
        </label>
      </div>
    </>
  );
};
