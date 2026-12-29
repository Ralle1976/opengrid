import React, { useEffect, useRef } from 'react';
import { normalizeRange, styleKey } from '../engine/address';
import { GridColumnHeads } from './GridColumnHeads';
import { GridBody } from './GridBody';
import { GridMenuHost } from './GridMenuHost';
import { GridFilterMenu } from './GridFilterMenu';
import { ValidationDropdownList } from './ValidationDropdownList';
import { useGridVirtualWindow } from './useGridVirtualWindow';
import { useGridKeyHandlers } from './useGridKeyHandlers';
import { useRevealActiveCell } from './gridScroll';
import { handleEditorKeyDown } from './gridKeyboard';
import { anchorOf } from './mergeLayout';
import { useI18n } from '../i18n/I18nContext';
import { useColumnResize } from './useColumnResize';
import { useRowResize } from './useRowResize';
import { useContextMenu } from './useContextMenu';
import { useFilterMenu } from './useFilterMenu';
import { useFrozenBand } from './useFrozenBand';
import { useFillDrag } from './useFillDrag';
import { useHiddenIndices } from './useHiddenIndices';
import { useGridGestures } from './useGridGestures';
import type { SpreadsheetGridProps } from './spreadsheetGridProps';

export const SpreadsheetGrid: React.FC<SpreadsheetGridProps> = ({
  engine,
  sheet,
  sheetIndex,
  version,
  activeCell,
  selection,
  editingCell,
  editBuffer,
  findMatches = [],
  currentMatchIndex = 0,
  onSelect,
  onStartEdit,
  onChangeEditBuffer,
  onCommitEdit,
  onCancelEdit,
  onClearRange,
  onResizeColumn,
  onAutoFitColumn,
  onResizeRow,
  onAutoFitRow,
  onCopy,
  onCut,
  onPaste,
  onPasteFromSystem,
  onOpenPasteSpecial,
  canPasteSpecial,
  onUndo,
  onRedo,
  onFill,
  onFillDoubleClick,
  onFillDown,
  onFillRight,
  onFilterValuesChange,
  onFilterCriteriaChange,
  onInsertRow,
  onDeleteRow,
  onInsertColumn,
  onDeleteColumn,
  onHideRows,
  onUnhideRows,
  onHideCols,
  onUnhideCols,
  onSort,
  onSortFilter,
  onDismissNotice,
  cutSource,
  onCancelCut,
  onOpenSortDialog,
  showGridlines = true,
  cells,
  viewportRef: givenViewportRef,
}) => {
  const ownViewportRef = useRef<HTMLDivElement>(null);
  const viewportRef = givenViewportRef ?? ownViewportRef;
  const tableRef = useRef<HTMLTableElement>(null);
  const editorRef = useRef<HTMLInputElement>(null);
  const { t } = useI18n();

  const wasEditingRef = useRef(false);

  useEffect(() => {
    viewportRef.current?.focus();
  }, []);

  const filter = sheet.filter;
  const {
    filterHiddenRows,
    hiddenRows,
    hiddenCols,
    rowRunsBefore,
    colRunsBefore,
    rowRunsLeading,
    colRunsLeading,
  } = useHiddenIndices(engine, sheet, sheetIndex, version);

  const { frozenBand, freezeOf } = useFrozenBand(sheet, hiddenRows, hiddenCols);

  const { rowWindow, onScroll: onVirtualScroll } = useGridVirtualWindow(viewportRef, sheet, hiddenRows);
  useRevealActiveCell(
    viewportRef,
    tableRef,
    sheet.id,
    activeCell,
    frozenBand,
    sheet,
    hiddenRows,
    rowWindow,
    onVirtualScroll
  );

  useEffect(() => {
    if (editingCell && editorRef.current) {
      editorRef.current.focus();
      wasEditingRef.current = true;
    } else if (wasEditingRef.current) {
      wasEditingRef.current = false;
      viewportRef.current?.focus();
    }
  }, [editingCell]);

  const menu = useContextMenu({
    sheet,
    selection,
    onCopy: (range) => onCopy(range),
    onCut: (range) => onCut(range),
    onPaste: (range) => onPasteFromSystem(range),
    onClear: (range) => onClearRange(range),
    onInsertRow,
    onDeleteRow,
    onInsertColumn,
    onDeleteColumn,
  });

  const startResizeCol = useColumnResize({ sheet, onResize: onResizeColumn });
  const startResizeRow = useRowResize({ sheet, onResize: onResizeRow });
  const fill = useFillDrag(selection, sheet.rows, sheet.cols, onFill);

  const filterMenu = useFilterMenu({
    engine,
    sheet,
    sheetIndex,
    onFilterValuesChange,
    onFilterCriteriaChange,
  });

  const norm = normalizeRange(selection);

  // The fill handle sits on the block's anchor when the selection ends inside a merge.
  const fillHandleAt = anchorOf(sheet, { row: norm.maxRow, col: norm.maxCol });

  const {
    handleCellMouseDown,
    handleCellMouseEnter,
    selectColumn,
    selectRow,
    selectAllCells,
    hideRowsAt,
    hideColsAt,
  } = useGridGestures({
    sheet,
    activeCell,
    editingCell,
    bounds: norm,
    onSelect,
    onCommitEdit,
    onHideRows,
    onHideCols,
    viewportRef,
    fillHover: (addr) => fill.hover(addr),
  });

  const matchSet = React.useMemo(() => {
    const set = new Set<string>();
    for (const m of findMatches) set.add(styleKey(m.row, m.col));
    return set;
  }, [findMatches]);
  const currentMatch = findMatches[currentMatchIndex];

  const showFilterMenu = (col: number, anchor: DOMRect) => {
    const vp = viewportRef.current;
    const currentScroll = vp ? { left: vp.scrollLeft, top: vp.scrollTop } : { left: 0, top: 0 };
    filterMenu.openFilterMenu(col, anchor, currentScroll);
  };

  const handleViewportScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const vp = e.currentTarget;
    filterMenu.handleScroll(vp.scrollLeft, vp.scrollTop);
    if (cells?.openListAt) cells.closeList?.();
    onVirtualScroll(vp);
  };

  const keyHandlers = useGridKeyHandlers({
    engine,
    sheet,
    sheetIndex,
    activeCell,
    selection,
    editingCell,
    hiddenRows,
    hiddenCols,
    onSelect,
    onStartEdit,
    onClearRange,
    onCopy,
    onCut,
    onPaste,
    onUndo,
    onRedo,
    onFillDown,
    onFillRight,
    onDismissNotice,
    onCancelCut,
    cells,
  });

  return (
    <div
      ref={viewportRef}
      className={`og-grid-viewport ${showGridlines ? '' : 'og-hide-gridlines'}`}
      tabIndex={0}
      role="grid"
      aria-label={t('grid.aria', { name: sheet.name })}
      aria-rowcount={sheet.rows}
      aria-colcount={sheet.cols}
      onScroll={handleViewportScroll}
      {...keyHandlers}
    >
      <table ref={tableRef} className="og-grid-table">
        <GridColumnHeads
          sheet={sheet}
          hiddenCols={hiddenCols}
          selected={{ min: norm.minCol, max: norm.maxCol }}
          freezeOf={freezeOf}
          runsBefore={colRunsBefore}
          runsLeading={colRunsLeading}
          onUnhide={(run) => onUnhideCols({ run })}
          onSelect={selectColumn}
          onSelectAll={selectAllCells}
          onContextMenu={(e, col) => menu.openContextMenu(e, { kind: 'column', col })}
          onResizeStart={(e, col) => {
            e.preventDefault();
            e.stopPropagation();
            startResizeCol(col, e.clientX);
          }}
          onAutoFit={onAutoFitColumn}
        />
        <GridBody
          engine={engine}
          sheet={sheet}
          sheetIndex={sheetIndex}
          version={version}
          hiddenRows={hiddenRows}
          hiddenCols={hiddenCols}
          rowRunsBefore={rowRunsBefore}
          rowRunsLeading={rowRunsLeading}
          activeCell={activeCell}
          selection={selection}
          editingCell={editingCell}
          editBuffer={editBuffer}
          matchSet={matchSet}
          currentMatch={currentMatch}
          fillPreview={fill.fillPreview}
          fillHandleAt={fillHandleAt}
          cutSource={cutSource}
          editorRef={editorRef}
          freezeOf={freezeOf}
          cells={cells}
          rowWindow={rowWindow}
          onRowSelect={selectRow}
          onRowContextMenu={(e, row) => menu.openContextMenu(e, { kind: 'row', row })}
          onRowUnhide={(run) => onUnhideRows({ run })}
          onRowResizeStart={(e, row, drawnHeight) => {
            e.preventDefault();
            e.stopPropagation();
            startResizeRow(row, e.clientY, drawnHeight);
          }}
          onRowAutoFit={onAutoFitRow}
          onCellMouseDown={handleCellMouseDown}
          onCellMouseEnter={handleCellMouseEnter}
          onCellContextMenu={(e, addr) => menu.openContextMenu(e, { kind: 'cell', row: addr.row, col: addr.col })}
          onStartEdit={onStartEdit}
          onChangeEditBuffer={onChangeEditBuffer}
          onEditorKeyDown={(e) => handleEditorKeyDown(e, { onCommitEdit, onCancelEdit })}
          onCommitEdit={() => onCommitEdit()}
          onFillHandleMouseDown={fill.start}
          onFillHandleDoubleClick={() => onFillDoubleClick()}
          onFilterToggle={showFilterMenu}
        />
      </table>
      <GridMenuHost
        menu={menu.contextMenu}
        onCopy={menu.copy}
        onCut={menu.cut}
        onPaste={menu.paste}
        onClear={menu.clear}
        onInsertRow={onInsertRow}
        onDeleteRow={onDeleteRow}
        onInsertColumn={onInsertColumn}
        onDeleteColumn={onDeleteColumn}
        onHideRows={hideRowsAt}
        onUnhideRows={(beside) => onUnhideRows({ beside })}
        onHideCols={hideColsAt}
        onUnhideCols={(beside) => onUnhideCols({ beside })}
        canUnhideRows={(sheet.hiddenRows?.length ?? 0) > 0}
        canUnhideCols={(sheet.hiddenCols?.length ?? 0) > 0}
        onSort={onSort}
        onOpenPasteSpecial={onOpenPasteSpecial}
        canPasteSpecial={canPasteSpecial}
        cells={cells}
        onClose={menu.closeContextMenu}
      />
      {filter ? (
        <GridFilterMenu
          menu={filterMenu}
          hiddenCount={filterHiddenRows.size}
          onChange={onFilterValuesChange}
          onCriteriaChange={onFilterCriteriaChange}
          onSort={onSortFilter}
          onSortDialog={onOpenSortDialog}
          returnFocusRef={viewportRef}
        />
      ) : null}
      {cells?.openListAt ? (() => {
        const listCell = tableRef.current?.querySelector<HTMLTableCellElement>(
          `td[data-row="${cells.openListAt.row}"][data-col="${cells.openListAt.col}"]`
        );
        const rect = listCell?.getBoundingClientRect();
        if (!rect) return null;
        const vpRect = viewportRef.current?.getBoundingClientRect();
        const headerHeight = tableRef.current?.tHead?.offsetHeight ?? 0;
        if (
          vpRect &&
          vpRect.height > 0 &&
          (rect.bottom <= vpRect.top + headerHeight ||
            rect.top >= vpRect.bottom ||
            rect.right <= vpRect.left ||
            rect.left >= vpRect.right)
        ) {
          return null;
        }
        const items = cells.listValuesAt?.(cells.openListAt.row, cells.openListAt.col) ?? [];
        const anchor = { left: rect.left, top: rect.bottom + 2, minWidth: rect.width, above: rect.top };
        return (
          <ValidationDropdownList
            cell={cells.openListAt}
            items={items}
            anchor={anchor}
            onPick={(value) => cells.pickListValue?.(cells.openListAt!, value)}
            onClose={() => cells.closeList?.()}
          />
        );
      })() : null}
      {(() => {
        const prompt = editingCell ? undefined : cells?.inputPromptAt?.(activeCell.row, activeCell.col);
        if (!prompt) return null;
        return (
          <div className="og-validation-prompt" role="status" aria-live="polite">
            {prompt.title && <div className="og-validation-prompt-title">{prompt.title}</div>}
            {prompt.prompt && <div>{prompt.prompt}</div>}
          </div>
        );
      })()}
    </div>
  );
};
