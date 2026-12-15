import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from './App';

/** The body cell at a row and column, counted from A1. */
function cellAt(row: number, col: number): HTMLElement {
  const rows = document.querySelectorAll('tbody tr');
  const cell = rows[row]?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
  return cell as HTMLElement;
}

const viewport = () => document.querySelector('.og-grid-viewport') as HTMLElement;
const formulaBar = () => document.querySelector('.og-formula-input') as HTMLInputElement;
const paletteButton = () => screen.getByRole('button', { name: 'Open command palette' });

function toolbarButton(label: string): HTMLElement {
  const findBtn = () =>
    [...document.querySelectorAll('.og-toolbar button')].find(
      (element) => element.getAttribute('aria-label') === label
    );
  let button = findBtn();
  if (!button) {
    const dataTab = document.querySelector('[data-ribbon-tab="data"]') as HTMLElement | null;
    if (dataTab) fireEvent.click(dataTab);
    button = findBtn();
  }
  if (!button) throw new Error(`no toolbar button ${label}`);
  return button as HTMLElement;
}

function editCell(row: number, col: number, text: string) {
  fireEvent.doubleClick(cellAt(row, col));
  const input = document.querySelector('.og-cell-editor') as HTMLInputElement;
  fireEvent.change(input, { target: { value: text } });
  fireEvent.keyDown(input, { key: 'Enter' });
}

/** The palette by its class, which does not change with the language of the interface. */
const palette = () => document.querySelector('.og-command-palette') as HTMLElement;

/** Types a query into the open palette and returns the names it lists. */
function listedFor(query: string) {
  fireEvent.change(palette().querySelector('.og-command-input') as HTMLInputElement, {
    target: { value: query },
  });
  return within(palette())
    .getAllByRole('option')
    .map((option) => option.querySelector('.og-command-label')?.textContent);
}

/** Runs the command on top of the open palette for a query. */
function runTopCommand(query: string) {
  listedFor(query);
  fireEvent.keyDown(palette().querySelector('.og-command-input') as HTMLElement, { key: 'Enter' });
}

/** Opens the palette with the keyboard and runs the command on top for a query. */
function runCommand(query: string) {
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  runTopCommand(query);
}

describe('the copy, the cut and the paste of the command palette', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('opengrid:locale', 'en');
  });

  it('lists the three beside the paste special, after the exports', () => {
    render(<App />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const every = listedFor('');
    expect(every.slice(1, 4)).toEqual([
      'Export Workbook as Excel (.xlsx)',
      'Export Workbook as OpenDocument (.ods)',
      'Export Active Sheet as CSV (.csv)',
    ]);
    expect(every).toContain('Copy');
    expect(every).toContain('Cut');
    expect(listedFor('paste')).toEqual([
      'Paste',
      'Paste Special (values only, formatting only, transposed)',
    ]);
  });

  it('pastes the copy from the palette, and the formula moves with its cell', () => {
    render(<App />);
    editCell(12, 0, '5');
    editCell(12, 1, '=A13*2');
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.mouseDown(cellAt(12, 1), { shiftKey: true });
    fireEvent.keyDown(viewport(), { key: 'c', ctrlKey: true });

    fireEvent.mouseDown(cellAt(14, 0));
    runCommand('paste');

    expect(cellAt(14, 0).textContent).toContain('5');
    expect(cellAt(14, 1).textContent).toContain('10');
    fireEvent.mouseDown(cellAt(14, 1));
    expect(formulaBar().value).toBe('=A15*2');
  });

  it('cuts from the palette, and the cells move when the paste lands', () => {
    render(<App />);
    editCell(12, 0, '5');
    fireEvent.mouseDown(cellAt(12, 0));
    runCommand('copy');

    fireEvent.mouseDown(cellAt(14, 2));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(cellAt(14, 2).textContent).toContain('5');

    // The cut marks its source and waits: the cells stay until the paste moves them.
    runCommand('cut');
    expect(cellAt(14, 2).textContent).toContain('5');

    // The paste over a cut moves: the landing holds the cells, the source is gone.
    fireEvent.mouseDown(cellAt(16, 2));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(cellAt(16, 2).textContent).toContain('5');
    expect(cellAt(14, 2).textContent).toBe('');
  });

  it('gives the keys back to the sheet after a command ran, wherever the palette was opened from', () => {
    render(<App />);
    editCell(12, 0, '5');
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.keyDown(viewport(), { key: 'c', ctrlKey: true });
    fireEvent.mouseDown(cellAt(14, 0));

    // The button of the top bar had the focus when the palette opened.
    paletteButton().focus();
    fireEvent.click(paletteButton());
    runTopCommand('paste');

    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
    expect(document.activeElement).toBe(viewport());
    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true });
    expect(cellAt(14, 0).textContent).toBe('');
  });

  it('gives the keys back where they were when the palette is only closed', () => {
    render(<App />);
    paletteButton().focus();
    fireEvent.click(paletteButton());

    fireEvent.keyDown(screen.getByLabelText('Search commands'), { key: 'Escape' });

    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
    expect(document.activeElement).toBe(paletteButton());
  });

function renderSampleApp() {
  render(<App />);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

  it('pastes the rows a filter leaves shown, and leaves the hidden one out', () => {
    renderSampleApp();
    // The filter unticks "Over" and hides the hardware row.
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));
    fireEvent.click(document.querySelectorAll('.og-filter-button')[5]);
    fireEvent.click(document.querySelectorAll('.og-filter-menu-list input')[2]);

    // The copy takes the table from its head to its total row.
    fireEvent.mouseDown(cellAt(1, 0));
    fireEvent.mouseDown(cellAt(6, 5), { shiftKey: true });
    runCommand('copy');

    fireEvent.mouseDown(cellAt(9, 0));
    runCommand('paste');

    // Six rows land: the head, the four data rows still shown and the total row —
    // the hardware row the filter hides is not among them.
    expect(cellAt(9, 0).textContent).toContain('Category');
    expect(cellAt(10, 0).textContent).toContain('Infrastructure');
    expect(cellAt(11, 0).textContent).toContain('Software');
    expect(cellAt(12, 0).textContent).toContain('Security');
    expect(cellAt(13, 0).textContent).toContain('Documentation');
    expect(cellAt(14, 0).textContent).toContain('Total Operating Spend');
    // The formula of the pasted variance moves with its cell, as on any paste.
    fireEvent.mouseDown(cellAt(10, 3));
    expect(formulaBar().value).toBe('=B12-C12');
  });

  it('names the three in German', () => {
    window.localStorage.setItem('opengrid:locale', 'de');
    render(<App />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(listedFor('schneiden')).toEqual(['Ausschneiden']);
    // The plain paste is named before the paste special, in German as in English.
    expect(listedFor('einfügen').slice(0, 2)).toEqual([
      'Einfügen',
      'Einfügen speziell (nur Werte, nur Formatierung, transponiert)',
    ]);
  });

  it('names copy, cut and paste once each in the help, each with its own chord', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Help, keyboard shortcuts and formulas/i }));
    const help = screen.getByRole('dialog', { name: 'OpenGrid Help Center' });
    const chords = within(help)
      .getAllByRole('list')
      .flatMap((list) => [...list.querySelectorAll('.og-kbd')].map((kbd) => kbd.textContent));

    // The rows of the grid leave the three to the registry, which knows the chords.
    expect(chords.filter((chord) => chord === 'Ctrl+C')).toHaveLength(1);
    expect(chords.filter((chord) => chord === 'Ctrl+X')).toHaveLength(1);
    expect(chords.filter((chord) => chord === 'Ctrl+V')).toHaveLength(1);
    expect(chords).not.toContain('Ctrl+C / X / V');
  });
});
