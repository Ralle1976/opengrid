// The dialogs of the workbench: the examples, the function guide, the help center with
// its pages, the command palette, and the ribbon under them.

import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from './App';

describe('OpenGrid Workbench dialogs', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('opens Examples & Demo Lab, loads Loan Amortization with live PMT, and resets blank', async () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('empty-starter-hint').querySelector('[data-open-examples-hint]') as HTMLElement);
    const dialog = screen.getByRole('dialog', { name: 'Examples and Demo Workbooks' });
    expect(dialog).toBeTruthy();
    expect(dialog.querySelectorAll('.og-example-card')).toHaveLength(5);

    fireEvent.click(dialog.querySelector('[data-example-id="loan-amortization"]') as HTMLElement);
    expect(screen.queryByRole('dialog', { name: 'Examples and Demo Workbooks' })).toBeNull();
    expect(screen.getByDisplayValue('Loan & Amortization Schedule')).toBeTruthy();
    expect(screen.getAllByText('$2,554.96').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByTestId('empty-starter-hint')).toBeNull();

    // Open again via TopBar button and reset to blank
    fireEvent.click(document.querySelector('[data-examples]') as HTMLElement);
    const dialog2 = screen.getByRole('dialog', { name: 'Examples and Demo Workbooks' });
    fireEvent.click(dialog2.querySelector('[data-new-blank]') as HTMLElement);
    expect(screen.getByDisplayValue('Untitled Workbook')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Sheet1/i })).toBeTruthy();
  });

  it('shows Finance category and full engine function count in FunctionCatalog', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Function guide' }));
    const catalog = screen.getByRole('dialog', { name: 'Function guide' });
    expect(screen.getByTestId('fx-engine-count').textContent).toMatch(/4\d\d functions in engine/);

    fireEvent.click(screen.getByRole('button', { name: 'Finance' }));
    expect(catalog.textContent).toContain('PMT');
    expect(catalog.textContent).toContain('XIRR');
    expect(catalog.textContent).toContain('XNPV');
  });

  it('links the manual and the wiki, and inserts a formula to try from its page', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Help, keyboard shortcuts and formulas/i }));
    const dialog = screen.getByRole('dialog', { name: 'OpenGrid Help Center' });
    const links = [...screen.getByTestId('help-links').querySelectorAll('a')].map((a) => a.getAttribute('href'));
    // The manual lies beside the app and opens in a new tab, so the workbook stays as it is.
    expect(links).toEqual(['/help.html', 'https://github.com/Ralle1976/opengrid/wiki']);
    expect(screen.getByTestId('help-links').querySelector('a')?.target).toBe('_blank');

    fireEvent.click(screen.getByRole('tab', { name: 'Formulas & functions' }));
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Insert' })[0]);
    expect(screen.queryByRole('dialog', { name: 'OpenGrid Help Center' })).toBeNull();
    expect(screen.getByText('377.42467288022')).toBeTruthy();
  });

  it('opens and closes the help center on Escape and toggles Chart via Ctrl+Shift+C', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Keyboard shortcuts and formulas/i }));
    expect(screen.getByRole('dialog', { name: 'OpenGrid Help Center' })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'OpenGrid Help Center' })).toBeNull();

    fireEvent.keyDown(window, { key: 'C', ctrlKey: true, shiftKey: true });
    expect(screen.getByLabelText('Charts of the sheet')).toBeTruthy();
  });

  it('opens Ctrl+K Command Palette, filters, navigates with arrows, executes Add Sheet, and closes on Escape', () => {
    render(<App />);

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeTruthy();

    const searchInput = screen.getByLabelText('Search commands');
    fireEvent.change(searchInput, { target: { value: 'Sheet' } });
    fireEvent.keyDown(searchInput, { key: 'ArrowDown' });
    fireEvent.keyDown(searchInput, { key: 'ArrowUp' });
    fireEvent.change(searchInput, { target: { value: 'Add New Sheet' } });
    fireEvent.keyDown(searchInput, { key: 'Enter' });

    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
    expect(screen.getByRole('tab', { name: /Sheet2/i })).toBeTruthy();

    // Re-open and close with Escape
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeTruthy();
    fireEvent.keyDown(screen.getByLabelText('Search commands'), { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
  });

  it('opens the help center with its header focusing the top close button, and supports ribbon collapse', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Keyboard shortcuts and formulas/i }));
    const dialog = screen.getByRole('dialog', { name: 'OpenGrid Help Center' });
    expect(dialog.querySelector('.og-modal-head')).toBeTruthy();
    expect(dialog.querySelector('.og-modal-body')).toBeTruthy();
    expect(dialog.querySelector('.og-modal-foot')).toBeTruthy();
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close guide');

    fireEvent.click(screen.getByRole('button', { name: 'Close guide' }));
    expect(screen.queryByRole('dialog', { name: 'OpenGrid Help Center' })).toBeNull();

    const collapseBtn = document.querySelector('[data-ribbon-collapse]') as HTMLElement;
    expect(collapseBtn.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(collapseBtn);
    expect(collapseBtn.getAttribute('aria-expanded')).toBe('false');
    expect(document.querySelector('.og-ribbon-strip')).toBeNull();

    fireEvent.click(document.querySelector('[data-ribbon-tab="formulas"]') as HTMLElement);
    expect(collapseBtn.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('.og-ribbon-strip')).toBeTruthy();
  });

  it('suspends global workbook shortcuts while Help Center or Function Guide is open', () => {
    render(<App />);

    // Help Center (F1) suspends Ctrl+F, Ctrl+P, and Ctrl+Alt+H
    fireEvent.keyDown(window, { key: 'F1' });
    expect(screen.getByRole('dialog', { name: 'OpenGrid Help Center' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'f', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'p', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'h', code: 'KeyH', ctrlKey: true, altKey: true });
    expect(screen.queryByRole('region', { name: 'Find and Replace' })).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Print and page setup' })).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'OpenGrid Help Center' })).toBeNull();

    // Function Guide (fx) also suspends global shortcuts and closes on Escape from any child
    fireEvent.click(screen.getByRole('button', { name: 'Function guide' }));
    const catalog = screen.getByRole('dialog', { name: 'Function guide' });
    expect(catalog).toBeTruthy();
    fireEvent.keyDown(window, { key: 'f', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'p', ctrlKey: true });
    expect(screen.queryByRole('region', { name: 'Find and Replace' })).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Print and page setup' })).toBeNull();

    const financeChip = within(catalog).getByRole('button', { name: 'Finance' });
    financeChip.focus();
    fireEvent.keyDown(financeChip, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Function guide' })).toBeNull();
  });

  it('renames the workbook via Command Palette and updates document.title', () => {
    render(<App />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const search = screen.getByLabelText('Search commands');
    fireEvent.change(search, { target: { value: 'Rename Workbook' } });
    fireEvent.keyDown(search, { key: 'Enter' });

    const dialog = screen.getByRole('dialog', { name: 'Rename workbook' });
    const input = within(dialog).getByLabelText('Workbook title') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Q4 Mobile Plan' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(screen.queryByRole('dialog', { name: 'Rename workbook' })).toBeNull();
    expect(screen.getByDisplayValue('Q4 Mobile Plan')).toBeTruthy();
    expect(document.title).toBe('Q4 Mobile Plan — OpenGrid');
  });
});
