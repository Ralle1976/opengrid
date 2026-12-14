import React from 'react';
import { colIndexToLabel } from '../engine/address';
import { DEFAULT_COL_WIDTH } from '../engine/gridDefaults';
import type { HiddenRun } from '../engine/hidden';
import { useI18n } from '../i18n/I18nContext';
import type { SheetMeta } from '../types/grid';
import { GridColumnHead } from './GridColumnHead';
import type { FrozenPlacement } from './useFrozenBand';

interface GridColumnHeadsProps {
  sheet: SheetMeta;
  /** The columns out of sight; they take no width and no head. */
  hiddenCols: ReadonlySet<number>;
  /** The columns the selection holds. */
  selected: { min: number; max: number };
  /** The frozen band's look of a head. */
  freezeOf: (row: number, col: number, part?: 'cell' | 'colHeader' | 'rowHeader') => FrozenPlacement;
  /** The run of hidden columns behind a column, keyed by that column. */
  runsBefore: Map<number, HiddenRun>;
  /** The run that begins at column A, keyed by the column behind it. */
  runsLeading: Map<number, HiddenRun>;
  /** Shows the given run of hidden columns again. */
  onUnhide: (run: HiddenRun) => void;
  onSelect: (col: number) => void;
  onSelectAll?: () => void;
  onContextMenu: (event: React.MouseEvent, col: number) => void;
  /** The drag of a handle sizes the column. */
  onResizeStart: (event: React.MouseEvent, col: number) => void;
  /** A double click on a handle fits the column to its content. */
  onAutoFit: (col: number) => void;
}

/**
 * The widths of the columns and the heads that name them; a hidden column is left out of
 * both. A column outside the print area keeps its place on screen but takes no width on
 * the paper, so the area is all that lands there.
 */
export const GridColumnHeads: React.FC<GridColumnHeadsProps> = ({
  sheet,
  hiddenCols,
  selected,
  freezeOf,
  runsBefore,
  runsLeading,
  onUnhide,
  onSelect,
  onSelectAll,
  onContextMenu,
  onResizeStart,
  onAutoFit,
}) => {
  const { t } = useI18n();
  const print = sheet.pageSetup?.area;
  const colOutside = (col: number) => print !== undefined && (col < print.minCol || col > print.maxCol);
  return (
  <>
    <colgroup>
      <col style={{ width: 46 }} />
      {Array.from({ length: sheet.cols }, (_, c) =>
        hiddenCols.has(c) ? null : (
          <col
            key={c}
            className={colOutside(c) ? 'og-print-outside' : undefined}
            style={{ width: sheet.colWidths[c] ?? DEFAULT_COL_WIDTH }}
          />
        )
      )}
    </colgroup>
    <thead>
      <tr>
        <th
          className="og-corner-header"
          title={t('grid.selectAll')}
          aria-label={t('grid.selectAll')}
          onClick={onSelectAll}
        />
        {Array.from({ length: sheet.cols }, (_, c) => {
          if (hiddenCols.has(c)) return null;
          return (
            <GridColumnHead
              key={c}
              col={c}
              letter={colIndexToLabel(c)}
              selected={c >= selected.min && c <= selected.max}
              freeze={freezeOf(0, c, 'colHeader')}
              printOutside={colOutside(c)}
              hiddenBehind={runsBefore.get(c)}
              hiddenInFront={runsLeading.get(c)}
              onUnhide={onUnhide}
              onSelect={onSelect}
              onContextMenu={onContextMenu}
              onResizeStart={onResizeStart}
              onAutoFit={onAutoFit}
            />
          );
        })}
      </tr>
    </thead>
  </>
  );
};
