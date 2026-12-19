import fs from 'node:fs';
import path from 'node:path';
import React, { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { WorkbookEngine } from '../engine/workbookEngine';
import { I18nProvider } from '../i18n/I18nContext';
import type { FormulaErrorDiagnostic, FormulaTraceResult } from '../types/formulaAudit';
import { useFormulaAudit, type SelectedCellSummary } from '../hooks/useFormulaAudit';
import { FormulaAuditPanel } from './FormulaAuditPanel';
import { GridCell } from './GridCell';

afterEach(() => {
  cleanup();
});

const SELECTED_CELL: SelectedCellSummary = {
  sheetIndex: 0,
  sheetName: 'Summary',
  row: 1,
  col: 2,
  address: 'C2',
  qualifiedAddress: 'Summary!C2',
  formula: '=SUM(A1:A2)+Inputs!B1',
  displayValue: '150',
  errorCode: null,
};

const TRACE: FormulaTraceResult = {
  origin: {
    sheetIndex: 0,
    sheetName: 'Summary',
    row: 1,
    col: 2,
    address: 'C2',
    qualifiedAddress: 'Summary!C2',
    label: 'C2',
    depth: 0,
    displayValue: '150',
    formula: '=SUM(A1:A2)+Inputs!B1',
    isCrossSheet: false,
    crossSheet: false,
  },
  canonicalFormula: '=SUM(A1:A2)+Inputs!B1',
  localizedFormula: '=SUM(A1:A2)+Inputs!B1',
  evaluatedDisplay: '150',
  errorCode: null,
  precedentRanges: [
    {
      sheetIndex: 0,
      sheetName: 'Summary',
      minRow: 0,
      maxRow: 1,
      minCol: 0,
      maxCol: 0,
      rangeRef: 'A1:A2',
      qualifiedRange: 'Summary!A1:A2',
      label: 'A1:A2',
      depth: 1,
      isCrossSheet: false,
      crossSheet: false,
    },
  ],
  precedents: [
    {
      sheetIndex: 1,
      sheetName: 'Inputs',
      row: 0,
      col: 1,
      address: 'B1',
      qualifiedAddress: 'Inputs!B1',
      label: 'Inputs!B1',
      depth: 1,
      displayValue: '100',
      isCrossSheet: true,
      crossSheet: true,
    },
  ],
  dependents: [
    {
      sheetIndex: 2,
      sheetName: 'Report',
      row: 4,
      col: 0,
      address: 'A5',
      qualifiedAddress: 'Report!A5',
      label: 'Report!A5',
      depth: 1,
      displayValue: '300',
      formula: '=Summary!C2*2',
      isCrossSheet: true,
      crossSheet: true,
    },
  ],
  dependentRanges: [],
  hasCycle: false,
  truncated: false,
};

const ERRORS: FormulaErrorDiagnostic[] = [
  {
    sheetIndex: 1,
    sheetName: 'Inputs',
    row: 3,
    col: 1,
    address: 'B4',
    qualifiedAddress: 'Inputs!B4',
    label: 'Inputs!B4',
    code: '#DIV/0!',
    formula: '=A4/0',
    reasonKey: 'formulaAudit.error.div0.reason',
    hintKey: 'formulaAudit.error.div0.hint',
  },
];

function renderPanel(overrides: Partial<React.ComponentProps<typeof FormulaAuditPanel>> = {}) {
  const returnFocusRef = createRef<HTMLDivElement>();
  const handlers = {
    onTracePrecedents: vi.fn(),
    onTraceDependents: vi.fn(),
    onTraceBoth: vi.fn(),
    onClearTrace: vi.fn(),
    onJumpToCell: vi.fn(),
    onClose: vi.fn(),
  };

  render(
    <I18nProvider>
      <div tabIndex={0} data-testid="grid-focus-target" ref={returnFocusRef} />
      <FormulaAuditPanel
        selectedCell={SELECTED_CELL}
        activeTrace={TRACE}
        traceMode="both"
        workbookErrors={ERRORS}
        returnFocusRef={returnFocusRef}
        {...handlers}
        {...overrides}
      />
    </I18nProvider>
  );

  return { returnFocusRef, ...handlers };
}

describe('FormulaAuditPanel and overlay', () => {
  it('renders selected cell breakdown, precedent/dependent chips, and cross-sheet jumps', () => {
    const { onJumpToCell } = renderPanel();

    expect(screen.getByText('=SUM(A1:A2)+Inputs!B1')).toBeTruthy();
    expect(screen.getByText('150')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Jump to Summary!A1:A2' }));
    expect(onJumpToCell).toHaveBeenCalledWith(0, 0, 0);

    fireEvent.click(screen.getByRole('button', { name: 'Jump to Inputs!B1' }));
    expect(onJumpToCell).toHaveBeenCalledWith(1, 0, 1);

    fireEvent.click(screen.getByRole('button', { name: 'Jump to Report!A5' }));
    expect(onJumpToCell).toHaveBeenCalledWith(2, 4, 0);
  });

  it('renders non-color-only error diagnostic badges with explanation and quick jump', () => {
    const { onJumpToCell } = renderPanel();

    const badge = document.querySelector('[data-error-code="#DIV/0!"]');
    expect(badge).toBeTruthy();
    expect(badge?.textContent).toContain('⊘');
    expect(badge?.textContent).toContain('#DIV/0!');
    expect(screen.getByText(/divides by zero/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Jump to Inputs!B4' }));
    expect(onJumpToCell).toHaveBeenCalledWith(1, 3, 1);
  });

  it('supports Escape and Close button with focus restoration to returnFocusRef', () => {
    const { returnFocusRef, onClose } = renderPanel();

    const closeBtn = screen.getByRole('button', { name: 'Close Formula Audit' });
    closeBtn.focus();
    fireEvent.keyDown(closeBtn, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(returnFocusRef.current);

    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(returnFocusRef.current);
  });

  it('supports ArrowDown/ArrowUp keyboard navigation across clickable diagnostic chips', () => {
    renderPanel();
    const rangeChip = screen.getByRole('button', { name: 'Jump to Summary!A1:A2' });
    const precChip = screen.getByRole('button', { name: 'Jump to Inputs!B1' });

    rangeChip.focus();
    fireEvent.keyDown(rangeChip, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(precChip);

    fireEvent.keyDown(precChip, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(rangeChip);
  });

  it('renders GridCell overlay classes and non-color-only indicator badges', () => {
    const editorRef = createRef<HTMLInputElement>();
    const noop = () => {};
    render(
      <I18nProvider>
        <table>
          <tbody>
            <tr>
              <GridCell
                row={0}
                col={0}
                isActive={false}
                isEditing={false}
                inRange={false}
                auditRole="precedent"
                evalVal={42}
                editBuffer=""
                editorRef={editorRef}
                onMouseDown={noop}
                onMouseEnter={noop}
                onDoubleClick={noop}
                onChangeEditBuffer={noop}
                onEditorKeyDown={noop}
                onCommitEdit={noop}
              />
              <GridCell
                row={0}
                col={1}
                isActive={true}
                isEditing={false}
                inRange={true}
                auditRole="origin"
                evalVal={42}
                editBuffer=""
                editorRef={editorRef}
                onMouseDown={noop}
                onMouseEnter={noop}
                onDoubleClick={noop}
                onChangeEditBuffer={noop}
                onEditorKeyDown={noop}
                onCommitEdit={noop}
              />
            </tr>
          </tbody>
        </table>
      </I18nProvider>
    );

    const precCell = document.querySelector('td[data-row="0"][data-col="0"]');
    const originCell = document.querySelector('td[data-row="0"][data-col="1"]');
    expect(precCell?.className).toContain('is-audit-precedent');
    expect(precCell?.querySelector('[data-audit-role="precedent"]')?.textContent).toBe('↙');
    expect(originCell?.className).toContain('is-audit-origin');
    expect(originCell?.querySelector('[data-audit-role="origin"]')?.textContent).toBe('◉');
  });

  it('enforces >=44px touch targets on mobile/coarse pointers in formulaAudit.css', () => {
    const formulaAuditCss = fs.readFileSync(
      path.resolve(__dirname, '../styles/formulaAudit.css'),
      'utf8'
    );
    expect(formulaAuditCss).toMatch(/@media \(max-width: 640px\), \(pointer: coarse\)/);
    expect(formulaAuditCss).toContain('min-width: 44px;');
    expect(formulaAuditCss).toContain('min-height: 44px;');
    expect(formulaAuditCss).toContain('.og-audit-close');
  });

  it('useFormulaAudit traces precedents/dependents, resolves auditRoleAt, and jumps across sheets', () => {
    const engine = new WorkbookEngine('en');
    engine.loadSheets([
      { name: 'Inputs', data: [[10], [20]] },
      { name: 'Summary', data: [['=Inputs!A1+Inputs!A2', '=A1*2']] },
    ]);
    const select = vi.fn();
    const setActiveSheetIndex = vi.fn();
    const syncFormulaBar = vi.fn();

    const { result } = renderHook(() =>
      useFormulaAudit({
        engine,
        activeSheetIndex: 1,
        activeCell: { row: 0, col: 0 },
        version: 0,
        locale: 'en',
        select,
        setActiveSheetIndex,
        syncFormulaBar,
      })
    );

    expect(result.current.auditOpen).toBe(false);
    expect(result.current.auditRoleAt(0, 0)).toBeUndefined();

    act(() => {
      result.current.tracePrecedents();
    });
    expect(result.current.auditOpen).toBe(true);
    expect(result.current.auditRoleAt(0, 0)).toBe('origin');
    expect(result.current.auditRoleAt(0, 1)).toBeUndefined();

    act(() => {
      result.current.traceBoth();
    });
    expect(result.current.auditRoleAt(0, 1)).toBe('dependent');

    act(() => {
      result.current.jumpToAuditCell(0, 1, 0);
    });
    expect(setActiveSheetIndex).toHaveBeenCalledWith(0);
    expect(select).toHaveBeenCalledWith({ row: 1, col: 0 });
    expect(syncFormulaBar).toHaveBeenCalledWith(0, { row: 1, col: 0 });

    act(() => {
      result.current.clearTrace();
    });
    expect(result.current.activeTrace).toBeNull();
  });
});
