// The look of one chart, changed in place: its title, its kind, what stands around its
// picture, and the colour of what it draws. Every change is one step of the undo history.

import React from 'react';
import {
  AXIS_TITLE_MAX,
  CHART_TITLE_MAX,
  KINDS_WITH_AXES,
  KINDS_WITH_SLICES,
  MAX_CHART_COLORS,
} from '../../engine/chartFormat';
import type { ChartData } from '../../engine/chartData';
import { useI18n } from '../../i18n/I18nContext';
import type { ChartFormat, ChartKind, ChartPatch, SheetChart } from '../../types/chart';
import { SwatchPicker } from '../SwatchPicker';
import { chartKindOptions } from './kindLabel';
import { ChartTextField } from './ChartTextField';
import { SERIES_COLORS } from './theme';

interface ChartFormatFormProps {
  chart: SheetChart;
  /** What the chart draws, for the names of what wears a colour. */
  data: ChartData;
  onUpdate: (patch: ChartPatch) => void;
}

/** The kinds that write no value on their marks. */
const WITHOUT_LABELS: readonly ChartKind[] = ['scatter', 'bubble', 'radar'];

/** The colours of the grid as a picker takes them: hex without the leading '#'. */
const PALETTE = SERIES_COLORS.map((color) => color.slice(1).toUpperCase());

/** The palette, with at its end a colour that came out of a file and is none of the grid's. */
const paletteOf = (own: string): string[] => (own && !PALETTE.includes(own) ? [...PALETTE, own] : PALETTE);

/** What wears a colour of its own: the series, the slices of a pie or a doughnut, or the one series a bubble draws. */
function wearers(kind: ChartKind, data: ChartData): string[] {
  const names = KINDS_WITH_SLICES.includes(kind)
    ? data.categories
    : data.series.map((series) => series.name);
  return names.slice(0, kind === 'bubble' ? 1 : MAX_CHART_COLORS);
}

const Toggle: React.FC<{ label: string; checked: boolean; onToggle: (on: boolean) => void }> = ({
  label,
  checked,
  onToggle,
}) => (
  <label className="og-cond-check">
    <input type="checkbox" checked={checked} onChange={(event) => onToggle(event.target.checked)} />
    <span>{label}</span>
  </label>
);

export const ChartFormatForm: React.FC<ChartFormatFormProps> = ({ chart, data, onUpdate }) => {
  const { t } = useI18n();
  const format = chart.format;
  const wear = wearers(chart.kind, data);

  /** Lays a part of the look over the one the chart wears. */
  const lay = (part: ChartFormat) => onUpdate({ format: part });

  /** Gives one wearer its colour; the others keep theirs, or the colour of the grid where they had none. */
  const paint = (place: number, color: string) => {
    const automatic = (at: number) => PALETTE[at % PALETTE.length];
    lay({ colors: wear.map((_, at) => (at === place ? color || automatic(at) : format?.colors?.[at] ?? automatic(at))) });
  };

  return (
    <div className="og-chart-form" role="group" aria-label={t('chart.format.aria')}>
      <ChartTextField
        label={t('chart.format.title')}
        value={chart.title}
        maxLength={CHART_TITLE_MAX}
        clearable={false}
        onCommit={(title) => onUpdate({ title })}
      />

      <label className="og-cond-field">
        <span>{t('chart.format.kind')}</span>
        <select
          className="og-select"
          value={chart.kind}
          onChange={(event) => onUpdate({ kind: event.target.value as ChartKind })}
        >
          {chartKindOptions(t).map(({ kind, label }) => (
            <option key={kind} value={kind}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <div className="og-chart-checks">
        {chart.kind !== 'bubble' && (
          <Toggle
            label={t('chart.format.legend')}
            checked={format?.legend !== false}
            onToggle={(legend) => lay({ legend })}
          />
        )}
        {!WITHOUT_LABELS.includes(chart.kind) && (
          <Toggle
            label={t('chart.format.dataLabels')}
            checked={format?.dataLabels === true}
            onToggle={(dataLabels) => lay({ dataLabels })}
          />
        )}
        {/* Only a chart with axes draws gridlines: a pie and a doughnut have none to switch. */}
        {KINDS_WITH_AXES.includes(chart.kind) && (
          <Toggle
            label={t('chart.format.gridlines')}
            checked={format?.gridlines !== false}
            onToggle={(gridlines) => lay({ gridlines })}
          />
        )}
      </div>

      {KINDS_WITH_AXES.includes(chart.kind) && (
        <div className="og-chart-axes">
          <ChartTextField
            label={t('chart.format.xAxis')}
            value={format?.xAxisTitle ?? ''}
            maxLength={AXIS_TITLE_MAX}
            clearable
            onCommit={(xAxisTitle) => lay({ xAxisTitle })}
          />
          <ChartTextField
            label={t('chart.format.yAxis')}
            value={format?.yAxisTitle ?? ''}
            maxLength={AXIS_TITLE_MAX}
            clearable
            onCommit={(yAxisTitle) => lay({ yAxisTitle })}
          />
        </div>
      )}

      {wear.length > 0 && (
        <div className="og-chart-colors">
          <span className="og-chart-form-caption">{t('chart.format.colors')}</span>
          {wear.map((name, place) => {
            const own = format?.colors?.[place] ?? '';
            return (
              <SwatchPicker
                key={place}
                label={name}
                colors={paletteOf(own)}
                value={own}
                noneLabel={t('chart.colorAuto')}
                onChange={(color) => paint(place, color)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
