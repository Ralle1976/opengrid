// One chart of the sheet as a card: its picture, a line that says how it reads its range
// where that is not plain, the line under it that names its kind and holds what can be
// done with it, and, where that is open, its form.

import React, { useRef, useState } from 'react';
import { ImageDown, SlidersHorizontal, Trash2, X } from 'lucide-react';
import type { ChartData } from '../../engine/chartData';
import { useI18n } from '../../i18n/I18nContext';
import type { ChartKind, ChartPatch, SheetChart } from '../../types/chart';
import { ChartFormatForm } from './ChartFormatForm';
import { ChartSvg } from './ChartSvg';
import { exportChartPng } from './exportChartPng';
import { chartKindLabel } from './kindLabel';
import { ROOM_WIDTH, chartRoom, usePageWidth } from './room';

interface ChartMarkInfo {
  label: string;
  color: string;
}

const INTERACTIVE_MARK_SELECTOR = '[data-mark="bar"], [data-mark="point"], [data-mark="slice"], [data-mark="bubble"]';

function readMarkInfo(target: EventTarget | null): ChartMarkInfo | null {
  if (!(target instanceof Element)) return null;
  const mark = target.closest(INTERACTIVE_MARK_SELECTOR);
  if (!mark) return null;
  const label = mark.querySelector('title')?.textContent?.trim();
  if (!label) return null;
  const fill = mark.getAttribute('fill');
  const stroke = mark.getAttribute('stroke');
  const color = fill && fill !== 'none' && fill !== '#ffffff' ? fill : stroke && stroke !== 'none' ? stroke : '#1b5e3f';
  return { label, color };
}

interface ChartCardProps {
  chart: SheetChart;
  data: ChartData;
  /** The language tag the chart writes its numbers in. */
  locale: string;
  onUpdate: (patch: ChartPatch) => void;
  onRemove: () => void;
  /** Says that no picture of the chart could be saved. */
  onExportFailed: () => void;
}

/** The kinds whose picture does not say on its own how they read their range. */
const HINT: Partial<Record<ChartKind, 'chart.hint.combo' | 'chart.hint.scatter' | 'chart.hint.bubble'>> = {
  combo: 'chart.hint.combo',
  scatter: 'chart.hint.scatter',
  bubble: 'chart.hint.bubble',
};

export const ChartCard: React.FC<ChartCardProps> = ({ chart, data, locale, onUpdate, onRemove, onExportFailed }) => {
  const { t } = useI18n();
  const [formatting, setFormatting] = useState(false);
  const [hoveredMark, setHoveredMark] = useState<ChartMarkInfo | null>(null);
  const [pinnedMark, setPinnedMark] = useState<ChartMarkInfo | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const figure = useRef<HTMLElement>(null);
  // The picture is laid out for the width of the card, so that its letters keep their size in a narrow rail.
  const room = chartRoom(usePageWidth(figure) ?? ROOM_WIDTH, chart.kind);
  const hint = HINT[chart.kind];
  const activeMark = hoveredMark ?? pinnedMark;

  const savePicture = async () => {
    const svg = card.current?.querySelector('svg');
    if (!svg) return;
    try {
      await exportChartPng(svg, chart.title);
    } catch {
      onExportFailed();
    }
  };

  return (
    <div className="og-chart-card" ref={card}>
      <figure
        className="og-chart-figure"
        ref={figure}
        onMouseMove={(event) => {
          const info = readMarkInfo(event.target);
          setHoveredMark(info);
        }}
        onMouseLeave={() => setHoveredMark(null)}
        onClick={(event) => {
          const info = readMarkInfo(event.target);
          if (!info) return;
          setPinnedMark((prev) => (prev?.label === info.label ? null : info));
        }}
      >
        <ChartSvg
          kind={chart.kind}
          data={data}
          title={chart.title}
          format={chart.format}
          width={room.width}
          height={room.height}
          locale={locale}
        />
        {activeMark && (
          <div
            className={`og-chart-readout${pinnedMark && !hoveredMark ? ' is-pinned' : ''}`}
            data-testid="chart-readout"
            role="status"
          >
            <span className="og-chart-readout-text" title={activeMark.label}>
              <span className="og-chart-readout-swatch" style={{ backgroundColor: activeMark.color }} aria-hidden="true" />
              <span>{activeMark.label}</span>
            </span>
            {pinnedMark && (
              <button
                type="button"
                className="og-chart-readout-clear"
                onClick={(event) => {
                  event.stopPropagation();
                  setPinnedMark(null);
                }}
                aria-label={t('chart.inspectClear')}
                title={t('chart.inspectClear')}
              >
                <X size={12} />
              </button>
            )}
          </div>
        )}
        {hint && <p className="og-chart-hint">{t(hint)}</p>}
        <figcaption className="og-chart-card-foot">
          <span className="og-chart-card-kind">{chartKindLabel(chart.kind, t)}</span>
          <div className="og-toolbar-group">
            <button
              type="button"
              className={`og-btn og-btn-icon${formatting ? ' og-btn-active' : ''}`}
              aria-expanded={formatting}
              title={t('chart.format')}
              aria-label={t('chart.format')}
              onClick={() => setFormatting((open) => !open)}
            >
              <SlidersHorizontal size={13} />
            </button>
            <button
              type="button"
              className="og-btn og-btn-icon"
              title={t('chart.export')}
              aria-label={t('chart.export')}
              onClick={() => void savePicture()}
            >
              <ImageDown size={13} />
            </button>
            <button
              type="button"
              className="og-btn og-btn-icon"
              title={t('chart.remove')}
              aria-label={t('chart.remove')}
              onClick={onRemove}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </figcaption>
      </figure>
      {formatting && <ChartFormatForm chart={chart} data={data} onUpdate={onUpdate} />}
    </div>
  );
};
