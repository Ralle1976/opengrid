import React from 'react';
import type { HiddenRun } from '../engine/hidden';
import { useI18n } from '../i18n/I18nContext';
import { UnhideMarker } from './UnhideMarker';

interface GridColumnHeadProps {
  /** The column this head names. */
  col: number;
  /** The letter of the column; it names the column in the head. */
  letter: string;
  /** Whether the column stands in the selection. */
  selected: boolean;
  /** The frozen band's look for this head. */
  freeze: { cls: string; style?: React.CSSProperties };
  /** The column lies outside the sheet's print area; the paper leaves it out. */
  printOutside?: boolean;
  /** The run of hidden columns right behind this one; the marker on its right edge shows it again. */
  hiddenBehind?: HiddenRun;
  /** The run of hidden columns right in front of this one, which begins at column A. */
  hiddenInFront?: HiddenRun;
  /** Shows the given run of hidden columns again. */
  onUnhide: (run: HiddenRun) => void;
  onSelect: (col: number) => void;
  onContextMenu: (event: React.MouseEvent, col: number) => void;
  /** The drag of the handle sizes the column. */
  onResizeStart: (event: React.MouseEvent, col: number) => void;
  /** A double click on the handle fits the column to its content. */
  onAutoFit: (col: number) => void;
}

/** The head of a column: its letter, the markers for the columns hidden beside it, and the handle that sizes the column. */
export const GridColumnHead: React.FC<GridColumnHeadProps> = ({
  col,
  letter,
  selected,
  freeze,
  printOutside,
  hiddenBehind,
  hiddenInFront,
  onUnhide,
  onSelect,
  onContextMenu,
  onResizeStart,
  onAutoFit,
}) => {
  const { t } = useI18n();
  const label = t('menu.unhideColumns');
  return (
  <th
    className={`og-col-header ${selected ? 'is-selected' : ''} ${freeze.cls} ${printOutside ? 'og-print-outside' : ''}`}
    style={freeze.style}
    scope="col"
    onClick={() => onSelect(col)}
    onContextMenu={(e) => onContextMenu(e, col)}
  >
    {letter}
    {hiddenInFront ? <UnhideMarker label={label} leading onClick={() => onUnhide(hiddenInFront)} /> : null}
    {hiddenBehind ? <UnhideMarker label={label} onClick={() => onUnhide(hiddenBehind)} /> : null}
    <div
      className="og-col-resize"
      onMouseDown={(e) => onResizeStart(e, col)}
      onDoubleClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onAutoFit(col);
      }}
      aria-hidden="true"
    />
  </th>
  );
};
