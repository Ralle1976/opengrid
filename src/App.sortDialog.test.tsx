import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from './App';

/**
 * The app opens the sample ledger: a title row, a row of headers, five rows of data and a
 * total - the block the dialog starts from.
 */

const AS_IT_STANDS = [
  'Infrastructure & Hosting',
  'Software Licenses',
  'Hardware & Lab Gear',
  'Security Audits',
  'Documentation & QA',
];

/** The body cell at a row and column, counted from A1. */
function cellAt(row: number, col: number): HTMLElement {
  const rows = document.querySelectorAll('tbody tr');
  const cell = rows[row]?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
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
const notice = (): string => document.querySelector('.og-notice-text')?.textContent ?? '';
const dialog = (): HTMLElement | null => document.querySelector('.og-sort-panel');
const problem = (): string => dialog()?.querySelector('[role="alert"]')?.textContent ?? '';
const rangeInput = (): HTMLInputElement =>
  dialog()?.querySelector('.og-sort-range') as HTMLInputElement;
const sortButton = (): HTMLButtonElement =>
  dialog()?.querySelector('button[type="submit"]') as HTMLButtonElement;
const level = (label: string): HTMLSelectElement => screen.getByLabelText(label) as HTMLSelectElement;
/** An option of one level; the levels offer the same names, so the level names the list. */
const option = (label: string, name: string): HTMLOptionElement =>
  within(level(label)).getByRole('option', { name }) as HTMLOptionElement;
/** The buttons that open the lists of a filter, one per column of the filtered range. */
const filterButtons = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.og-filter-button')];

function renderSampleApp() {
  render(<App />);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

describe('the sort dialog in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('sorts a selection on its own, as the dialog is given it', () => {
    renderSampleApp();
    selectCells([2, 0], [6, 5]);
    fireEvent.click(toolbarButton('Open the sort dialog'));
    expect(rangeInput().value).toBe('A3:F7');

    fireEvent.click(sortButton());
    expect(dialog()).toBeNull();
    // Sorted by the column of the cursor, the first one; nothing outside the selection moved.
    expect(categories()).toEqual([
      'Documentation & QA',
      'Hardware & Lab Gear',
      'Infrastructure & Hosting',
      'Security Audits',
      'Software Licenses',
    ]);
    expect(cellAt(7, 1).textContent).toBe('$17,150.00');
    // Without a header row the column goes by its letter.
    expect(notice()).toBe('Sorted 5 rows by column A, ascending.');
  });

  it('sorts by a second column where the first one ties', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Open the sort dialog'));
    expect(rangeInput().value).toBe('A1:F8');
    // The row of headers lends the columns their names; the letter comes first.
    expect(option('Column of level 1', 'B – Planned ($)')).toBeTruthy();

    fireEvent.change(level('Column of level 1'), { target: { value: '5' } });
    fireEvent.change(level('Column of level 2'), { target: { value: '1' } });
    fireEvent.change(level('Order of level 2'), { target: { value: 'desc' } });
    fireEvent.click(sortButton());

    // The one row over budget comes last; the four on budget follow their planned spend.
    expect(categories()).toEqual([
      'Infrastructure & Hosting',
      'Security Audits',
      'Software Licenses',
      'Documentation & QA',
      'Hardware & Lab Gear',
    ]);
    expect(dialog()).toBeNull();
  });

  it('offers no column twice', () => {
    renderSampleApp();
    fireEvent.click(toolbarButton('Open the sort dialog'));
    fireEvent.change(level('Column of level 1'), { target: { value: '5' } });

    expect(option('Column of level 2', 'F – Status').disabled).toBe(true);
    // A line without a column ends the sort: the lines below it wait.
    expect(level('Column of level 3').disabled).toBe(true);
    fireEvent.change(level('Column of level 2'), { target: { value: '1' } });
    expect(level('Column of level 3').disabled).toBe(false);
    expect(option('Column of level 3', 'B – Planned ($)').disabled).toBe(true);
    expect(option('Column of level 3', 'F – Status').disabled).toBe(true);
    expect(option('Column of level 3', 'C – Actual ($)').disabled).toBe(false);
    fireEvent.change(level('Column of level 2'), { target: { value: '-1' } });
    expect(level('Column of level 3').disabled).toBe(true);
  });

  it('keeps the dialog open on a range it cannot read, and says why', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 2));
    fireEvent.click(toolbarButton('Open the sort dialog'));

    fireEvent.change(rangeInput(), { target: { value: 'A:F' } });
    expect(problem()).toBe('Enter a range like A2:F8.');
    fireEvent.click(sortButton());
    expect(dialog()).not.toBeNull();

    // With its header switch on, the range holds one data row too few.
    fireEvent.change(rangeInput(), { target: { value: 'A6:F8' } });
    fireEvent.click(sortButton());
    expect(problem()).toBe(
      'The range A6:F8 has fewer than two rows of data between its header row and its total row. Select more rows, or untick "My data has headers" in the sort dialog.'
    );
    expect(categories()).toEqual(AS_IT_STANDS);

    // Without a header row the two rows are data, and the sort goes through.
    fireEvent.click(screen.getByLabelText('My data has headers'));
    fireEvent.click(sortButton());
    expect(dialog()).toBeNull();
    expect(categories()).toEqual([
      'Infrastructure & Hosting',
      'Software Licenses',
      'Hardware & Lab Gear',
      'Documentation & QA',
      'Security Audits',
    ]);
  });

  it('refuses a part of a filtered table, and names the range to take', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));
    fireEvent.click(toolbarButton('Open the sort dialog'));
    expect(rangeInput().value).toBe('A1:F8');

    // The rows the filter shows would no longer stand in one order of their own.
    fireEvent.change(rangeInput(), { target: { value: 'A2:F4' } });
    expect(problem()).toBe(
      'Part of a filtered table cannot be sorted. Nothing was sorted. Select the whole filtered range A1:F8 and sort again.'
    );
    fireEvent.click(sortButton());
    expect(dialog()).not.toBeNull();
    expect(categories()).toEqual(AS_IT_STANDS);
  });

  it('keeps the sort lines while a range is being typed', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 2));
    fireEvent.click(toolbarButton('Open the sort dialog'));
    expect(level('Column of level 1').value).toBe('2');

    // "A2" is one cell on its way to "A2:F8", not a range to sort: the lines wait for the range.
    fireEvent.change(rangeInput(), { target: { value: 'A2' } });
    expect(problem()).toBe('Enter a range with at least two rows.');
    fireEvent.change(rangeInput(), { target: { value: 'A2:F8' } });
    expect(level('Column of level 1').value).toBe('2');
    expect(problem()).toBe('');

    // A range that leaves the column out takes its line with it.
    fireEvent.change(rangeInput(), { target: { value: 'A2:B8' } });
    expect(level('Column of level 1').value).toBe('-1');
    // The line is empty, not a column the list no longer offers: the lines below it wait,
    // and Sort says that a column is missing instead of asking the engine.
    expect(level('Column of level 2').disabled).toBe(true);
    fireEvent.click(sortButton());
    expect(problem()).toBe('Choose a column to sort by.');
  });

  it('gives the focus back to the sheet when the dialog closes', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 2));
    // The pointer was on the button that opened the dialog, as it is in a browser.
    toolbarButton('Open the sort dialog').focus();
    fireEvent.click(toolbarButton('Open the sort dialog'));

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('grid'));

    toolbarButton('Open the sort dialog').focus();
    fireEvent.click(toolbarButton('Open the sort dialog'));
    fireEvent.click(sortButton());
    expect(dialog()).toBeNull();
    // A sort ends in the sheet: the keys go on working there, and not on the button of the dialog.
    expect(categories()).toEqual([
      'Documentation & QA',
      'Software Licenses',
      'Security Audits',
      'Infrastructure & Hosting',
      'Hardware & Lab Gear',
    ]);
    expect(document.activeElement).toBe(screen.getByRole('grid'));
  });

  it('keeps the shortcuts of the page from the sheet while the dialog is open', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 2));
    fireEvent.click(toolbarButton('Open the sort dialog'));

    // The palette would open over the dialog, and the filter would change the sheet under it.
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'l', ctrlKey: true, shiftKey: true });
    expect(screen.queryByLabelText('Search commands')).toBeNull();
    expect(filterButtons().length).toBe(0);
    expect(dialog()).not.toBeNull();

    // Closed, the keys go to the page again.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByLabelText('Search commands')).toBeTruthy();
  });

  it('opens on the cell of the context menu', () => {
    renderSampleApp();
    fireEvent.contextMenu(cellAt(2, 2), { clientX: 160, clientY: 140 });
    const item = screen.getByRole('menuitem', { name: 'Sort…' });
    item.focus();
    fireEvent.click(item);

    expect(rangeInput().value).toBe('A1:F8');
    expect(level('Column of level 1').value).toBe('2');
    expect(option('Column of level 1', 'C – Actual ($)')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(dialog()).toBeNull();
    // The menu that opened the dialog is gone: the focus goes to the sheet.
    expect(document.activeElement).toBe(screen.getByRole('grid'));
  });

  it('opens from the command palette', () => {
    renderSampleApp();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByLabelText('Search commands'), {
      target: { value: 'sort dialog' },
    });
    fireEvent.click(screen.getByText('Open the Sort Dialog (Rows, Columns, Custom Lists)'));

    expect(rangeInput().value).toBe('A1:F8');
  });
});
