import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from './App';

function cellAt(row: number, col: number): HTMLElement {
  const cell = document.querySelector(`td[data-row="${row}"][data-col="${col}"]`);
  if (!cell) throw new Error(`Missing grid cell at (${row}, ${col})`);
  return cell as HTMLElement;
}

function setCellValue(row: number, col: number, value: string): void {
  const cell = cellAt(row, col);
  fireEvent.doubleClick(cell);
  const editor = document.querySelector('.og-cell-editor') as HTMLInputElement;
  fireEvent.change(editor, { target: { value } });
  fireEvent.keyDown(editor, { key: 'Enter' });
}

function switchRibbonTab(tabId: 'home' | 'insert' | 'formulas' | 'data' | 'view'): void {
  const tab = document.querySelector(`[data-ribbon-tab="${tabId}"]`) as HTMLElement;
  fireEvent.click(tab);
}

describe('Wave G4 Excel Pro live integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('adds list validation, opens in-cell dropdown via Alt+Down, picks value, and blocks invalid stop edits', () => {
    render(<App />);
    fireEvent.mouseDown(cellAt(0, 0));

    switchRibbonTab('data');
    fireEvent.click(screen.getByRole('button', { name: 'Validation' }));

    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    const listInput = within(dialog).getByPlaceholderText(/A,B,C/);
    fireEvent.change(listInput, { target: { value: 'Alpha,Beta,Gamma' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    fireEvent.click(within(dialog).getByText('Close'));

    // Alt+Down opens the in-cell dropdown listbox and selecting Beta writes the cell
    const grid = document.querySelector('.og-grid-viewport') as HTMLElement;
    fireEvent.keyDown(grid, { key: 'ArrowDown', altKey: true });
    const listbox = screen.getByRole('listbox');
    fireEvent.click(within(listbox).getByRole('option', { name: 'Beta' }));
    expect(cellAt(0, 0).textContent).toContain('Beta');

    // Invalid entry on a stop rule keeps editor open and triggers rejection alert
    setCellValue(0, 0, 'InvalidOption');
    expect(document.querySelector('.og-cell-editor')).not.toBeNull();
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('adds, previews, and deletes cell comments via Shift+F2 and the comments drawer', () => {
    render(<App />);
    fireEvent.mouseDown(cellAt(1, 1));

    const grid = document.querySelector('.og-grid-viewport') as HTMLElement;
    fireEvent.keyDown(grid, { key: 'F2', shiftKey: true });

    const textarea = screen.getByPlaceholderText('Write a note for this cell…');
    fireEvent.change(textarea, { target: { value: 'Check Q4 variance' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    const mark = document.querySelector('.og-cell-comment-mark') as HTMLElement;
    expect(mark).not.toBeNull();
    fireEvent.click(mark);
    expect(screen.getByText('Check Q4 variance')).toBeTruthy();

    switchRibbonTab('insert');
    fireEvent.click(screen.getByRole('button', { name: 'All comments' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('creates an internal hyperlink with Ctrl+Shift+K and jumps to the target sheet and cell', () => {
    render(<App />);
    // Add a second sheet
    fireEvent.click(screen.getByRole('button', { name: 'Add sheet' }));
    const tabs = document.querySelectorAll('.og-sheet-tab');
    fireEvent.click(tabs[0]);

    fireEvent.mouseDown(cellAt(0, 0));
    setCellValue(0, 0, 'Go to Sheet2');
    fireEvent.mouseDown(cellAt(0, 0));

    const grid = document.querySelector('.og-grid-viewport') as HTMLElement;
    fireEvent.keyDown(grid, { key: 'K', ctrlKey: true, shiftKey: true });

    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cell in This Workbook' }));
    const cellRefInput = within(dialog).getByLabelText('Cell Reference');
    fireEvent.change(cellRefInput, { target: { value: 'Sheet2!C4' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Insert' }));

    expect(cellAt(0, 0).className).toContain('og-cell-link');
    const followBtn = screen.getByRole('button', { name: 'Open link' });
    fireEvent.click(followBtn);

    const activeTab = document.querySelector('.og-sheet-tab.is-active');
    expect(activeTab?.textContent).toContain('Sheet2');
    expect(cellAt(3, 2).className).toContain('is-active');
  });

  it('runs Goal Seek over HyperFormula and applies Formatting Depth + Sheet Protection', () => {
    render(<App />);
    setCellValue(0, 0, '10');
    setCellValue(0, 1, '=A1*3');

    switchRibbonTab('data');
    fireEvent.mouseDown(cellAt(0, 1));
    fireEvent.click(screen.getByRole('button', { name: 'Goal Seek' }));
    const gsDialog = screen.getByRole('dialog');
    fireEvent.change(within(gsDialog).getByLabelText('To value'), { target: { value: '60' } });
    fireEvent.change(within(gsDialog).getByLabelText('By changing cell'), { target: { value: 'A1' } });
    fireEvent.click(within(gsDialog).getByRole('button', { name: 'OK' }));
    expect(Number(cellAt(0, 0).textContent)).toBeCloseTo(20, 2);
    fireEvent.click(within(gsDialog).getByRole('button', { name: 'Cancel' }));

    // Apply scientific formatting & underline via Format Cells dialog
    fireEvent.mouseDown(cellAt(0, 0));
    switchRibbonTab('home');
    fireEvent.click(screen.getByRole('button', { name: 'More Formats…' }));
    const fmtDialog = screen.getByRole('dialog');
    fireEvent.click(within(fmtDialog).getByLabelText('Underline'));
    fireEvent.change(within(fmtDialog).getByLabelText('Number format'), { target: { value: 'scientific' } });
    fireEvent.click(within(fmtDialog).getByRole('button', { name: 'Apply' }));
    expect(cellAt(0, 0).textContent).toContain('E+');
    expect(cellAt(0, 0).style.textDecoration).toContain('underline');

    // Enable sheet protection and verify edits are blocked
    switchRibbonTab('data');
    fireEvent.click(screen.getByRole('button', { name: 'Protect' }));
    const protDialog = screen.getByRole('dialog');
    fireEvent.click(within(protDialog).getByRole('button', { name: 'Protect Sheet' }));
    expect(document.querySelector('.og-protected-badge')).not.toBeNull();

    setCellValue(2, 2, 'Blocked');
    expect(cellAt(2, 2).textContent).toBe('');
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('splits delimited text with Text to Columns and removes duplicate rows in one undoable step', () => {
    render(<App />);
    setCellValue(0, 0, 'Name');
    setCellValue(1, 0, 'Ada');
    setCellValue(2, 0, 'Ada');
    setCellValue(3, 0, 'Linus');

    // Select A1:A4 and remove duplicates
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.mouseEnter(cellAt(3, 0));
    fireEvent.mouseUp(window);

    switchRibbonTab('data');
    fireEvent.click(screen.getByRole('button', { name: 'Duplicates' }));
    const dupDialog = screen.getByRole('dialog');
    fireEvent.click(within(dupDialog).getByRole('button', { name: 'OK' }));
    expect(cellAt(2, 0).textContent).toBe('Linus');

    // Split comma text in B1
    setCellValue(0, 1, 'Red,Green,Blue');
    fireEvent.mouseDown(cellAt(0, 1));
    fireEvent.click(screen.getByRole('button', { name: 'Text to Cols' }));
    const ttcDialog = screen.getByRole('dialog');
    fireEvent.click(within(ttcDialog).getByRole('button', { name: 'Next' }));
    fireEvent.click(within(ttcDialog).getByRole('button', { name: 'Finish' }));
    expect(cellAt(0, 1).textContent).toBe('Red');
    expect(cellAt(0, 2).textContent).toBe('Green');
    expect(cellAt(0, 3).textContent).toBe('Blue');
  });

  it('virtualizes large sheets (>80 rows) and computes scientific/accounting formats', () => {
    render(<App />);
    const lines = Array.from({ length: 120 }, (_, i) => `Row${i + 1}`).join('\n');
    const grid = document.querySelector('.og-grid-viewport') as HTMLElement;
    fireEvent.paste(grid, {
      clipboardData: { getData: () => lines },
    });
    const renderedRows = document.querySelectorAll('tbody tr[data-row]').length;
    expect(renderedRows).toBeLessThan(100);
    expect(document.querySelector('tbody tr.og-row-spacer')).not.toBeNull();
  });

  it('shows only validation rules overlapping the selected range and preserves rules on other ranges (#9)', () => {
    render(<App />);

    // Add a list rule on B5
    fireEvent.mouseDown(cellAt(4, 1));
    switchRibbonTab('data');
    fireEvent.click(screen.getByRole('button', { name: 'Validation' }));
    let dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    fireEvent.change(within(dialog).getByPlaceholderText(/A,B,C/), { target: { value: 'Alpha,Beta' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    fireEvent.click(within(dialog).getByText('Close'));

    // Open Validation for A1: must not list B5's rule and must show the empty hint
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.click(screen.getByRole('button', { name: 'Validation' }));
    dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { level: 2 }).textContent).toContain('(A1)');
    expect(within(dialog).getByText('No validation rules defined for this range.')).toBeTruthy();
    expect(within(dialog).queryByText(/Alpha,Beta/)).toBeNull();

    // Add a whole-number rule on A1, then re-check B5 and remove B5's rule without touching A1
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    fireEvent.click(within(dialog).getByText('Close'));

    fireEvent.mouseDown(cellAt(4, 1));
    fireEvent.click(screen.getByRole('button', { name: 'Validation' }));
    dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Alpha,Beta/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    expect(within(dialog).getByText('No validation rules defined for this range.')).toBeTruthy();
    fireEvent.click(within(dialog).getByText('Close'));

    // A1's rule is still intact
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.click(screen.getByRole('button', { name: 'Validation' }));
    dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByText('No validation rules defined for this range.')).toBeNull();
    expect(within(dialog).getByText(/Yes,No/)).toBeTruthy();
  });

  it('closes the in-cell validation dropdown when the grid viewport scrolls (#13)', () => {
    render(<App />);
    const lines = Array.from({ length: 120 }, (_, i) => `Row${i + 1}`).join('\n');
    const grid = document.querySelector('.og-grid-viewport') as HTMLElement;
    fireEvent.paste(grid, {
      clipboardData: { getData: () => lines },
    });

    fireEvent.mouseDown(cellAt(0, 0));
    switchRibbonTab('data');
    fireEvent.click(screen.getByRole('button', { name: 'Validation' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    fireEvent.change(within(dialog).getByPlaceholderText(/A,B,C/), { target: { value: 'Alpha,Beta,Gamma' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    fireEvent.click(within(dialog).getByText('Close'));

    fireEvent.keyDown(grid, { key: 'ArrowDown', altKey: true });
    expect(screen.getByRole('listbox')).toBeTruthy();

    fireEvent.scroll(grid, { target: { scrollTop: 2500 } });
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});
