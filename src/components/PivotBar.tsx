import React from 'react';
import { RefreshCw } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { Messages } from '../i18n/messages';
import { formatRangeRef } from '../engine/address';
import { useWorkbookController } from '../hooks/useWorkbookController';

type Ctrl = ReturnType<typeof useWorkbookController>;

/**
 * The strip over the grid while a sheet carries a pivot table: the source range the
 * table was built from, the aggregations it computed, and the refresh that builds it
 * again. Without a pivot the strip is not there.
 */
export const PivotBar: React.FC<{ ctrl: Ctrl }> = ({ ctrl }) => {
  const { t } = useI18n();
  const pivot = ctrl.activeSheet?.pivot;
  if (!pivot) return null;
  return (
    <div className="og-pivot-bar" data-testid="pivot-bar">
      <div className="og-pivot-bar-info">
        <span className="og-pivot-bar-badge">{t('pivot.dialog.title')}</span>
        <span className="og-pivot-bar-meta">
          {pivot.source.sheetName}!
          {formatRangeRef({
            start: {
              row: pivot.source.bounds.minRow,
              col: pivot.source.bounds.minCol,
            },
            end: {
              row: pivot.source.bounds.maxRow,
              col: pivot.source.bounds.maxCol,
            },
          })}
        </span>
        <span className="og-pivot-bar-fmt">
          {pivot.values.map((v) => t(`pivot.agg.${v.agg}` as keyof Messages)).join(' · ')}
        </span>
        {pivot.valueFormat && pivot.valueFormat !== 'auto' && (
          <span className="og-pivot-bar-fmt">
            {t(`pivot.format.${pivot.valueFormat}` as keyof Messages)}
          </span>
        )}
      </div>
      <button
        type="button"
        className="og-btn og-btn-xs og-btn-primary"
        data-pivot="bar-refresh"
        onClick={() => ctrl.refreshPivot(ctrl.activeSheetIndex)}
        title={t('topbar.pivotRefreshTitle')}
      >
        <RefreshCw size={12} aria-hidden="true" />
        <span>{t('pivot.command.refresh')}</span>
      </button>
    </div>
  );
};
