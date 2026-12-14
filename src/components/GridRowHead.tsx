import React from 'react';
import type { HiddenRun } from '../engine/hidden';
import { useI18n } from '../i18n/I18nContext';
import type { FrozenPlacement } from './useFrozenBand';
import { UnhideMarker } from './UnhideMarker';

interface GridRowHeadProps {
  /** The row this head names. */
  row: number;
  /** Whether the row stands in the selection. */
  selected: boolean;
  /** The frozen band's look for this head. */
  freeze: FrozenPlacement;
  /** The run of hidden rows right behind this one; the marker on its lower edge shows it again. */
  hiddenBehind?: HiddenRun;
  /** The run of hidden rows right in front of this one, which begins at row 1. */
  hiddenInFront?: HiddenRun;
  /** Shows the given run of hidden rows again. */
  onUnhide: (run: HiddenRun) => void;
  onSelect: (row: number) => void;
  onContextMenu: (event: React.MouseEvent, row: number) => void;
  /** The drag of the handle sizes the row; it starts from the height the row is drawn at. */
  onResizeStart: (event: React.MouseEvent, row: number, drawnHeight: number) => void;
  /** A double click on the handle fits the row to its content. */
  onAutoFit: (row: number) => void;
}

/** The head of a row: its number, the markers for the rows hidden beside it, and the handle that sizes the row. */
export const GridRowHead: React.FC<GridRowHeadProps> = ({
  row,
  selected,
  freeze,
  hiddenBehind,
  hiddenInFront,
  onUnhide,
  onSelect,
  onContextMenu,
  onResizeStart,
  onAutoFit,
}) => {
  const { t } = useI18n();
  const label = t('menu.unhideRows');
  return (
    <th
      className={`og-row-header ${selected ? 'is-selected' : ''} ${freeze.cls}`}
      style={freeze.style}
      scope="row"
      onClick={() => onSelect(row)}
      onContextMenu={(e) => onContextMenu(e, row)}
    >
      {row + 1}
      {hiddenInFront ? <UnhideMarker label={label} leading onClick={() => onUnhide(hiddenInFront)} /> : null}
      {hiddenBehind ? <UnhideMarker label={label} onClick={() => onUnhide(hiddenBehind)} /> : null}
      <div
        className="og-row-resize"
        onMouseDown={(e) => {
          const drawn = e.currentTarget.closest('tr')?.getBoundingClientRect().height ?? 0;
          onResizeStart(e, row, drawn);
        }}
        onDoubleClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onAutoFit(row);
        }}
        aria-hidden="true"
      />
    </th>
  );
};
