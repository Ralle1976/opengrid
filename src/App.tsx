import React, { useEffect, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { FormatToolbar } from './components/FormatToolbar';
import { FormulaBar } from './components/FormulaBar';
import { SpreadsheetGrid } from './components/SpreadsheetGrid';
import { SheetTabsBar } from './components/SheetTabsBar';
import { WorkbenchRails } from './components/WorkbenchRails';
import { FindReplaceBar } from './components/FindReplaceBar';
import { EmptyStarterHint } from './components/EmptyStarterHint';
import { PivotBar } from './components/PivotBar';
import { WorkbenchDialogs } from './components/WorkbenchDialogs';
import { NoticeBanner } from './components/NoticeBanner';
import { AppFooter } from './components/AppFooter';
import { OnboardingTour } from './components/OnboardingTour';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { useWorkbookController } from './hooks/useWorkbookController';
import { useHelpDeepLink } from './hooks/useHelpDeepLink';
import { toLocalizedFormula } from './engine/formulaLocale';

export const App: React.FC = () => (
  <I18nProvider>
    <Workbench />
  </I18nProvider>
);

const Workbench = () => {
  const { locale, setLocale, t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formulaInputRef = useRef<HTMLInputElement>(null);
  // A sort ends in the sheet: the dialog gives the focus back to the grid and not to its button.
  const gridRef = useRef<HTMLDivElement>(null);
  const ctrl = useWorkbookController({
    onRequestImport: () => fileInputRef.current?.click(),
    locale,
    t,
  });

  // Never block startup with an unsolicited tour popup; accessible anytime via Help -> Tour.
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [showGridlines, setShowGridlines] = useState(true);
  const [emptyHintDismissed, setEmptyHintDismissed] = useState(false);

  useEffect(() => {
    const trimmed = ctrl.docTitle.trim();
    document.title = trimmed ? `${trimmed} — OpenGrid` : t('app.title');
  }, [ctrl.docTitle, t]);
  // ?help=1#videos opens the help on a page; the address follows it until the help closes.
  const { tab: helpTab, setTab: setHelpTab } = useHelpDeepLink(ctrl.showHelp, () =>
    ctrl.setShowHelp(true)
  );

  const activeContent = ctrl.engine.contentSize(ctrl.activeSheetIndex);
  const showEmptyStarterHint =
    !emptyHintDismissed &&
    ctrl.sheets.length === 1 &&
    activeContent.rows === 0 &&
    activeContent.cols === 0;

  const openOverlay = (kind: 'help' | 'examples' | 'palette') => {
    ctrl.setShowHelp(kind === 'help' ? (prev) => !prev : false);
    ctrl.setShowExamples(kind === 'examples');
    ctrl.setShowCommandPalette(kind === 'palette');
    ctrl.setShowFunctionCatalog(false);
    ctrl.setShowRenameDialog(false);
  };
  const toggleHelp = () => openOverlay('help');

  // The tour is offered again any time from Help, so it leaves nothing in the browser: with the
  // local copy off, nothing of a visit is written, not even that the tour was seen.
  const finishTour = () => setTourStep(null);

  const handleQuickFormula = (canonicalName: string) => {
    const localized = toLocalizedFormula(`=${canonicalName}()`, locale);
    if (ctrl.editingCell) {
      ctrl.setEditBuffer(localized);
    } else {
      ctrl.setFormulaBarValue(localized);
    }
    requestAnimationFrame(() => {
      const input = formulaInputRef.current;
      if (input) {
        input.focus();
        const caretAt = localized.length - 1;
        input.setSelectionRange(caretAt, caretAt);
      }
    });
  };

  return (
    <div className="og-workbench">
      <TopBar
        title={ctrl.docTitle}
        fileInputRef={fileInputRef}
        onTitleChange={ctrl.setDocTitle}
        onRenameWorkbook={() => ctrl.setShowRenameDialog(true)}
        onImportFile={ctrl.handleImportFile}
        onExportXlsx={ctrl.handleExportXlsx}
        onExportOds={ctrl.handleExportOds}
        onExportCsv={ctrl.handleExportCsv}
        onOpenExamples={() => openOverlay('examples')}
        onPrint={ctrl.handlePrint}
        keepLocalCopy={ctrl.keepLocalCopy}
        onToggleKeepLocal={() => void ctrl.handleToggleKeepLocal()}
        onDeleteAllLocal={() => void ctrl.handleDeleteEverything()}
        locale={locale}
        onSetLocale={setLocale}
        returnFocusRef={gridRef}
        onOpenCommandPalette={() => openOverlay('palette')}
        onToggleHelp={toggleHelp}
        onInsertPivot={ctrl.openPivotDialog}
        onRefreshPivot={() => ctrl.refreshPivot(ctrl.activeSheetIndex)}
        pivotDisabled={ctrl.getPivotDisabled()}
        pivotRefreshDisabled={ctrl.getPivotRefreshDisabled()}
        canUndo={ctrl.engine.canUndo()}
        canRedo={ctrl.engine.canRedo()}
        onUndo={ctrl.handleUndo}
        onRedo={ctrl.handleRedo}
      />

      {ctrl.notice && <NoticeBanner notice={ctrl.notice} onDismiss={ctrl.dismissNotice} />}

      <FormatToolbar
        activeStyle={ctrl.activeStyle}
        returnFocusRef={gridRef}
        canUndo={ctrl.engine.canUndo()}
        canRedo={ctrl.engine.canRedo()}
        showFind={ctrl.showFind}
        showChartPanel={ctrl.showChartPanel}
        showGridlines={showGridlines}
        onUndo={ctrl.handleUndo}
        onRedo={ctrl.handleRedo}
        onCopy={() => ctrl.handleCopy()}
        onCut={() => ctrl.handleCut()}
        onPaste={() => void ctrl.handlePasteFromClipboard()}
        onToggleBold={ctrl.handleToggleBold}
        onToggleItalic={ctrl.handleToggleItalic}
        onToggleUnderline={ctrl.handleToggleUnderline}
        onToggleStrikethrough={ctrl.handleToggleStrikethrough}
        onOpenFormatDepth={ctrl.openFormatDepth}
        onSetAlign={ctrl.handleSetAlign}
        onSetNumFmt={ctrl.handleSetNumFmt}
        onSetFontColor={ctrl.handleSetFontColor}
        onSetFillColor={ctrl.handleSetFillColor}
        onToggleWrap={ctrl.handleToggleWrap}
        mergeActive={ctrl.mergeActive}
        onToggleMerge={ctrl.handleToggleMerge}
        onSetBorders={ctrl.handleSetBorders}
        onClearSelection={() => ctrl.handleClearRange(ctrl.selection)}
        freezeMode={ctrl.freezeMode}
        onSetFreezeMode={ctrl.handleSetFreezeMode}
        onToggleFind={() => ctrl.setShowFind((prev) => !prev)}
        onToggleChartPanel={() => ctrl.setShowChartPanel((prev) => !prev)}
        onToggleGridlines={() => setShowGridlines((prev) => !prev)}
        onSortAscending={() => ctrl.handleSort('asc')}
        onSortDescending={() => ctrl.handleSort('desc')}
        onSortOpen={() => ctrl.openSortDialog()}
        onInsertRows={() => ctrl.runStructureOp('row', 'insert')}
        onDeleteRows={() => ctrl.runStructureOp('row', 'delete')}
        onInsertColumns={() => ctrl.runStructureOp('col', 'insert')}
        onDeleteColumns={() => ctrl.runStructureOp('col', 'delete')}
        filterActive={ctrl.filterActive}
        onToggleAutoFilter={ctrl.handleToggleAutoFilter}
        onOpenConditionalFormatting={() => ctrl.setShowRulePanel(true)}
        onInsertPivot={ctrl.openPivotDialog}
        onRefreshPivot={() => ctrl.refreshPivot(ctrl.activeSheetIndex)}
        pivotDisabled={ctrl.getPivotDisabled()}
        pivotRefreshDisabled={ctrl.getPivotRefreshDisabled()}
        onOpenFunctionCatalog={() => ctrl.setShowFunctionCatalog((prev) => !prev)}
        onQuickFormula={handleQuickFormula}
        onDefineName={ctrl.openDefineName}
        onOpenNameManager={ctrl.openNameManager}
        onRequestImport={() => fileInputRef.current?.click()}
        onExportXlsx={ctrl.handleExportXlsx}
        onExportOds={ctrl.handleExportOds}
        onExportCsv={ctrl.handleExportCsv}
        onToggleHelp={toggleHelp}
        onOpenValidation={ctrl.openValidation}
        onEditComment={() => ctrl.openCommentEditor()}
        onOpenCommentsDrawer={ctrl.openCommentsDrawer}
        onOpenHyperlink={() => ctrl.openHyperlinkDialog()}
        onOpenRemoveDuplicates={ctrl.openRemoveDuplicates}
        onOpenTextToColumns={ctrl.openTextToColumns}
        onOpenGoalSeek={ctrl.openGoalSeek}
        sheetProtected={ctrl.sheetProtected}
        onToggleSheetProtection={ctrl.toggleSheetProtection}
        auditOpen={ctrl.auditOpen}
        auditErrorCount={ctrl.auditErrorCount}
        onToggleAuditPanel={ctrl.toggleAuditPanel}
        onTracePrecedents={ctrl.tracePrecedents}
        onTraceDependents={ctrl.traceDependents}
        onClearTrace={ctrl.clearTrace}
      />

      <FormulaBar
        rangeLabel={ctrl.rangeLabel}
        selectionName={ctrl.selectionName}
        names={ctrl.sheetNames}
        value={ctrl.editingCell ? ctrl.editBuffer : ctrl.formulaBarValue}
        locale={locale}
        onChange={(val) => {
          if (ctrl.editingCell) ctrl.setEditBuffer(val);
          else ctrl.setFormulaBarValue(val);
        }}
        onCommit={ctrl.handleFormulaBarCommit}
        onCancel={() => ctrl.syncFormulaBar(ctrl.activeSheetIndex, ctrl.activeCell)}
        onInsert={(formula) => ctrl.handleInsertFormula(formula)}
        onJump={(text) => { ctrl.jumpTo(text); gridRef.current?.focus(); }}
        onJumpName={(name) => { ctrl.jumpToName(name); gridRef.current?.focus(); }}
        onDefineName={ctrl.openDefineName}
        onOpenNameManager={ctrl.openNameManager}
        returnFocusRef={gridRef}
        onJumpCancel={() => gridRef.current?.focus()}
        showCatalog={ctrl.showFunctionCatalog}
        onToggleCatalog={ctrl.setShowFunctionCatalog}
        formulaInputRef={formulaInputRef}
      />

      {showEmptyStarterHint && (
        <EmptyStarterHint ctrl={ctrl} onDismiss={() => setEmptyHintDismissed(true)} />
      )}

      <PivotBar ctrl={ctrl} />

      <div className="og-main-workspace">
        <div className="og-grid-area">
          {ctrl.showFind && (
            <FindReplaceBar
              query={ctrl.findQuery}
              replacement={ctrl.replaceText}
              matchCase={ctrl.matchCase}
              showReplace={ctrl.showReplace}
              searchScope={ctrl.searchScope}
              searchInFormulas={ctrl.searchInFormulas}
              activeMatch={ctrl.activeMatch}
              truncated={ctrl.searchTruncated}
              matchCount={ctrl.workbookMatches.length}
              currentMatchIndex={ctrl.currentMatchIndex}
              onQueryChange={ctrl.handleFindQueryChange}
              onReplacementChange={ctrl.setReplaceText}
              onToggleMatchCase={() => ctrl.setMatchCase((prev) => !prev)}
              onToggleShowReplace={() => ctrl.setShowReplace((prev) => !prev)}
              onToggleScope={ctrl.toggleSearchScope}
              onToggleSearchInFormulas={ctrl.toggleSearchInFormulas}
              onPrev={ctrl.handleFindPrev}
              onNext={ctrl.handleFindNext}
              onReplaceOne={ctrl.handleReplaceOne}
              onReplaceAll={ctrl.handleReplaceAll}
              onClose={() => ctrl.setShowFind(false)}
            />
          )}

          {ctrl.activeSheet && (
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
              currentMatchIndex={ctrl.activeSheetMatchIndex}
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
          )}
        </div>

        <WorkbenchRails
          ctrl={ctrl}
          gridRef={gridRef}
          onExportFailed={() => ctrl.show(t('chart.exportFailed'))}
        />
      </div>

      <SheetTabsBar
        sheets={ctrl.sheets}
        activeSheetIndex={ctrl.activeSheetIndex}
        stats={ctrl.stats}
        filterNote={ctrl.filterNote}
        hasPivot={ctrl.sheets.some((s) => Boolean(s.pivot))}
        onRefreshPivot={() => ctrl.refreshPivot(ctrl.activeSheetIndex)}
        onSelectSheet={ctrl.handleSelectSheet}
        onAddSheet={ctrl.handleAddSheet}
        onRenameSheet={ctrl.handleRenameSheet}
        onDeleteSheet={ctrl.handleDeleteSheet}
        onDuplicateSheet={ctrl.handleDuplicateSheet}
        onMoveSheet={ctrl.handleMoveSheet}
      />

      <AppFooter />

      <WorkbenchDialogs
        ctrl={ctrl}
        returnFocusRef={gridRef}
        onStartTour={() => setTourStep(0)}
        onOpenFunctionCatalog={() => ctrl.setShowFunctionCatalog(true)}
        helpTab={helpTab}
        onHelpTabChange={setHelpTab}
      />

      {tourStep !== null && <OnboardingTour onDone={finishTour} />}
    </div>
  );
};
