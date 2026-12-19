import React from 'react';
import type { useWorkbookController } from '../hooks/useWorkbookController';
import { FormulaAuditPanel } from './FormulaAuditPanel';
import { SelectionChartPanel } from './SelectionChartPanel';

interface WorkbenchRailsProps {
  ctrl: ReturnType<typeof useWorkbookController>;
  gridRef: React.RefObject<HTMLDivElement | null>;
  onExportFailed: () => void;
}

/** Side inspector rails beside the grid (selection charts and formula auditing). */
export const WorkbenchRails: React.FC<WorkbenchRailsProps> = ({
  ctrl,
  gridRef,
  onExportFailed,
}) => (
  <>
    {ctrl.showChartPanel && (
      <SelectionChartPanel
        rangeLabel={ctrl.rangeLabel}
        stats={ctrl.stats}
        charts={ctrl.charts}
        chartData={ctrl.chartData}
        onAddChart={ctrl.handleAddChart}
        onUpdateChart={ctrl.handleUpdateChart}
        onRemoveChart={ctrl.handleRemoveChart}
        onExportFailed={onExportFailed}
        returnFocusRef={gridRef}
        onClose={() => ctrl.setShowChartPanel(false)}
      />
    )}
    {ctrl.auditOpen && (
      <FormulaAuditPanel
        selectedCell={ctrl.selectedAuditCell}
        activeTrace={ctrl.activeTrace}
        traceMode={ctrl.traceMode}
        workbookErrors={ctrl.workbookErrors}
        returnFocusRef={gridRef}
        onTracePrecedents={ctrl.tracePrecedents}
        onTraceDependents={ctrl.traceDependents}
        onTraceBoth={ctrl.traceBoth}
        onClearTrace={ctrl.clearTrace}
        onJumpToCell={ctrl.jumpToAuditCell}
        onClose={ctrl.closeAuditPanel}
      />
    )}
  </>
);
