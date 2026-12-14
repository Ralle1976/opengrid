import React from 'react';
import {
  TrendingUp,
  Search,
  Grid3x3,
  HelpCircle,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { ToolbarSelect } from '../ToolbarSelect';
import type { FreezeMode } from '../../engine/freezePanes';
import type { FormatToolbarProps } from './ribbonProps';

/** The `view` tab of the ribbon: the groups it shows and what they do. */
export const ViewTab: React.FC<FormatToolbarProps> = ({
  returnFocusRef,
  freezeMode,
  onSetFreezeMode,
  showChartPanel,
  onToggleChartPanel,
  showFind,
  onToggleFind,
  showGridlines,
  onToggleGridlines,
  onToggleHelp,
}) => {
  const { t } = useI18n();

  return (

          <>
            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <ToolbarSelect
                  ariaLabel={t('toolbar.freezeAria')}
                  title={t('toolbar.freezeAria')}
                  value={freezeMode}
                  onChange={(value) => onSetFreezeMode(value as FreezeMode)}
                  returnFocusRef={returnFocusRef}
                >
                  <option value="none">{t('toolbar.freezeNone')}</option>
                  <option value="row">{t('toolbar.freezeRow')}</option>
                  <option value="col">{t('toolbar.freezeCol')}</option>
                  <option value="selection">{t('toolbar.freezeSelection')}</option>
                </ToolbarSelect>
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.window')}</span>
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
                <button
                  type="button"
                  className={`og-btn ${showFind ? 'og-btn-active' : ''}`}
                  onClick={onToggleFind}
                  title={t('toolbar.findTitle')}
                  aria-pressed={showFind}
                >
                  <Search size={14} />
                  <span>{t('toolbar.find')}</span>
                </button>
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.panes')}</span>
            </div>

            <span className="og-divider-v" aria-hidden="true" />

            <div className="og-ribbon-group">
              <div className="og-ribbon-controls">
                <button
                  type="button"
                  className={`og-btn ${showGridlines ? 'og-btn-active' : ''}`}
                  onClick={onToggleGridlines}
                  title={t('toolbar.gridlinesTitle')}
                  aria-pressed={showGridlines}
                >
                  <Grid3x3 size={14} />
                  <span>{t('toolbar.gridlines')}</span>
                </button>
                <button
                  type="button"
                  className="og-btn"
                  onClick={onToggleHelp}
                  title={t('topbar.helpTitle')}
                >
                  <HelpCircle size={14} />
                  <span>{t('topbar.helpTitle')}</span>
                </button>
              </div>
              <span className="og-ribbon-group-label">{t('ribbon.group.options')}</span>
            </div>
          </>
  );
};
