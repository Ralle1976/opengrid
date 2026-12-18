import React from 'react';
import {
  TrendingUp,
  Sheet,
  RefreshCw,
  BookmarkPlus,
  Link2,
  MessageSquarePlus,
  MessageSquareText,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { FormatToolbarProps } from './ribbonProps';

/** The `insert` tab of the ribbon: the groups it shows and what they do. */
export const InsertTab: React.FC<FormatToolbarProps> = ({
  showChartPanel,
  onInsertRows,
  onDeleteRows,
  onInsertColumns,
  onDeleteColumns,
  onToggleChartPanel,
  onInsertPivot,
  onRefreshPivot,
  pivotDisabled,
  pivotRefreshDisabled,
  onDefineName,
  onOpenHyperlink,
  onEditComment,
  onOpenCommentsDrawer,
}) => {
  const { t } = useI18n();

  return (

          <>
            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <button
                  type="button"
                  className="og-btn"
                  onClick={onInsertRows}
                  title={t('toolbar.insertRowsTitle')}
                >
                  {t('toolbar.insertRows')}
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={onDeleteRows}
                  title={t('toolbar.deleteRowsTitle')}
                >
                  {t('toolbar.deleteRows')}
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={onInsertColumns}
                  title={t('toolbar.insertColsTitle')}
                >
                  {t('toolbar.insertCols')}
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={onDeleteColumns}
                  title={t('toolbar.deleteColsTitle')}
                >
                  {t('toolbar.deleteCols')}
                </button>
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.cells')}</span>
            </div>

            <span className="og-divider-v" aria-hidden="true" />

            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <button
                  type="button"
                  className={`og-btn ${showChartPanel ? 'og-btn-active' : ''}`}
                  onClick={onToggleChartPanel}
                  title={t('toolbar.chartTitle')}
                  aria-pressed={showChartPanel}
                >
                  <TrendingUp size={14} />
                  <span>{t('toolbar.chart')}</span>
                </button>
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.charts')}</span>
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

            <span className="og-divider-v" aria-hidden="true" />

            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <button
                  type="button"
                  className="og-btn"
                  onClick={onDefineName}
                  title={t('names.listTitle')}
                >
                  <BookmarkPlus size={14} />
                  <span>{t('names.define')}</span>
                </button>
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.names')}</span>
            </div>

            <span className="og-divider-v" aria-hidden="true" />

            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <button
                  type="button"
                  className="og-btn"
                  onClick={onOpenHyperlink}
                  title={`${t('toolbar.hyperlinkTitle')} (Ctrl+Shift+K)`}
                  aria-label={t('toolbar.hyperlink')}
                >
                  <Link2 size={14} />
                  <span>{t('toolbar.hyperlink')}</span>
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={onEditComment}
                  title={`${t('toolbar.commentTitle')} (Shift+F2)`}
                  aria-label={t('toolbar.comment')}
                >
                  <MessageSquarePlus size={14} />
                  <span>{t('toolbar.comment')}</span>
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={onOpenCommentsDrawer}
                  title={t('cmd.data.comment.drawer')}
                  aria-label={t('comment.drawer.showButton')}
                >
                  <MessageSquareText size={14} />
                  <span>{t('comment.drawer.showButton')}</span>
                </button>
              </div>
              <span className="og-ribbon-group-label">{t('comment.drawer.title')}</span>
            </div>
          </>
  );
};
