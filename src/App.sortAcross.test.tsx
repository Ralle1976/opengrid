import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from './App';

/**
 * The ways of sorting the dialog took next: from left to right by a row, by the case of the
 * letters, and by a list. The app opens the sample ledger: a title row, a row of headers,
 * five rows of data and a total.
 */

const AS_IT_STANDS = [
  'Infrastructure & Hosting',
  'Software Licenses',
  'Hardware & Lab Gear',
  'Security Audits',
  'Documentation & QA',
];
const COLUMN_OF_NAMES = ['Q4 Operating Ledger', 'Category', ...AS_IT_STANDS, 'Total Operating Spend'];

/** The body cell at a row and column, counted from A1. */
function cellAt(row: number, col: number): HTMLElement {
  const rows = document.querySelectorAll('tbody tr');
  const cell = rows[row]?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
  return cell as HTMLElement;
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

function editCell(row: number, col: number, text: string) {
  fireEvent.doubleClick(cellAt(row, col));
  const input = document.querySelector('.og-cell-editor') as HTMLInputElement;
  fireEvent.change(input, { target: { value: text } });
  fireEvent.keyDown(input, { key: 'Enter' });
}

const notice = (): string => document.querySelector('.og-notice-text')?.textContent ?? '';
const dialog = (): HTMLElement | null => document.querySelector('.og-sort-panel');
const rangeInput = (): HTMLInputElement => dialog()?.querySelector('.og-sort-range') as HTMLInputElement;
const sortButton = (): HTMLButtonElement =>
  dialog()?.querySelector('button[type="submit"]') as HTMLButtonElement;
const problem = (): string => dialog()?.querySelector('[role="alert"]')?.textContent ?? '';
const categories = (): string[] => [0, 1, 2, 3, 4, 5, 6, 7].map((row) => cellAt(row, 0).textContent ?? '');
/** What a column shows in the given rows. */
const texts = (col: number, rows: number[]): string[] => rows.map((row) => cellAt(row, col).textContent ?? '');
/** What a row shows in the given columns. */
const rowTexts = (row: number, cols: number[]): string[] => cols.map((col) => cellAt(row, col).textContent ?? '');
const stored = (): unknown => JSON.parse(window.localStorage.getItem('opengrid:sortLists') ?? 'null');

/** A block that reads across: months over their sales, and a row that doubles the sales above. */
function typeMonthBlock(): void {
  const rows: [number, string[]][] = [
    [9, ['Metric', 'Mar', 'Jan', 'Feb']],
    [10, ['Sales', '30', '10', '20']],
    [11, ['Double', '=L11*2', '=M11*2', '=N11*2']],
  ];
  for (const [row, cells] of rows) cells.forEach((text, col) => editCell(row, 10 + col, text));
}

/** Opens the dialog on the block around a cell. */
function openSortDialog(row: number, col: number): void {
  fireEvent.mouseDown(cellAt(row, col));
  fireEvent.click(toolbarButton('Open the sort dialog'));
}

function renderSampleApp() {
  render(<App />);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

describe('the other ways of sorting in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('opengrid:locale', 'en');
  });

  // Rendering the whole app and typing a block of cells outlasts the 20s the rest of the
  // suite keeps, when every file of the suite runs beside it; alone it needs a second.
  it('sorts the columns of a block from left to right, by the row of the cell', { timeout: 45000 }, () => {
    render(<App />);
    typeMonthBlock();
    expect(rowTexts(11, [11, 12, 13])).toEqual(['60', '20', '40']);

    openSortDialog(10, 10);
    expect(rangeInput().value).toBe('K10:N12');
    fireEvent.click(screen.getByRole('radio', { name: 'Sort left to right' }));
    // The places are rows now, named by the column of names; the first one is the row of the cell.
    const row = screen.getByLabelText('Row of level 1') as HTMLSelectElement;
    expect(row.value).toBe('10');
    expect(within(row).getByRole('option', { name: '11 – Sales' })).toBeTruthy();

    fireEvent.click(sortButton());
    expect(dialog()).toBeNull();
    expect(notice()).toBe('Sorted 3 columns by Sales, ascending. The header column stayed in place.');
    // The column of names stayed where it is; the months took the order of their sales.
    expect(rowTexts(9, [10, 11, 12, 13])).toEqual(['Metric', 'Jan', 'Feb', 'Mar']);
    expect(rowTexts(10, [11, 12, 13])).toEqual(['10', '20', '30']);
    // The formulas travelled with their columns, and still read the column they stand in.
    expect(rowTexts(11, [11, 12, 13])).toEqual(['20', '40', '60']);
  });

  it('refuses a sort from left to right that would break a formula, before anything moves', () => {
    renderSampleApp();
    openSortDialog(2, 0);
    fireEvent.click(screen.getByRole('radio', { name: 'Sort left to right' }));
    expect(problem()).toBe('');

    // The share of the variance in column E would go to column B: its formula keeps its
    // distance, and the distance to column B leads out of the sheet.
    fireEvent.click(sortButton());
    expect(dialog()).not.toBeNull();
    expect(problem()).toBe(
      'Sorting would break the formula in B3 (=A3/#REF!). Leave its column out of the range and sort again.'
    );
    expect(categories()).toEqual(COLUMN_OF_NAMES);
    expect(rowTexts(1, [1, 2, 3, 4, 5])).toEqual([
      'Planned ($)',
      'Actual ($)',
      'Variance ($)',
      'Variance (%)',
      'Status',
    ]);
  });

  it('tells the upper case from the lower case where that is ticked', () => {
    render(<App />);
    editCell(9, 7, 'b');
    editCell(10, 7, 'A');
    editCell(11, 7, 'a');
    editCell(12, 7, 'B');

    openSortDialog(10, 7);
    expect(rangeInput().value).toBe('H10:H13');
    fireEvent.click(sortButton());
    // Without the switch the case is no order of its own: lines that tie keep their order.
    expect(texts(7, [9, 10, 11, 12])).toEqual(['A', 'a', 'b', 'B']);
    expect(notice()).toBe('Sorted 4 rows by column H, ascending.');

    openSortDialog(9, 7);
    fireEvent.click(screen.getByLabelText('Case sensitive'));
    fireEvent.click(sortButton());
    expect(texts(7, [9, 10, 11, 12])).toEqual(['a', 'A', 'b', 'B']);
    expect(notice()).toBe('Sorted 4 rows by column H, ascending.');
  });

  it('sorts by a list of the user, and keeps the list for the next sort', () => {
    // A list can hold the values of cells, so keeping one needs the user's go-ahead.
    window.localStorage.setItem('opengrid:keepLocalCopy', '1');
    render(<App />);
    editCell(10, 10, 'High');
    editCell(11, 10, 'Low');
    editCell(12, 10, 'Medium');

    openSortDialog(10, 10);
    fireEvent.change(screen.getByLabelText('Order of level 1'), { target: { value: 'list:new' } });
    fireEvent.change(screen.getByLabelText('List entries'), { target: { value: 'Low\nMedium\nHigh' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this list' }));
    fireEvent.click(sortButton());
    expect(texts(10, [10, 11, 12])).toEqual(['Low', 'Medium', 'High']);
    expect(notice()).toBe('Sorted 3 rows by column K, by the list Low, Medium, High.');
    expect(stored()).toEqual([['Low', 'Medium', 'High']]);

    // The next sort finds the list among the orders.
    openSortDialog(10, 10);
    const order = screen.getByLabelText('Order of level 1') as HTMLSelectElement;
    expect(within(order).getByRole('option', { name: 'Low, Medium, High' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  });

  it('sorts by a list of the user made without the go-ahead, and finds it again while the page is open', () => {
    render(<App />);
    editCell(10, 10, 'High');
    editCell(11, 10, 'Low');
    editCell(12, 10, 'Medium');

    // Without the go-ahead the list is not written; the dialog says so, and the sort goes by it.
    openSortDialog(10, 10);
    fireEvent.change(screen.getByLabelText('Order of level 1'), { target: { value: 'list:new' } });
    fireEvent.change(screen.getByLabelText('List entries'), { target: { value: 'Low\nMedium\nHigh' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this list' }));
    expect(dialog()?.textContent).toContain('The browser did not keep the list');
    fireEvent.click(sortButton());
    expect(texts(10, [10, 11, 12])).toEqual(['Low', 'Medium', 'High']);
    expect(notice()).toBe('Sorted 3 rows by column K, by the list Low, Medium, High.');
    expect(stored()).toBeNull();

    // The dialog that opens again on the same page offers the list, and the next sort goes by it.
    editCell(10, 10, 'Medium');
    editCell(11, 10, 'High');
    editCell(12, 10, 'Low');
    openSortDialog(10, 10);
    const order = screen.getByLabelText('Order of level 1') as HTMLSelectElement;
    expect(within(order).getByRole('option', { name: 'Low, Medium, High' })).toBeTruthy();
    fireEvent.change(order, { target: { value: 'list:o0' } });
    fireEvent.click(sortButton());
    expect(texts(10, [10, 11, 12])).toEqual(['Low', 'Medium', 'High']);
    expect(notice()).toBe('Sorted 3 rows by column K, by the list Low, Medium, High.');
    expect(stored()).toBeNull();
  });

  it('sorts by a list that comes with the grid, in the language of the interface', () => {
    render(<App />);
    editCell(10, 11, 'Mar');
    editCell(11, 11, 'Jan');
    editCell(12, 11, 'Feb');

    openSortDialog(10, 11);
    const order = screen.getByLabelText('Order of level 1') as HTMLSelectElement;
    expect(within(order).getByRole('option', { name: 'Jan, Feb, Mar, …' })).toBeTruthy();
    fireEvent.change(order, { target: { value: 'list:b0' } });
    fireEvent.click(sortButton());
    expect(texts(11, [10, 11, 12])).toEqual(['Jan', 'Feb', 'Mar']);
    expect(notice()).toBe('Sorted 3 rows by column L, by the list Jan, Feb, Mar, ….');
  });

  it('refuses a sort from left to right under a filter, and says why', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));
    fireEvent.click(toolbarButton('Open the sort dialog'));
    expect(rangeInput().value).toBe('A1:F8');
    expect(problem()).toBe('');

    // A sort from top to bottom would take the whole filtered range; from left to right it
    // would move the rows the filter hides along with their columns.
    fireEvent.click(screen.getByRole('radio', { name: 'Sort left to right' }));
    expect(problem()).toBe(
      'A sort from left to right moves whole columns, the hidden rows among them. It does not sort a range that touches the filtered range A1:F8. Clear the filter, or sort a block beside it.'
    );
    fireEvent.click(sortButton());
    expect(dialog()).not.toBeNull();
    expect(categories()).toEqual(COLUMN_OF_NAMES);
  });

  it('needs two columns, not two rows, for a sort from left to right', () => {
    render(<App />);
    editCell(10, 10, 'High');
    editCell(11, 10, 'Low');
    openSortDialog(10, 10);
    expect(rangeInput().value).toBe('K11:K12');
    expect(problem()).toBe('');

    fireEvent.click(screen.getByRole('radio', { name: 'Sort left to right' }));
    expect(problem()).toBe('Enter a range with at least two columns.');
    fireEvent.click(sortButton());
    expect(dialog()).not.toBeNull();
    expect(texts(10, [10, 11])).toEqual(['High', 'Low']);
  });
});
