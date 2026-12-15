import React from 'react';
import { colIndexToLabel } from '../engine/address';
import type { ColumnFilterCriteria } from '../types/grid';
import type { SortDirection } from '../engine/sort';
import { FilterColumnMenu } from './FilterColumnMenu';
import type { useFilterMenu } from './useFilterMenu';

interface GridFilterMenuProps {
  menu: ReturnType<typeof useFilterMenu>;
  /** How many rows the filter hides in the whole sheet. */
  hiddenCount: number;
  onChange: (col: number, values: string[] | undefined) => void;
  onCriteriaChange: (col: number, criteria: ColumnFilterCriteria | undefined) => void;
  onSort: (direction: SortDirection, col: number) => void;
  onSortDialog: (col: number) => void;
  /** The viewport of the grid, which gets the focus back when the list steps aside. */
  returnFocusRef: React.RefObject<HTMLDivElement | null>;
}

/** The list of one column of the filter, while it is open. */
export const GridFilterMenu: React.FC<GridFilterMenuProps> = ({
  menu,
  hiddenCount,
  onChange,
  onCriteriaChange,
  onSort,
  onSortDialog,
  returnFocusRef,
}) => {
  const { filterMenu: open } = menu;
  if (!open) return null;
  const col = open.col;
  return (
    <FilterColumnMenu
      columnLabel={colIndexToLabel(col)}
      // Read on every render, so the list follows the sheet while it is open.
      values={menu.valuesOf(col)}
      allowed={menu.allowedValuesOf(col)}
      criteria={menu.criteriaOf(col)}
      onCriteriaChange={(criteria) => onCriteriaChange(col, criteria)}
      hiddenCount={hiddenCount}
      anchor={open.anchor}
      onChange={(values) => onChange(col, values)}
      onClose={menu.closeFilterMenu}
      onSort={(direction) => {
        // The sorted rows are what the list was after: it steps aside, and the keys go back
        // to the grid instead of staying on a button that is gone.
        onSort(direction, col);
        menu.closeFilterMenu();
        returnFocusRef.current?.focus();
      }}
      onSortDialog={() => {
        // The list steps aside before the dialog opens, so that only one of them is on the screen.
        menu.closeFilterMenu();
        onSortDialog(col);
      }}
    />
  );
};
