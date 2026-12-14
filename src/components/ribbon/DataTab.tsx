import React from 'react';
import {
  ArrowDownAZ,
  ArrowUpAZ,
  ArrowUpDown,
  Filter,
  Upload,
  Download,
  Sheet,
  RefreshCw,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { FormatToolbarProps } from './ribbonProps';

/** The `data` tab of the ribbon: the groups it shows and what they do. */
export const DataTab: React.FC<FormatToolbarProps> = ({
  onSortAscending,
  onSortDescending,
  onSortOpen,
  filterActive,
  onToggleAutoFilter,
  onRequestImport,
  onExportXlsx,
  onExportOds,
  onExportCsv,
  onInsertPivot,
  onRefreshPivot,
  pivotDisabled,
  pivotRefreshDisabled,
}) => {
  const { t } = useI18n();

  return (

          <>
            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <button
                  type="button"
                  className="og-btn og-btn-icon"
                  onClick={onSortAscending}
                  title={t('toolbar.sortAscTitle')}
                  aria-label={t('toolbar.sortAsc')}
                >
                  <ArrowDownAZ size={14} />
                </button>
                <button
                  type="button"
                  className="og-btn og-btn-icon"
                  onClick={onSortDescending}
                  title={t('toolbar.sortDescTitle')}
                  aria-label={t('toolbar.sortDesc')}
                >
                  <ArrowUpAZ size={14} />
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={onSortOpen}
                  title={t('toolbar.sortOpenTitle')}
                  aria-label={t('toolbar.sortOpen')}
                >
                  <ArrowUpDown size={14} />
                  <span>{t('menu.sort')}</span>
                </button>
                <button
                  type="button"
                  className={`og-btn ${filterActive ? 'og-btn-active' : ''}`}
                  onClick={onToggleAutoFilter}
                  title={filterActive ? t('toolbar.filterOffTitle') : t('toolbar.filterTitle')}
                  aria-label={t('toolbar.filter')}
                  aria-pressed={filterActive}
                >
                  <Filter size={14} />
                  <span>{t('toolbar.filter')}</span>
                </button>
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.sortFilter')}</span>
            </div>

            <span className="og-divider-v" aria-hidden="true" />

            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <button
                  type="button"
                  className="og-btn"
                  onClick={onRequestImport}
                  title={t('topbar.importTitle')}
                >
                  <Upload size={14} />
                  <span>{t('topbar.import')}</span>
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={onExportXlsx}
                  title={t('topbar.exportMenuXlsx')}
                >
                  <Download size={14} />
                  <span>.xlsx</span>
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={onExportOds}
                  title={t('topbar.exportMenuOds')}
                >
                  <Download size={14} />
                  <span>{t('topbar.exportOds')}</span>
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={onExportCsv}
                  title={t('topbar.exportMenuCsv')}
                >
                  <Download size={14} />
                  <span>{t('topbar.exportCsv')}</span>
                </button>
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.importExport')}</span>
            </div>

            <span className="og-divider-v" aria-hidden="true" />

            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <button
                  type="button"
                  className="og-btn"
                  data-pivot="insert"
                  onClick={onInsertPivot}
                  disabled={pivotDisabled}
                  title={t('topbar.pivotInsertTitle')}
                >
                  <Sheet size={14} />
                  <span>{t('topbar.pivotInsert')}</span>
                </button>
                <button
                  type="button"
                  className="og-btn"
                  data-pivot="refresh"
                  onClick={onRefreshPivot}
                  disabled={pivotRefreshDisabled}
                  title={t('topbar.pivotRefreshTitle')}
                >
                  <RefreshCw size={14} />
                  <span>{t('topbar.pivotRefresh')}</span>
                </button>
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.tables')}</span>
            </div>
          </>
  );
};
