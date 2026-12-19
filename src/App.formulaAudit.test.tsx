import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { App } from './App';

function loadSampleLedger() {
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

function jumpViaNameBox(ref: string) {
  const nameBox = screen.getByLabelText('Name box: defined name, cell address or range') as HTMLInputElement;
  fireEvent.change(nameBox, { target: { value: ref } });
  fireEvent.keyDown(nameBox, { key: 'Enter' });
}

function commitFormulaBar(value: string) {
  const formulaInput = screen.getByLabelText('Formula or cell value') as HTMLInputElement;
  fireEvent.change(formulaInput, { target: { value } });
  fireEvent.keyDown(formulaInput, { key: 'Enter' });
}

describe('Formula Audit & Multi-Sheet Workbook Search integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('traces cross-sheet precedents via Ribbon Formulas tab, highlights grid cells, and jumps across sheets', () => {
    render(<App />);
    loadSampleLedger();

    // Jump to Summary!B3 (='Operating Ledger'!B8)
    fireEvent.click(screen.getByRole('tab', { name: /Summary/i }));
    jumpViaNameBox('B3');

    // Open Formulas ribbon tab and click Precedents
    fireEvent.click(document.querySelector('[data-ribbon-tab="formulas"]') as HTMLElement);
    fireEvent.click(document.querySelector('[data-ribbon-trace-precedents]') as HTMLElement);

    const panel = screen.getByRole('complementary', { name: 'Formula Audit Panel' });
    expect(panel).toBeTruthy();
    expect(document.querySelector('.og-cell.is-audit-origin')).toBeTruthy();

    // Click cross-sheet precedent chip ('Operating Ledger'!B8) to jump back to Operating Ledger
    const precButton = within(panel).getByRole('button', { name: /Jump to .*B8/i });
    fireEvent.click(precButton);

    const nameBox = screen.getByLabelText('Name box: defined name, cell address or range') as HTMLInputElement;
    expect(nameBox.value).toBe('B8');
    expect(document.querySelector('.og-cell.is-audit-precedent')).toBeTruthy();

    // Clear trace from ribbon removes audit overlays
    fireEvent.click(document.querySelector('[data-ribbon-clear-trace]') as HTMLElement);
    expect(document.querySelector('.og-cell.is-audit-origin')).toBeNull();
    expect(document.querySelector('.og-cell.is-audit-precedent')).toBeNull();
  });

  it('detects formula errors across sheets, jumps to the error cell, and restores focus on Escape', () => {
    render(<App />);
    loadSampleLedger();

    // Introduce #DIV/0! on Summary!C6
    fireEvent.click(screen.getByRole('tab', { name: /Summary/i }));
    jumpViaNameBox('C6');
    commitFormulaBar('=1/0');

    // Switch back to Operating Ledger so error jump must switch sheets
    fireEvent.click(screen.getByRole('tab', { name: /Operating Ledger/i }));
    fireEvent.click(document.querySelector('[data-ribbon-tab="formulas"]') as HTMLElement);

    const auditBtn = document.querySelector('[data-ribbon-formula-audit]') as HTMLElement;
    expect(auditBtn.textContent).toContain('1');
    fireEvent.click(auditBtn);

    const panel = screen.getByRole('complementary', { name: 'Formula Audit Panel' });
    expect(within(panel).getByText('#DIV/0!')).toBeTruthy();
    expect(within(panel).getByText(/divides by zero/i)).toBeTruthy();

    fireEvent.click(within(panel).getByRole('button', { name: /Jump to Summary!C6/i }));
    const nameBox = screen.getByLabelText('Name box: defined name, cell address or range') as HTMLInputElement;
    expect(nameBox.value).toBe('C6');

    // Escape inside the panel closes it and returns focus to the grid
    fireEvent.keyDown(panel, { key: 'Escape' });
    expect(screen.queryByRole('complementary', { name: 'Formula Audit Panel' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('grid'));
  });

  it('searches across sheets for formulas, values, and defined names via Ctrl+Shift+F and Ctrl+F', () => {
    render(<App />);
    loadSampleLedger();

    // Define a workbook name on Summary!B3 (TotalPlanned)
    fireEvent.click(screen.getByRole('tab', { name: /Summary/i }));
    jumpViaNameBox('B3');
    fireEvent.click(document.querySelector('[data-ribbon-tab="formulas"]') as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Define a name…' }));
    const nameInput = screen.getByLabelText('Name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'TotalPlanned' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    // Return to Sheet 0 and open workbook-wide search via Ctrl+Shift+F
    fireEvent.click(screen.getByRole('tab', { name: /Operating Ledger/i }));
    fireEvent.keyDown(window, { key: 'f', ctrlKey: true, shiftKey: true });

    const findInput = screen.getByLabelText('Find in workbook');
    expect(findInput).toBeTruthy();

    // Search for a defined name across sheets
    fireEvent.change(findInput, { target: { value: 'TotalPlanned' } });
    expect(screen.getByText('1 / 1')).toBeTruthy();
    expect(document.querySelector('[data-match-kind="name"]')?.textContent).toBe('Name');
    expect(document.querySelector('.og-find-match-loc')?.textContent).toBe('Summary!B3');
    const nameBox = screen.getByLabelText('Name box: defined name, cell address or range') as HTMLInputElement;
    expect(nameBox.value).toBe('TotalPlanned');

    // Search for a cross-sheet formula expression
    fireEvent.change(findInput, { target: { value: 'AVERAGE(' } });
    expect(screen.getByText('1 / 2')).toBeTruthy();
    expect(document.querySelector('[data-match-kind="formula"]')?.textContent).toBe('Formula');

    // Toggle fx off -> formula-only query yields 0 matches
    fireEvent.click(document.querySelector('[data-find-formulas]') as HTMLElement);
    expect(screen.getByText('0 matches')).toBeTruthy();
  });

  it('renders Formula Audit and Workbook Search in German locale and finds localized SUMME formulas', () => {
    render(<App />);
    loadSampleLedger();

    // Switch language to Deutsch via TopBar language menu
    fireEvent.click(screen.getByRole('button', { name: /Language/i }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Deutsch' }));

    fireEvent.click(document.querySelector('[data-ribbon-tab="formulas"]') as HTMLElement);
    expect(screen.getByText('Formelüberwachung')).toBeTruthy();

    fireEvent.click(document.querySelector('[data-ribbon-formula-audit]') as HTMLElement);
    const panel = screen.getByRole('complementary', { name: 'Formelüberwachung' });
    expect(within(panel).getByText(/Keine Formelfehler/)).toBeTruthy();

    // Open workbook search and match German localized formula SUMME
    fireEvent.keyDown(window, { key: 'f', ctrlKey: true, shiftKey: true });
    const findInput = screen.getByLabelText('In Arbeitsmappe suchen');
    fireEvent.change(findInput, { target: { value: 'SUMME(' } });
    expect(screen.getByText('1 / 2')).toBeTruthy();
    expect(document.querySelector('[data-match-kind="formula"]')?.textContent).toBe('Formel');
  });
});
