// The dialogs the workbench opens over the sheet: the help center, the rules that colour
// cells, the sort, the special paste, the names, the page of the print and the command
// palette. Each is there only while the controller says it is open, and each
// gives the focus back to the grid.

import React from 'react';
import { ExamplesModal } from './ExamplesModal';
import { HelpCenterModal } from './help/HelpCenterModal';
import type { HelpTabId } from '../help/helpContent';
import { CommandPalette } from './CommandPalette';
import { ConditionalFormatPanel } from './ConditionalFormatPanel';
import { SortDialog } from './SortDialog';
import { PasteSpecialDialog } from './PasteSpecialDialog';
import { NameManagerDialog } from './NameManagerDialog';
import { PrintSetupDialog } from './PrintSetupDialog';
import { PivotDialog } from './PivotDialog';
import { RenameWorkbookDialog } from './RenameWorkbookDialog';
import { CellExtrasDialogs } from './CellExtrasDialogs';
import { ProToolsDialogs } from './ProToolsDialogs';
import type { useWorkbookController } from '../hooks/useWorkbookController';

interface WorkbenchDialogsProps {
  ctrl: ReturnType<typeof useWorkbookController>;
  /** The viewport of the grid, which gets the focus back when a dialog closes. */
  returnFocusRef: React.RefObject<HTMLElement | null>;
  onStartTour?: () => void;
  onOpenFunctionCatalog?: () => void;
  /** The page the help center shows, and the change of it. */
  helpTab: HelpTabId;
  onHelpTabChange: (tab: HelpTabId) => void;
}

export const WorkbenchDialogs: React.FC<WorkbenchDialogsProps> = ({
  ctrl,
  returnFocusRef,
  onStartTour,
  onOpenFunctionCatalog,
  helpTab,
  onHelpTabChange,
}) => (
  <>
    {ctrl.showExamples && (
      <ExamplesModal
        onSelectExample={ctrl.handleLoadExample}
        onNewBlank={ctrl.handleResetEmpty}
        onClose={() => ctrl.setShowExamples(false)}
        returnFocusRef={returnFocusRef}
      />
    )}

    {ctrl.showHelp && (
      <HelpCenterModal
        commands={ctrl.commands}
        tab={helpTab}
        onTabChange={onHelpTabChange}
        onClose={() => ctrl.setShowHelp(false)}
        onStartTour={onStartTour}
        onInsertFormula={(formula) => ctrl.handleInsertFormula(formula)}
        onLoadExample={ctrl.handleLoadExample}
        onOpenFunctionCatalog={onOpenFunctionCatalog}
      />
    )}

    {ctrl.showRulePanel && (
      <ConditionalFormatPanel
        range={ctrl.selection}
        rangeLabel={ctrl.rangeLabel}
        rules={ctrl.conditionalRules}
        onAdd={ctrl.handleAddConditionalRule}
        onUpdate={ctrl.handleUpdateConditionalRule}
        onMove={ctrl.handleMoveConditionalRule}
        onRemove={ctrl.handleRemoveConditionalRule}
        onClose={() => ctrl.setShowRulePanel(false)}
      />
    )}

    {ctrl.sortDialog && (
      <SortDialog
        range={ctrl.sortDialog.range}
        keyCell={ctrl.sortDialog.keyCell}
        cellText={(row, col) => ctrl.engine.cellDisplay(ctrl.activeSheetIndex, row, col)}
        takeListFromCells={ctrl.takeList}
        headerLineOf={ctrl.headerLineOf}
        inspectRange={ctrl.inspectRange}
        onApply={ctrl.applySort}
        onClose={ctrl.closeSortDialog}
        returnFocusRef={returnFocusRef}
      />
    )}

    {ctrl.pasteSpecialOpen && (
      <PasteSpecialDialog
        clipboard={ctrl.clipboardInfo}
        onApply={ctrl.applyPasteSpecial}
        onClose={ctrl.closePasteSpecial}
        returnFocusRef={returnFocusRef}
      />
    )}

    {ctrl.nameDialog && (
      <NameManagerDialog
        view={ctrl.nameDialog}
        names={ctrl.managerNames}
        sheets={ctrl.sheets}
        activeSheetIndex={ctrl.activeSheetIndex}
        selectionRef={ctrl.rangeLabel}
        actions={ctrl}
        returnFocusRef={returnFocusRef}
      />
    )}

    {ctrl.printDialogOpen && ctrl.activeSheet && (
      <PrintSetupDialog
        setup={ctrl.activeSheet.pageSetup}
        sheet={ctrl.activeSheet}
        selection={ctrl.selection}
        onApply={ctrl.printWithPageSetup}
        onClose={ctrl.closePrintDialog}
        returnFocusRef={returnFocusRef}
      />
    )}

    {ctrl.showCommandPalette && (
      <CommandPalette
        commands={ctrl.commands}
        onClose={() => ctrl.setShowCommandPalette(false)}
        returnFocusRef={returnFocusRef}
      />
    )}

    {ctrl.showRenameDialog && (
      <RenameWorkbookDialog
        title={ctrl.docTitle}
        onSave={ctrl.setDocTitle}
        onClose={() => ctrl.setShowRenameDialog(false)}
        returnFocusRef={returnFocusRef}
      />
    )}

    {ctrl.pivotDialog && (
      <PivotDialog
        open={ctrl.pivotDialog.open}
        onClose={ctrl.closePivotDialog}
        source={ctrl.pivotDialog.source}
        onSourceChange={(source) => ctrl.setPivotDialog({ ...ctrl.pivotDialog!, source })}
        hasHeader={ctrl.pivotDialog.hasHeader}
        onHasHeaderChange={(hasHeader) => ctrl.setPivotDialog({ ...ctrl.pivotDialog!, hasHeader })}
        rowFields={ctrl.pivotDialog.rowFields}
        onRowFieldsChange={(rowFields) => ctrl.setPivotDialog({ ...ctrl.pivotDialog!, rowFields })}
        columnFields={ctrl.pivotDialog.columnFields}
        onColumnFieldsChange={(columnFields) => ctrl.setPivotDialog({ ...ctrl.pivotDialog!, columnFields })}
        valueFields={ctrl.pivotDialog.valueFields}
        onValueFieldsChange={(valueFields) => ctrl.setPivotDialog({ ...ctrl.pivotDialog!, valueFields })}
        totalsRows={ctrl.pivotDialog.totalsRows}
        onTotalsRowsChange={(totalsRows) => ctrl.setPivotDialog({ ...ctrl.pivotDialog!, totalsRows })}
        totalsColumns={ctrl.pivotDialog.totalsColumns}
        onTotalsColumnsChange={(totalsColumns) => ctrl.setPivotDialog({ ...ctrl.pivotDialog!, totalsColumns })}
        valueFormat={ctrl.pivotDialog.valueFormat}
        onValueFormatChange={(valueFormat) => ctrl.setPivotDialog({ ...ctrl.pivotDialog!, valueFormat })}
        hasStoredPivot={!ctrl.getPivotRefreshDisabled()}
        onRefreshPivot={() => {
          ctrl.refreshPivot(ctrl.activeSheetIndex);
          ctrl.closePivotDialog();
        }}
        target={ctrl.pivotDialog.target}
        onTargetChange={(target) => ctrl.setPivotDialog({ ...ctrl.pivotDialog!, target })}
        availableFields={ctrl.pivotDialog.availableFields}
        refusal={ctrl.pivotDialog.refusal}
        onCreate={ctrl.handleCreatePivot}
        t={ctrl.t}
        returnFocusRef={returnFocusRef}
      />
    )}

    <CellExtrasDialogs ctrl={ctrl} returnFocusRef={returnFocusRef} />
    <ProToolsDialogs ctrl={ctrl} returnFocusRef={returnFocusRef} />
  </>
);
