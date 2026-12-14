import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from './App';

/**
 * The app opens the sample ledger: a title row, a row of headers, five rows of data and a
 * total - the block every sort here starts from.
 */

const AS_IT_STANDS = [
  'Infrastructure & Hosting',
  'Software Licenses',
  'Hardware & Lab Gear',
  'Security Audits',
  'Documentation & QA',
];
const BY_ACTUAL_SPEND = [
  'Documentation & QA',
  'Software Licenses',
  'Security Audits',
  'Infrastructure & Hosting',
  'Hardware & Lab Gear',
];

/** The body cell at a row and column, counted from A1. */
function cellAt(row: number, col: number): HTMLElement {
  const rows = document.querySelectorAll('tbody tr');
  const cell = rows[row]?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
  return cell as HTMLElement;
}

/** The cell of a sheet row - also while a filter leaves out rows in front of it. */
function sheetCell(row: number, col: number): HTMLElement {
  const cell = document.querySelector(`tbody tr[aria-rowindex="${row + 1}"]`)?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no sheet row ${row} col ${col}`);
  return cell as HTMLElement;
}

/** Drags a selection from one cell to another. */
function selectCells(from: [number, number], to: [number, number]): void {
  fireEvent.mouseDown(cellAt(from[0], from[1]));
  fireEvent.mouseEnter(cellAt(to[0], to[1]));
  fireEvent.mouseUp(document.body);
}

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

/** The names in the first column of the five rows of data. */
const categories = (): string[] => [2, 3, 4, 5, 6].map((row) => cellAt(row, 0).textContent ?? '');
/** The names in the first column of the seven rows of the ledger, as they stand on screen. */
const firstColumn = (): (string | null)[] =>
  [...document.querySelectorAll('tbody tr')]
    .slice(0, 7)
    .map((row) => row.querySelectorAll('td')[0]?.textContent ?? null);
const notice = (): string => document.querySelector('.og-notice-text')?.textContent ?? '';
const formulaBar = (): string =>
  (document.querySelector('.og-formula-input') as HTMLInputElement | null)?.value ?? '';
/** The sheet row of the cursor. */
const activeRow = (): number =>
  Number(document.querySelector('td.og-cell.is-active')?.closest('tr')?.getAttribute('aria-rowindex')) - 1;
/** The buttons that open the lists of a filter, one per column of the filtered range. */
const filterButtons = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.og-filter-button')];

function loadSampleLedger() {
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

function renderSampleApp() {
  render(<App />);
  loadSampleLedger();
}

describe('the sort buttons in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  /** Puts the filter on the ledger and turns away the one line that is over budget. */
  function filterOutOver(): void {
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));
    fireEvent.click(filterButtons()[5]);
    fireEvent.click(document.querySelectorAll('.og-filter-menu-list input')[2]);
    fireEvent.keyDown(window, { key: 'Escape' });
  }

  it('sorts the block around the cursor by the column of the cursor', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 2));
    fireEvent.click(toolbarButton('Sort ascending'));

    expect(categories()).toEqual(BY_ACTUAL_SPEND);
    // The title, the row of headers and the total stay where they are.
    expect(cellAt(0, 0).textContent).toBe('Q4 Operating Ledger');
    expect(cellAt(1, 2).textContent).toBe('Actual ($)');
    expect(cellAt(7, 0).textContent).toBe('Total Operating Spend');
    expect(cellAt(7, 1).textContent).toBe('$17,150.00');
    // The formula of a row still reads its own row.
    expect(cellAt(2, 3).textContent).toBe('$120.00');
    expect(notice()).toBe(
      'Sorted 5 rows by Actual ($), ascending. 2 rows at the top stayed in place. The row below the data stayed in place.'
    );
    // Work that went through is a status, not an alarm.
    expect(document.querySelector('.og-notice')?.getAttribute('role')).toBe('status');
  });

  it('says when the rows were already in order, and writes nothing then', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 2));
    fireEvent.click(toolbarButton('Sort ascending'));
    fireEvent.click(toolbarButton('Sort ascending'));
    expect(notice()).toBe('The 5 rows were already sorted by Actual ($), ascending. Nothing was changed.');

    // The one undo takes back the sort that moved the rows, not an empty step.
    fireEvent.keyDown(screen.getByRole('grid'), { key: 'z', ctrlKey: true });
    expect(categories()).toEqual(AS_IT_STANDS);
    // The message spoke of the workbook as it was before the undo.
    expect(document.querySelector('.og-notice')).toBeNull();
  });

  it('ends what was said about the workbook when the sample is loaded again', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 2));
    fireEvent.click(toolbarButton('Sort ascending'));
    expect(notice()).not.toBe('');

    loadSampleLedger();
    expect(categories()).toEqual(AS_IT_STANDS);
    // The message spoke of rows that are no longer there.
    expect(document.querySelector('.og-notice')).toBeNull();
  });

  it('refuses a selection narrower than its block, and leaves the rows alone', () => {
    renderSampleApp();
    selectCells([2, 0], [6, 0]);
    fireEvent.click(toolbarButton('Sort descending'));

    expect(notice()).toBe(
      'Only A3:A7 is selected, not the whole block A1:F8: the cells beside it would not be sorted along. Select A1:F8 and sort again, or use the sort dialog to sort the selection alone.'
    );
    expect(categories()).toEqual(AS_IT_STANDS);
    expect(document.querySelector('.og-notice')?.getAttribute('role')).toBe('alert');
  });

  it('ends a refusal on Escape, and leaves the rows alone', () => {
    renderSampleApp();
    selectCells([2, 0], [6, 0]);
    fireEvent.click(toolbarButton('Sort descending'));
    expect(document.querySelector('.og-notice')).not.toBeNull();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.querySelector('.og-notice')).toBeNull();
    expect(categories()).toEqual(AS_IT_STANDS);
  });

  it('refuses a part of a filtered table, and leaves the rows alone', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));
    selectCells([2, 0], [3, 5]);

    fireEvent.click(toolbarButton('Sort ascending'));
    // The rows the filter shows would no longer stand in one order of their own.
    expect(notice()).toBe(
      'Part of a filtered table cannot be sorted. Nothing was sorted. Select the whole filtered range A1:F8 and sort again.'
    );
    expect(categories()).toEqual(AS_IT_STANDS);
    expect(document.querySelector('.og-notice')?.getAttribute('role')).toBe('alert');
  });

  it('shows in the formula bar the cell the cursor stepped to after a sort hid its row', () => {
    renderSampleApp();
    filterOutOver();

    // The cursor stands on the last line of data, in the column of the status, and sorts
    // upwards: the line that is over budget takes the last place, where the filter hides it.
    fireEvent.mouseDown(sheetCell(6, 5));
    fireEvent.click(toolbarButton('Sort ascending'));

    expect(notice()).toBe(
      'Sorted 5 rows by Status, ascending. 2 rows at the top stayed in place. The row below the data stayed in place.'
    );
    // The four lines on budget keep their order and move up; the line that is over budget
    // takes the last place, where the filter hides it.
    expect(firstColumn()).toEqual([
      'Q4 Operating Ledger',
      'Category',
      'Infrastructure & Hosting',
      'Software Licenses',
      'Security Audits',
      'Documentation & QA',
      'Total Operating Spend',
    ]);
    // The cursor went to the line in view above it, and the formula bar speaks of that line.
    expect(activeRow()).toBe(5);
    expect(formulaBar()).toBe('=IF(C6<=B6,"On Budget","Over")');
  });

  it('says the refusal in the language of the interface', async () => {
    renderSampleApp();
    fireEvent.click(screen.getByRole('button', { name: 'Language: English' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Deutsch' }));
    fireEvent.click(document.querySelector('[data-ribbon-tab="data"]') as HTMLElement);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Aufsteigend sortieren' })).toBeTruthy();
    });
    selectCells([2, 0], [6, 0]);
    fireEvent.click(screen.getByRole('button', { name: 'Aufsteigend sortieren' }));

    expect(notice()).toContain('Nur A3:A7 ist ausgewählt, nicht der ganze Block A1:F8');
  });

  it('sorts the filtered table from the list of a column, and the list steps aside', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));
    fireEvent.click(filterButtons()[4]);
    fireEvent.click(screen.getByRole('button', { name: 'Sort by this column, descending' }));

    // By the variance in percent, the largest first.
    expect(categories()).toEqual([
      'Security Audits',
      'Documentation & QA',
      'Infrastructure & Hosting',
      'Software Licenses',
      'Hardware & Lab Gear',
    ]);
    expect(cellAt(1, 4).textContent).toBe('Variance (%)');
    expect(cellAt(7, 1).textContent).toBe('$17,150.00');
    // The sorted rows are what the list was after: it is gone, and the keys are back on the grid.
    expect(document.querySelector('.og-filter-menu')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('grid'));
  });
});
