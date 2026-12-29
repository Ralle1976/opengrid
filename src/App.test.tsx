// The workbench as the user opens it: the empty start, the sheets, the keyboard, the
// files, the persistence, and the room a narrow screen leaves the columns.

import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from './App';

function loadSampleLedger() {
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

describe('OpenGrid Workbench UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('starts with a clean empty sheet, A1 cursor, and dismissible starter hint', () => {
    render(<App />);
    expect(screen.getByText('OpenGrid')).toBeTruthy();
    expect(screen.getByDisplayValue('Untitled Workbook')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Sheet1/i })).toBeTruthy();
    const nameBox = screen.getByLabelText('Name box: defined name, cell address or range') as HTMLInputElement;
    expect(nameBox.value).toBe('A1');
    expect(screen.getByTestId('empty-starter-hint')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Hide starter hint' }));
    expect(screen.queryByTestId('empty-starter-hint')).toBeNull();
  });

  it('renders editorial workbench with sample ledger and live telemetry', () => {
    render(<App />);
    loadSampleLedger();
    expect(screen.getByText('OpenGrid')).toBeTruthy();
    expect(screen.getByDisplayValue('Q4 Operating Ledger')).toBeTruthy();
    expect(screen.getByText('Operating Ledger')).toBeTruthy();
    expect(screen.getByText('Summary')).toBeTruthy();
    expect(screen.getByText('$17,150.00')).toBeTruthy();
  });

  it('switches sheets and adds a new sheet', () => {
    render(<App />);
    loadSampleLedger();
    const summaryTab = screen.getByRole('tab', { name: /Summary/i });
    fireEvent.click(summaryTab);
    expect(screen.getByText('Executive Summary (Cross-Sheet)')).toBeTruthy();

    const addBtn = screen.getByRole('button', { name: 'Add sheet' });
    fireEvent.click(addBtn);
    expect(screen.getByRole('tab', { name: /Sheet3/i })).toBeTruthy();
  });

  it('supports keyboard navigation (arrows, Tab, Enter), range selection, telemetry, and copy/paste', () => {
    render(<App />);
    loadSampleLedger();
    const grid = screen.getByRole('grid');
    const nameBox = screen.getByLabelText('Name box: defined name, cell address or range') as HTMLInputElement;

    // Initial active cell is D3
    expect(nameBox.value).toBe('D3');

    // ArrowLeft -> C3, ArrowDown -> C4, Tab -> D4, Enter -> D5
    fireEvent.keyDown(grid, { key: 'ArrowLeft' });
    expect(nameBox.value).toBe('C3');
    fireEvent.keyDown(grid, { key: 'ArrowDown' });
    expect(nameBox.value).toBe('C4');
    fireEvent.keyDown(grid, { key: 'Tab' });
    expect(nameBox.value).toBe('D4');
    fireEvent.keyDown(grid, { key: 'Enter' });
    expect(nameBox.value).toBe('D5');

    // Navigate to B3, select B3:B7 via Shift+ArrowDown
    fireEvent.keyDown(grid, { key: 'Home' }); // A5
    fireEvent.keyDown(grid, { key: 'ArrowUp' }); // A4
    fireEvent.keyDown(grid, { key: 'ArrowUp' }); // A3
    fireEvent.keyDown(grid, { key: 'ArrowRight' }); // B3
    expect(nameBox.value).toBe('B3');

    for (let i = 0; i < 4; i++) {
      fireEvent.keyDown(grid, { key: 'ArrowDown', shiftKey: true });
    }
    expect(nameBox.value).toBe('B3:B7');

    // Verify status bar aggregate telemetry for B3:B7 (4200, 1850, 6500, 3200, 1400)
    const telemetry = screen.getByLabelText('Selection statistics');
    expect(telemetry.textContent).toContain('Count 5');
    expect(telemetry.textContent).toContain('Sum 17,150');
    expect(telemetry.textContent).toContain('Avg 3,430');
    expect(telemetry.textContent).toContain('Min 1,400');
    expect(telemetry.textContent).toContain('Max 6,500');

    // Collapse selection to B3, select B3:B4, copy and paste into G3
    fireEvent.keyDown(grid, { key: 'ArrowDown' }); // B4
    fireEvent.keyDown(grid, { key: 'ArrowUp' }); // B3
    fireEvent.keyDown(grid, { key: 'ArrowDown', shiftKey: true }); // B3:B4
    expect(nameBox.value).toBe('B3:B4');
    fireEvent.keyDown(grid, { key: 'c', ctrlKey: true });

    // Move to G3
    for (let i = 0; i < 5; i++) {
      fireEvent.keyDown(grid, { key: 'ArrowRight' });
    }
    expect(nameBox.value).toBe('G3');
    fireEvent.keyDown(grid, { key: 'v', ctrlKey: true });
    expect(nameBox.value).toBe('G3:G4');
    // A paste inside the grid brings the look of the source with it, the way a
    // spreadsheet does, so the pasted cells wear the currency format of their source.
    expect(screen.getAllByText('$4,200.00').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('$1,850.00').length).toBeGreaterThanOrEqual(2);
  });

  it('adds a chart of the selection to the sheet and keeps it there', () => {
    render(<App />);
    loadSampleLedger();
    const grid = screen.getByRole('grid');
    const nameBox = screen.getByLabelText('Name box: defined name, cell address or range') as HTMLInputElement;

    // Select A2:C7: the head row names the series, the first column the categories.
    fireEvent.keyDown(grid, { key: 'Home' });
    fireEvent.keyDown(grid, { key: 'ArrowUp' });
    expect(nameBox.value).toBe('A2');
    for (let i = 0; i < 5; i++) {
      fireEvent.keyDown(grid, { key: 'ArrowDown', shiftKey: true });
    }
    fireEvent.keyDown(grid, { key: 'ArrowRight', shiftKey: true });
    fireEvent.keyDown(grid, { key: 'ArrowRight', shiftKey: true });
    expect(nameBox.value).toBe('A2:C7');

    // Open the charts of the sheet from the Insert ribbon tab
    fireEvent.click(document.querySelector('[data-ribbon-tab="insert"]') as HTMLElement);
    const chartBtn = screen.getByRole('button', { name: 'Chart' });
    fireEvent.click(chartBtn);
    expect(screen.getByLabelText('Charts of the sheet')).toBeTruthy();

    // A bar chart over the selection, chosen from the list of kinds
    fireEvent.click(screen.getByRole('button', { name: 'Add a chart' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Bar chart' }));
    expect(screen.getByRole('img', { name: 'A2:C7' })).toBeTruthy();

    // The chart belongs to the sheet: it stays while the selection moves on.
    fireEvent.keyDown(grid, { key: 'ArrowDown' });
    expect(nameBox.value).toBe('A3');
    expect(screen.getByRole('img', { name: 'A2:C7' })).toBeTruthy();
  });

  it('supports Find & Replace in the active sheet', () => {
    render(<App />);
    loadSampleLedger();
    fireEvent.click(screen.getByRole('button', { name: /Find/i }));

    const findInput = screen.getByLabelText('Find in sheet');
    fireEvent.change(findInput, { target: { value: 'Security' } });
    expect(screen.getByText('1 / 1')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle replace' }));
    const replaceInput = screen.getByLabelText('Replace with');
    fireEvent.change(replaceInput, { target: { value: 'Compliance' } });
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));

    expect(screen.getByText('Compliance Audits')).toBeTruthy();
  });

  it('exposes .ods, .xlsx, and .csv in the import file picker and export actions', () => {
    const { container } = render(<App />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement | null;
    expect(fileInput).toBeTruthy();
    expect(fileInput?.getAttribute('accept')).toContain('.ods');
    expect(fileInput?.getAttribute('accept')).toContain('.xlsx');
    expect(fileInput?.getAttribute('accept')).toContain('.csv');

    expect(screen.getByRole('button', { name: /\.ods/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Export \.xlsx/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /CSV/i })).toBeTruthy();
  });

  it('persists workbook edits across reload and resets cleanly via Examples & Demos', async () => {
    // Keeping a local copy is the user's choice; the test turns it on for the persistence it checks.
    window.localStorage.setItem('opengrid:keepLocalCopy', '1');
    const first = render(<App />);
    const titleInput = screen.getByLabelText('Workbook title') as HTMLInputElement;
    fireEvent.change(titleInput, { target: { value: 'Persisted Budget 2026' } });

    const addBtn = screen.getByRole('button', { name: 'Add sheet' });
    fireEvent.click(addBtn);

    await waitFor(() => {
      const raw = window.localStorage.getItem('opengrid:workbook:v1');
      expect(raw).toContain('Persisted Budget 2026');
      expect(raw).toContain('Sheet2');
    });

    first.unmount();

    // Simulate reload
    render(<App />);
    expect(screen.getByDisplayValue('Persisted Budget 2026')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Sheet2/i })).toBeTruthy();

    // Reset via Examples & Demos -> Start blank sheet
    fireEvent.click(screen.getByRole('button', { name: /Examples & Demos/i }));
    fireEvent.click(document.querySelector('[data-new-blank]') as HTMLElement);
    expect(screen.getByDisplayValue('Untitled Workbook')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /Sheet2/i })).toBeNull();
  });

  it('does not auto-show onboarding tour on startup, opens it via Help, and supports ribbon tabs & formula bar controls', () => {
    render(<App />);
    expect(document.querySelector('[data-test="onboarding-tour"]')).toBeNull();

    // Open Help -> Start quick tour
    fireEvent.click(screen.getByRole('button', { name: /Keyboard shortcuts and formulas/i }));
    fireEvent.click(document.querySelector('[data-start-tour]') as HTMLElement);
    expect(document.querySelector('[data-test="onboarding-tour"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Skip tour' }));
    expect(document.querySelector('[data-test="onboarding-tour"]')).toBeNull();
    // With the local copy off the tour leaves nothing behind, not even that it was seen.
    expect(window.localStorage.length).toBe(0);

    // Switch Ribbon Tabs: Formulas -> quick SUM, View -> Gridlines toggle
    fireEvent.click(document.querySelector('[data-ribbon-tab="formulas"]') as HTMLElement);
    expect(screen.getByRole('button', { name: 'SUM' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Manage names…' })).toBeTruthy();

    fireEvent.click(document.querySelector('[data-ribbon-tab="view"]') as HTMLElement);
    const gridlinesBtn = screen.getByRole('button', { name: 'Gridlines' });
    expect(gridlinesBtn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(gridlinesBtn);
    expect(document.querySelector('.og-grid-viewport')?.classList.contains('og-hide-gridlines')).toBe(true);
    fireEvent.click(gridlinesBtn);
    expect(document.querySelector('.og-grid-viewport')?.classList.contains('og-hide-gridlines')).toBe(false);

    // Classic Formula Bar Cancel & Commit buttons + Corner Select-All
    const formulaInput = screen.getByLabelText('Formula or cell value') as HTMLInputElement;
    fireEvent.change(formulaInput, { target: { value: '999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Revert formula' }));
    expect(formulaInput.value).not.toBe('999');

    fireEvent.click(screen.getByLabelText('Select all cells'));
    const nameBox = screen.getByLabelText('Name box: defined name, cell address or range') as HTMLInputElement;
    expect(nameBox.value).toMatch(/^A1:[A-Z]+\d+$/);
  });

  it('opens the sample workbook on column A on narrow mobile screens so row labels stay visible', () => {
    const prevWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    try {
      render(<App />);
      loadSampleLedger();
      const nameBox = screen.getByLabelText('Name box: defined name, cell address or range') as HTMLInputElement;
      expect(nameBox.value).toBe('A3');
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: prevWidth, configurable: true });
    }
  });
});
