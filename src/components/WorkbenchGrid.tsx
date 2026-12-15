import type React from 'react';
import type { useWorkbookController } from '../hooks/useWorkbookController';
import { SpreadsheetGrid } from './SpreadsheetGrid';

interface WorkbenchGridProps {
  ctrl: ReturnType<typeof useWorkbookController>;
  /** The viewport of the grid, which other parts of the workbench give the focus back to. */
  gridRef: React.RefObject<HTMLDivElement | null>;
  showGridlines: boolean;
}

/** The grid over the sheet the user looks at, with everything the workbench lets it do. */
export const WorkbenchGrid: React.FC<WorkbenchGridProps> = ({ ctrl, gridRef, showGridlines }) => (
  <SpreadsheetGrid
    engine={ctrl.engine}
    sheet={ctrl.activeSheet}
    sheetIndex={ctrl.activeSheetIndex}
    version={ctrl.version}
    viewportRef={gridRef}
    activeCell={ctrl.activeCell}
    selection={ctrl.selection}
    editingCell={ctrl.editingCell}
    editBuffer={ctrl.editBuffer}
    findMatches={ctrl.findMatches}
    currentMatchIndex={ctrl.currentMatchIndex}
    onSelect={ctrl.handleSelect}
    onStartEdit={ctrl.handleStartEdit}
    onChangeEditBuffer={(val) => {
      ctrl.setEditBuffer(val);
      ctrl.setFormulaBarValue(val);
    }}
    onCommitEdit={ctrl.handleCommitEdit}
    onCancelEdit={ctrl.handleCancelEdit}
    onClearRange={ctrl.handleClearRange}
    onResizeColumn={ctrl.handleResizeColumn}
    onAutoFitColumn={ctrl.handleAutoFitColumn}
    onResizeRow={ctrl.handleResizeRow}
    onAutoFitRow={ctrl.handleAutoFitRow}
    onCopy={ctrl.handleCopy}
    onCut={ctrl.handleCut}
    onPaste={ctrl.handlePaste}
    onPasteFromSystem={ctrl.handlePasteFromClipboard}
    onOpenPasteSpecial={ctrl.openPasteSpecial}
    canPasteSpecial={ctrl.clipboardInfo !== null}
    onUndo={ctrl.handleUndo}
    onRedo={ctrl.handleRedo}
    onFill={ctrl.handleFill}
    onFillDoubleClick={ctrl.handleFillFromHandle}
    onFillDown={ctrl.handleFillDown}
    onFillRight={ctrl.handleFillRight}
    onFilterValuesChange={ctrl.handleFilterValuesChange}
    onFilterCriteriaChange={ctrl.handleFilterCriteriaChange}
    onInsertRow={ctrl.handleInsertRow}
    onDeleteRow={ctrl.handleDeleteRow}
    onInsertColumn={ctrl.handleInsertColumn}
    onDeleteColumn={ctrl.handleDeleteColumn}
    onHideRows={ctrl.handleHideRows}
    onUnhideRows={ctrl.handleUnhideRows}
    onHideCols={ctrl.handleHideCols}
    onUnhideCols={ctrl.handleUnhideCols}
    onSort={(row, col) => ctrl.openSortDialog({ row, col })}
    onSortFilter={ctrl.sortFilterColumn}
    onDismissNotice={ctrl.dismissNotice}
    cutSource={
      ctrl.cutSource && ctrl.activeSheet && ctrl.cutSource.sheetId === ctrl.activeSheet.id
        ? ctrl.cutSource.range
        : null
    }
    onCancelCut={ctrl.cancelCut}
    onOpenSortDialog={ctrl.openFilterSortDialog}
    showGridlines={showGridlines}
    cells={ctrl.cellExtras}
  />
);
