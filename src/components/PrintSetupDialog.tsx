import React, { useMemo, useState } from 'react';
import { formatRangeRef, normalizeRange } from '../engine/address';
import {
  DEFAULT_PAGE_SETUP,
  MARGIN_PRESETS,
  MAX_MARGIN_MM,
  MAX_SCALE,
  MIN_SCALE,
  marginPresetOf,
  paperSizeMm,
  sanitizePageSetup,
  type MarginPreset,
} from '../engine/pageSetup';
import type { CellBounds, CellRange, PageSetup, SheetMeta } from '../types/grid';
import { useI18n } from '../i18n/I18nContext';
import { SuiteModal } from './SuiteModal';

interface PrintSetupDialogProps {
  /** The page the active sheet has; without one the dialog starts on the default page. */
  setup: PageSetup | undefined;
  /** The sheet the page belongs to: the offer to print the selection names its cells. */
  sheet: SheetMeta;
  selection: CellRange;
  /** A sentence the dialog shows about the browser's own part of the print. */
  onApply: (setup: PageSetup) => void;
  onClose: () => void;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}

type ScaleMode = 'fitWidth' | 'fitPage' | 'custom';
type AreaMode = 'all' | 'selection' | 'set';

const AREA_OF = (range: CellRange): CellBounds => {
  const norm = normalizeRange(range);
  return { minRow: norm.minRow, maxRow: norm.maxRow, minCol: norm.minCol, maxCol: norm.maxCol };
};

/**
 * The page a sheet goes to the paper with: its orientation, its paper, its margins, its
 * scale and the cells that print. What the browser alone decides — the page breaks and a
 * header or footer — is said in the dialog instead of pretended.
 */
export const PrintSetupDialog: React.FC<PrintSetupDialogProps> = ({
  setup,
  sheet,
  selection,
  onApply,
  onClose,
  returnFocusRef,
}) => {
  const { t } = useI18n();
  const start = setup ?? DEFAULT_PAGE_SETUP;
  const [orientation, setOrientation] = useState<PageSetup['orientation']>(start.orientation);
  const [size, setSize] = useState<PageSetup['size']>(start.size);
  const [preset, setPreset] = useState<MarginPreset>(marginPresetOf(start));
  const [margins, setMargins] = useState({
    top: start.top,
    bottom: start.bottom,
    left: start.left,
    right: start.right,
  });
  const [scaleMode, setScaleMode] = useState<ScaleMode>(
    start.fit === 'width' ? 'fitWidth' : start.fit === 'page' ? 'fitPage' : 'custom'
  );
  const [scale, setScale] = useState(start.scale ?? 100);
  const [areaMode, setAreaMode] = useState<AreaMode>(setup?.area ? 'set' : 'all');
  const area = setup?.area;
  const selectionLabel = formatRangeRef(selection);

  const paper = useMemo(() => paperSizeMm({ ...start, orientation, size }), [start, orientation, size]);
  const percent = (value: number, of: number) => `${Math.min(100, Math.max(0, (value / of) * 100))}%`;

  const choosePreset = (next: MarginPreset) => {
    setPreset(next);
    if (next !== 'custom') setMargins({ ...MARGIN_PRESETS[next] });
  };

  const changeMargin = (side: keyof typeof margins, value: number) => {
    const clean = Number.isFinite(value) ? Math.min(MAX_MARGIN_MM, Math.max(0, Math.round(value))) : 0;
    const next = { ...margins, [side]: clean };
    setMargins(next);
    setPreset(marginPresetOf(next));
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const chosenArea =
      areaMode === 'all' ? undefined : areaMode === 'selection' ? AREA_OF(selection) : area;
    const next: PageSetup = {
      orientation,
      size,
      ...margins,
      ...(scaleMode === 'fitWidth'
        ? { fit: 'width' as const }
        : scaleMode === 'fitPage'
          ? { fit: 'page' as const }
          : { scale: Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(scale))) }),
      ...(chosenArea ? { area: chosenArea } : {}),
    };
    onApply(sanitizePageSetup(next, sheet) ?? DEFAULT_PAGE_SETUP);
  };

  return (
    <SuiteModal
      ariaLabel={t('print.aria')}
      onClose={onClose}
      className="og-print-panel"
      returnFocusRef={returnFocusRef}
    >
      <form className="og-print-form" onSubmit={submit}>
        <h2>{t('print.title')}</h2>

        <div className="og-print-grid">
          <label className="og-print-field">
            <span>{t('print.orientation')}</span>
            <select
              className="og-input"
              aria-label={t('print.orientation')}
              value={orientation}
              onChange={(e) => setOrientation(e.target.value === 'portrait' ? 'portrait' : 'landscape')}
            >
              <option value="portrait">{t('print.portrait')}</option>
              <option value="landscape">{t('print.landscape')}</option>
            </select>
          </label>

          <label className="og-print-field">
            <span>{t('print.paper')}</span>
            <select
              className="og-input"
              aria-label={t('print.paper')}
              value={size}
              onChange={(e) => setSize(e.target.value === 'letter' ? 'letter' : 'a4')}
            >
              <option value="a4">{t('print.paperA4')}</option>
              <option value="letter">{t('print.paperLetter')}</option>
            </select>
          </label>

          <label className="og-print-field">
            <span>{t('print.margins')}</span>
            <select
              className="og-input"
              aria-label={t('print.margins')}
              value={preset}
              onChange={(e) => choosePreset(e.target.value as MarginPreset)}
            >
              <option value="normal">{t('print.marginsNormal')}</option>
              <option value="wide">{t('print.marginsWide')}</option>
              <option value="narrow">{t('print.marginsNarrow')}</option>
              <option value="custom">{t('print.marginsCustom')}</option>
            </select>
          </label>

          <label className="og-print-field">
            <span>{t('print.scaling')}</span>
            <select
              className="og-input"
              aria-label={t('print.scaling')}
              value={scaleMode}
              onChange={(e) => setScaleMode(e.target.value as ScaleMode)}
            >
              <option value="fitWidth">{t('print.fitWidth')}</option>
              <option value="fitPage">{t('print.fitPage')}</option>
              <option value="custom">{t('print.scaleCustom')}</option>
            </select>
          </label>
        </div>

        <fieldset className="og-print-margins">
          <legend>{t('print.marginsMm')}</legend>
          {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
            <label key={side} className="og-print-margin">
              <span>{t(`print.${side}`)}</span>
              <input
                type="number"
                className="og-input"
                aria-label={t(`print.${side}`)}
                min={0}
                max={MAX_MARGIN_MM}
                step={1}
                value={margins[side]}
                onChange={(e) => changeMargin(side, Number(e.target.value))}
              />
            </label>
          ))}
        </fieldset>

        {scaleMode === 'custom' && (
          <label className="og-print-field">
            <span>{t('print.scalePercent')}</span>
            <input
              type="number"
              className="og-input"
              aria-label={t('print.scalePercent')}
              min={MIN_SCALE}
              max={MAX_SCALE}
              step={5}
              value={scale}
              onChange={(e) => setScale(Number(e.target.value))}
            />
          </label>
        )}

        <label className="og-print-field">
          <span>{t('print.area')}</span>
          <select
            className="og-input"
            aria-label={t('print.area')}
            value={areaMode}
            onChange={(e) => setAreaMode(e.target.value as AreaMode)}
          >
            <option value="all">{t('print.areaAll')}</option>
            <option value="selection">{t('print.areaSelection', { range: selectionLabel })}</option>
            {area && <option value="set">{t('print.areaSet', { range: areaLabel(area) })}</option>}
          </select>
        </label>

        <div className="og-print-sheet-wrap" aria-hidden="true">
          <div className="og-print-sheet" style={{ aspectRatio: `${paper.width} / ${paper.height}` }}>
            <div
              className="og-print-sheet-margin"
              style={{
                top: percent(margins.top, paper.height),
                bottom: percent(margins.bottom, paper.height),
                left: percent(margins.left, paper.width),
                right: percent(margins.right, paper.width),
              }}
            />
            <span className="og-print-sheet-label">
              {size.toUpperCase()} · {t(orientation === 'portrait' ? 'print.portrait' : 'print.landscape')}
            </span>
          </div>
        </div>

        <p className="og-print-limits">{t('print.limits')}</p>

        <div className="og-print-actions">
          <button type="button" className="og-btn" onClick={onClose}>
            {t('print.cancel')}
          </button>
          <button type="submit" className="og-btn og-btn-primary">
            {t('print.print')}
          </button>
        </div>
      </form>
    </SuiteModal>
  );
};

/** A range as the sheet writes it, e.g. "A1:F8". */
function areaLabel(area: CellBounds): string {
  return formatRangeRef({
    start: { row: area.minRow, col: area.minCol },
    end: { row: area.maxRow, col: area.maxCol },
  });
}
