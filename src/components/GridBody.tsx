import React, { useMemo } from 'react';
import { allowedValuesOf } from '../engine/autofilter';
import { formatEvaluatedValue, isCellInRange, normalizeRange, styleKey } from '../engine/address';
import { prepareConditionalContext } from '../engine/conditionalFormat';
import { rowHeight } from '../engine/freezePanes';
import type { HiddenRun } from '../engine/hidden';
import type { WorkbookEngine } from '../engine/workbookEngine';
import { useI18n } from '../i18n/I18nContext';
import type { CellAddress, CellRange, SheetMeta } from '../types/grid';
import { collapsedBorderStyle } from './borderStyle';
import { GridCell } from './GridCell';
import { GridRowHead } from './GridRowHead';
import { cutSidesOf, mergeRectAt, touchesRange, visibleBlockAt } from './mergeLayout';
import type { FrozenPlacement } from './useFrozenBand';
import type { GridCellExtras } from './gridExtras';
import type { RowWindow } from './spreadsheetGridProps';
import { coverMergedRows } from './useGridVirtualWindow';

interface GridBodyProps {
  engine: WorkbookEngine;
  sheet: SheetMeta;
  sheetIndex: number;
  version: number;
  hiddenRows: ReadonlySet<number>;
  hiddenCols: ReadonlySet<number>;
  /** The runs of hidden rows beside each head, which the markers bring back. */
  rowRunsBefore: ReadonlyMap<number, HiddenRun>;
  rowRunsLeading: ReadonlyMap<number, HiddenRun>;
  activeCell: CellAddress;
  selection: CellRange;
  editingCell: CellAddress | null;
  editBuffer: string;
  /** The cells the search found, keyed by "row:col". */
  matchSet: ReadonlySet<string>;
  currentMatch?: CellAddress;
  /** The band the fill handle previews, while it is dragged. */
  fillPreview: CellRange | null | undefined;
  fillHandleAt: CellAddress;
  cutSource: CellRange | null | undefined;
  editorRef: React.RefObject<HTMLInputElement | null>;
  freezeOf: (row: number, col: number, part?: 'cell' | 'colHeader' | 'rowHeader') => FrozenPlacement;
  onRowSelect: (row: number) => void;
  onRowContextMenu: (event: React.MouseEvent, row: number) => void;
  onRowUnhide: (run: HiddenRun) => void;
  onRowResizeStart: (event: React.MouseEvent, row: number, drawnHeight: number) => void;
  onRowAutoFit: (row: number) => void;
  onCellMouseDown: (event: React.MouseEvent, addr: CellAddress) => void;
  onCellMouseEnter: (addr: CellAddress) => void;
  onCellContextMenu: (event: React.MouseEvent, addr: CellAddress) => void;
  onStartEdit: (addr: CellAddress) => void;
  onChangeEditBuffer: (text: string) => void;
  onEditorKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  onCommitEdit: () => void;
  onFillHandleMouseDown: (event: React.MouseEvent) => void;
  onFillHandleDoubleClick: () => void;
  onFilterToggle: (col: number, anchor: DOMRect) => void;
  /** The notes, links and lists of the cells; the cells read their marks from it. */
  cells?: GridCellExtras;
  /** The rows the viewport shows; without it, the body draws every row. */
  rowWindow?: RowWindow;
}

/**
 * The rows of the grid: the heads of the rows and the cells under them, with the height
 * the sheet gives each row and the look every cell wears.
 */
export const GridBody: React.FC<GridBodyProps> = (props) => {
  const {
    engine,
    sheet,
    sheetIndex,
    version,
    hiddenRows,
    hiddenCols,
    rowRunsBefore,
    rowRunsLeading,
    activeCell,
    selection,
    editingCell,
    editBuffer,
    matchSet,
    currentMatch,
    fillPreview,
    fillHandleAt,
    cutSource,
    editorRef,
    freezeOf,
  } = props;
  const { locale } = useI18n();
  const condContext = useMemo(() => {
    const rules = sheet.conditionalFormats;
    if (!rules || rules.length === 0) return undefined;
    return prepareConditionalContext(
      rules,
      (row, col) => {
        const evalVal = engine.getEvaluatedValue(sheetIndex, row, col);
        const st = sheet.styles[styleKey(row, col)];
        const { display } = formatEvaluatedValue(
          evalVal,
          st?.numFmt,
          locale,
          st?.currencyCode,
          st?.decimals,
          st?.formatCode
        );
        return { value: evalVal, text: display };
      },
      (formula) => engine.evaluateFormula(sheetIndex, formula)
    );
  }, [engine, sheetIndex, version, locale, sheet.conditionalFormats, sheet.styles]);
  const filter = sheet.filter;
  const norm = normalizeRange(selection);
  // A print area turns the sheet on the paper into the cells it covers; everything else stays off it.
  const print = sheet.pageSetup?.area;
  const rowOutside = (row: number) => print !== undefined && (row < print.minRow || row > print.maxRow);
  const colOutside = (col: number) => print !== undefined && (col < print.minCol || col > print.maxCol);
  // The rows outside the window take their height in two empty rows, so the scrollbar keeps the measure of the sheet.
  const first = Math.max(0, props.rowWindow?.first ?? 0);
  const last = Math.min(props.rowWindow?.last ?? sheet.rows - 1, sheet.rows - 1);
  const heightFrom = (from: number, to: number): number => {
    let height = 0;
    for (let row = from; row < to; row += 1) {
      if (!hiddenRows.has(row)) height += rowHeight(sheet, row);
    }
    return height;
  };
  const frozenRows = Math.max(0, Math.min(sheet.frozenRows ?? 0, sheet.rows));
  const spacer = (height: number, key: string) => (
    <tr key={key} className="og-row-spacer" aria-hidden="true" style={{ height }} />
  );
  const { cells } = props;

  const renderRow = (r: number) => {
    if (hiddenRows.has(r)) return null;
    return (
      <tr
        key={r}
        data-row={r}
        aria-rowindex={r + 1}
        className={rowOutside(r) ? 'og-print-outside' : undefined}
        style={{ height: rowHeight(sheet, r) }}
      >
        <GridRowHead
          row={r}
          selected={r >= norm.minRow && r <= norm.maxRow}
          freeze={freezeOf(r, 0, 'rowHeader')}
          hiddenBehind={rowRunsBefore.get(r)}
          hiddenInFront={rowRunsLeading.get(r)}
          onUnhide={props.onRowUnhide}
          onSelect={props.onRowSelect}
          onContextMenu={props.onRowContextMenu}
          onResizeStart={props.onRowResizeStart}
          onAutoFit={props.onRowAutoFit}
        />
        {Array.from({ length: sheet.cols }, (_, c) => {
          if (hiddenCols.has(c)) return null;
          const rect = mergeRectAt(sheet, { row: r, col: c });
          const block = visibleBlockAt(rect, r, c, hiddenRows, hiddenCols);
          if (!block) return null;
          const freeze = freezeOf(r, c);
          const listOpenHere = Boolean(
            cells?.openListAt && cells.openListAt.row === r && cells.openListAt.col === c
          );
          return (
            <GridCell
              key={c}
              row={r}
              col={c}
              colSpan={block.colSpan}
              rowSpan={block.rowSpan}
              isActive={
                rect
                  ? touchesRange(rect, { start: activeCell, end: activeCell })
                  : activeCell.row === r && activeCell.col === c
              }
              isEditing={
                editingCell !== null &&
                (rect
                  ? touchesRange(rect, { start: editingCell, end: editingCell })
                  : editingCell.row === r && editingCell.col === c)
              }
              inRange={rect ? touchesRange(rect, selection) : isCellInRange({ row: r, col: c }, selection)}
              isFindMatch={matchSet.has(styleKey(r, c))}
              isCurrentFindMatch={
                currentMatch !== undefined && currentMatch.row === r && currentMatch.col === c
              }
              style={sheet.styles[styleKey(r, c)]}
              conditionalRules={sheet.conditionalFormats}
              conditionalContext={condContext}
              showFilterButton={
                filter !== undefined && r === filter.minRow && c >= filter.minCol && c <= filter.maxCol
              }
              filterActive={allowedValuesOf(filter, c) !== undefined}
              onFilterToggle={props.onFilterToggle}
              borderStyle={collapsedBorderStyle(sheet.styles, r, c)}
              evalVal={engine.getEvaluatedValue(sheetIndex, r, c)}
              editBuffer={editBuffer}
              stickyStyle={freeze.style}
              frozenClass={freeze.cls}
              editorRef={editorRef}
              onMouseDown={props.onCellMouseDown}
              onMouseEnter={props.onCellMouseEnter}
              onContextMenu={props.onCellContextMenu}
              onDoubleClick={(addr) => props.onStartEdit(addr)}
              onChangeEditBuffer={props.onChangeEditBuffer}
              onEditorKeyDown={props.onEditorKeyDown}
              onCommitEdit={props.onCommitEdit}
              hasComment={cells?.hasComment?.(r, c)}
              hasLink={cells?.hasLink?.(r, c)}
              hasValidationList={Boolean(cells?.listRuleAt?.(r, c))}
              isListOpen={listOpenHere}
              auditRole={cells?.auditRoleAt?.(r, c)}
              onOpenCommentPopover={cells?.openCommentPopover}
              onFollowLink={cells?.followLink}
              onToggleList={cells?.toggleList}
              isFillPreview={
                fillPreview
                  ? rect
                    ? touchesRange(rect, fillPreview)
                    : isCellInRange({ row: r, col: c }, fillPreview)
                  : false
              }
              cutSides={
                cutSource && (rect ? touchesRange(rect, cutSource) : isCellInRange({ row: r, col: c }, cutSource))
                  ? cutSidesOf(
                      { minRow: r, maxRow: r + block.rowSpan - 1, minCol: c, maxCol: c + block.colSpan - 1 },
                      normalizeRange(cutSource),
                      hiddenRows,
                      hiddenCols
                    )
                  : undefined
              }
              showFillHandle={r === fillHandleAt.row && c === fillHandleAt.col}
              printOutside={colOutside(c)}
              onFillHandleMouseDown={props.onFillHandleMouseDown}
              onFillHandleDoubleClick={props.onFillHandleDoubleClick}
            />
          );
        })}
      </tr>
    );
  };

  const initialFirst = Math.max(first, frozenRows);
  const covered = props.rowWindow
    ? coverMergedRows({ first: initialFirst, last }, sheet.merges, frozenRows)
    : { first: initialFirst, last };
  const windowFirst = Math.max(covered.first, frozenRows);
  const windowLast = Math.min(covered.last, sheet.rows - 1);
  return (
    <tbody>
      {Array.from({ length: Math.min(frozenRows, sheet.rows) }, (_, r) => renderRow(r))}
      {windowFirst > frozenRows && spacer(heightFrom(frozenRows, windowFirst), 'spacer-top')}
      {windowFirst <= windowLast &&
        Array.from({ length: windowLast - windowFirst + 1 }, (_, i) => renderRow(windowFirst + i))}
      {windowLast < sheet.rows - 1 && spacer(heightFrom(windowLast + 1, sheet.rows), 'spacer-bottom')}
    </tbody>
  );
};
