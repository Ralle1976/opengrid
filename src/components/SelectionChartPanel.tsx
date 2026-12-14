import React from 'react';
import { Plus, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { INTL_LOCALE } from '../engine/address';
import type { ChartData } from '../engine/chartData';
import type { SelectionStats } from '../types/grid';
import type { ChartKind, ChartPatch, SheetChart } from '../types/chart';
import { ChartCard } from './chart/ChartCard';
import { chartKindOptions } from './chart/kindLabel';
import { TopBarMenu, TopBarMenuItem } from './TopBarMenu';

interface SelectionChartPanelProps {
  rangeLabel: string;
  stats: SelectionStats;
  /** The charts of the sheet, in the order they were added. */
  charts: SheetChart[];
  /** The data of every chart, read from the sheet it belongs to. */
  chartData: ChartData[];
  /** Adds a chart of the given kind over the current selection. */
  onAddChart: (kind: ChartKind) => void;
  /** Changes a chart of the sheet where it stands. */
  onUpdateChart: (id: string, patch: ChartPatch) => void;
  /** Takes a chart away from the sheet. */
  onRemoveChart: (id: string) => void;
  /** Says that no picture of a chart could be saved. */
  onExportFailed: () => void;
  /** The viewport of the grid, which gets the focus back after a kind was chosen from the list with the mouse. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
}

function fmtMetric(value: number, locale: string): string {
  if (!Number.isFinite(value)) return '0';
  return Number.isInteger(value)
    ? value.toLocaleString(locale)
    : value.toLocaleString(locale, { maximumFractionDigits: 2 });
}

/**
 * The charts of the sheet. They belong to the sheet and read their numbers from it, so
 * they stay where they are while the selection moves on, and they travel with the sheet
 * into a saved session and back.
 */
export const SelectionChartPanel: React.FC<SelectionChartPanelProps> = ({
  rangeLabel,
  stats,
  charts,
  chartData,
  onAddChart,
  onUpdateChart,
  onRemoveChart,
  onExportFailed,
  returnFocusRef,
  onClose,
}) => {
  const { t, locale } = useI18n();
  const intl = INTL_LOCALE[locale];

  return (
    <aside className="og-inspector-rail" aria-label={t('chart.aria')}>
      <div className="og-inspector-head">
        <div className="og-inspector-title">
          <span>{t('chart.title')}</span>
          <span className="og-inspector-range">{rangeLabel}</span>
        </div>
        <div className="og-toolbar-group">
          <TopBarMenu
            name={t('chart.add')}
            title={t('chart.add')}
            icon={<Plus size={13} />}
            menu="chart-add"
            align="right"
            returnFocusRef={returnFocusRef}
          >
            {chartKindOptions(t).map(({ kind, label }) => (
              <TopBarMenuItem key={kind} data-kind={kind} onSelect={() => onAddChart(kind)}>
                {label}
              </TopBarMenuItem>
            ))}
          </TopBarMenu>
          <button
            type="button"
            className="og-btn og-btn-icon"
            onClick={onClose}
            title={t('chart.close')}
            aria-label={t('chart.close')}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      <div className="og-inspector-body">
        {charts.length === 0 && (
          <div className="og-chart-empty">
            <p>{t('chart.empty')}</p>
          </div>
        )}
        {charts.map((chart, index) => (
          <ChartCard
            key={chart.id}
            chart={chart}
            data={chartData[index] ?? { categories: [], series: [] }}
            locale={intl}
            onUpdate={(patch) => onUpdateChart(chart.id, patch)}
            onRemove={() => onRemoveChart(chart.id)}
            onExportFailed={onExportFailed}
          />
        ))}

        <div className="og-kv-grid" aria-label={t('chart.title')}>
          <div className="og-kv-cell">
            <span className="og-kv-label">{t('chart.metric.sum')}</span>
            <strong className="og-kv-val">{fmtMetric(stats.sum, intl)}</strong>
          </div>
          <div className="og-kv-cell">
            <span className="og-kv-label">{t('chart.metric.average')}</span>
            <strong className="og-kv-val">{fmtMetric(stats.avg, intl)}</strong>
          </div>
          <div className="og-kv-cell">
            <span className="og-kv-label">{t('chart.metric.min')}</span>
            <strong className="og-kv-val">{fmtMetric(stats.min, intl)}</strong>
          </div>
          <div className="og-kv-cell">
            <span className="og-kv-label">{t('chart.metric.max')}</span>
            <strong className="og-kv-val">{fmtMetric(stats.max, intl)}</strong>
          </div>
          <div className="og-kv-cell">
            <span className="og-kv-label">{t('chart.metric.spread')}</span>
            <strong className="og-kv-val">{fmtMetric(stats.max - stats.min, intl)}</strong>
          </div>
          <div className="og-kv-cell">
            <span className="og-kv-label">{t('chart.metric.count')}</span>
            <strong className="og-kv-val">{stats.numericCount}</strong>
          </div>
        </div>
      </div>
    </aside>
  );
};
