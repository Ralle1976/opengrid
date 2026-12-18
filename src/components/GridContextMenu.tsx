import React from 'react';
import { useI18n } from '../i18n/I18nContext';
import { ContextMenu, type ContextMenuEntry } from './ContextMenu';
import type { GridCellExtras } from './gridExtras';

/** What a right click was on: a cell, a row of heads or a column of heads. */
export type MenuTarget =
  | { kind: 'cell'; row: number; col: number }
  | { kind: 'row'; row: number }
  | { kind: 'column'; col: number };

interface GridContextMenuProps {
  target: MenuTarget;
  anchor: { left: number; top: number };
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  /** Opens the paste special; without a copy of the grid there is nothing to choose from. */
  onOpenPasteSpecial: () => void;
  canPasteSpecial: boolean;
  onSort: (row: number, col: number) => void;
  onClear: () => void;
  onInsertRow: (row: number) => void;
  onDeleteRow: (row: number) => void;
  onInsertColumn: (col: number) => void;
  onDeleteColumn: (col: number) => void;
  /** Hides the rows the menu was opened over; the grid widens it to the selection. */
  onHideRows: (from: number, to: number) => void;
  /** Shows the rows hidden beside the head the menu was opened over; every one when none stands beside it. */
  onUnhideRows: (beside: number) => void;
  /** Hides the columns the menu was opened over. */
  onHideCols: (from: number, to: number) => void;
  /** Shows the columns hidden beside the head the menu was opened over; every one when none stands beside it. */
  onUnhideCols: (beside: number) => void;
  /** Whether the sheet holds rows hidden by hand, which is what the unhide entry needs. */
  canUnhideRows: boolean;
  /** Whether the sheet holds columns hidden by hand. */
  canUnhideCols: boolean;
  /** The notes, links and lists of the cell the menu stands on. */
  cells?: GridCellExtras;
  onClose: () => void;
}

/**
 * The menu of the grid: over a cell it offers what can be done with that cell, over a
 * head cell it offers what can be done with the row or the column it names — hiding
 * them among the rest.
 */
export const GridContextMenu: React.FC<GridContextMenuProps> = ({
  target,
  anchor,
  onCopy,
  onCut,
  onPaste,
  onOpenPasteSpecial,
  canPasteSpecial,
  onSort,
  onClear,
  onInsertRow,
  onDeleteRow,
  onInsertColumn,
  onDeleteColumn,
  onHideRows,
  onUnhideRows,
  onHideCols,
  onUnhideCols,
  canUnhideRows,
  canUnhideCols,
  cells,
  onClose,
}) => {
  const { t } = useI18n();
  const entries: ContextMenuEntry[] = [];

  if (target.kind === 'cell') {
    entries.push({ id: 'cut', label: t('menu.cut'), onSelect: onCut });
  }
  entries.push(
    { id: 'copy', label: t('menu.copy'), onSelect: onCopy },
    { id: 'paste', label: t('menu.paste'), onSelect: onPaste },
    {
      id: 'paste-special',
      label: t('menu.pasteSpecial'),
      onSelect: onOpenPasteSpecial,
      disabled: !canPasteSpecial,
    },
    { id: 'sep-1', label: '', separator: true }
  );

  if (target.kind === 'cell') {
    const addr = { row: target.row, col: target.col };
    const hasComment = cells?.hasComment?.(target.row, target.col) ?? false;
    const hasLink = cells?.hasLink?.(target.row, target.col) ?? false;
    entries.push({ id: 'sort', label: t('menu.sort'), onSelect: () => onSort(target.row, target.col) });
    if (cells) {
      entries.push(
        { id: 'sep-cell-extras', label: '', separator: true },
        {
          id: 'comment',
          label: t(hasComment ? 'cmd.data.comment.edit' : 'cmd.data.comment.add'),
          onSelect: () => cells.editComment?.(addr),
        },
        {
          id: 'hyperlink',
          label: t(hasLink ? 'cmd.data.hyperlink.edit' : 'cmd.data.hyperlink.insert'),
          onSelect: () => cells.editHyperlink?.(addr),
        },
        ...(hasLink
          ? [{
              id: 'follow-link',
              label: t('hyperlink.follow'),
              onSelect: () => cells.followLink?.(addr),
            }]
          : []),
        {
          id: 'validation',
          label: t('validation.dialog.title'),
          onSelect: () => cells.openValidation?.(),
        },
        {
          id: 'format-depth',
          label: t('dataTools.formatDepth.title'),
          onSelect: () => cells.openFormatDepth?.(),
        }
      );
    }
  }

  if (target.kind === 'column') {
    entries.push(
      {
        id: 'insert-column',
        label: t('menu.insertColumnLeft'),
        onSelect: () => onInsertColumn(target.col),
      },
      {
        id: 'delete-column',
        label: t('menu.deleteColumn'),
        onSelect: () => onDeleteColumn(target.col),
      },
      {
        id: 'hide-columns',
        label: t('menu.hideColumns'),
        onSelect: () => onHideCols(target.col, target.col),
      },
      {
        id: 'unhide-columns',
        label: t('menu.unhideColumns'),
        onSelect: () => onUnhideCols(target.col),
        disabled: !canUnhideCols,
      }
    );
  } else {
    const row = target.row;
    entries.push(
      { id: 'insert-row', label: t('menu.insertRowAbove'), onSelect: () => onInsertRow(row) },
      { id: 'delete-row', label: t('menu.deleteRow'), onSelect: () => onDeleteRow(row) },
      {
        id: 'hide-rows',
        label: t('menu.hideRows'),
        onSelect: () => onHideRows(row, row),
      },
      {
        id: 'unhide-rows',
        label: t('menu.unhideRows'),
        onSelect: () => onUnhideRows(row),
        disabled: !canUnhideRows,
      }
    );
  }

  if (target.kind === 'cell') {
    entries.push(
      {
        id: 'insert-column',
        label: t('menu.insertColumnLeft'),
        onSelect: () => onInsertColumn(target.col),
      },
      {
        id: 'delete-column',
        label: t('menu.deleteColumn'),
        onSelect: () => onDeleteColumn(target.col),
      }
    );
  }

  entries.push(
    { id: 'sep-2', label: '', separator: true },
    { id: 'clear', label: t('menu.clear'), onSelect: onClear }
  );

  return (
    <ContextMenu
      anchor={anchor}
      entries={entries}
      ariaLabel={t('menu.aria')}
      onClose={onClose}
    />
  );
};
