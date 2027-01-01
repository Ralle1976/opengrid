import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from './App';
import { discardOwnLists, storeOwnLists } from './core/sortLists';

const SESSION_KEY = 'opengrid:workbook:v1';
const KEEP_KEY = 'opengrid:keepLocalCopy';
const LISTS_KEY = 'opengrid:sortLists';

/**
 * The keys that hold no content and may stay while nothing is kept: the language, and that the
 * first tour was seen. Every other key of the workbench is content, and must be gone.
 */
const PREFERENCE_KEYS = new Set(['opengrid:locale', 'opengrid:tourSeen']);

/** The content keys of the workbench that are still in localStorage; empty when nothing is kept. */
function contentKeysLeft(): string[] {
  const left: string[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (key?.startsWith('opengrid:') && !PREFERENCE_KEYS.has(key)) left.push(key);
  }
  return left;
}

const storedWorkbook = () => JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? 'null');

const seedLegacySession = () =>
  window.localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({
      app: 'opengrid',
      schemaVersion: 1,
      title: 'Left from an earlier version',
      updatedAt: '2026-01-01T00:00:00.000Z',
      payload: {
        sheets: [
          { name: 'OldSheet', data: [['payroll', 12345]], colWidths: {}, styles: {} },
        ],
        activeSheetIndex: 0,
        activeCell: { row: 0, col: 0 },
        selection: { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
      },
    })
  );

const settle = () => new Promise((resolve) => setTimeout(resolve, 250));

describe('privacy of the workbench', () => {
  beforeEach(() => {
    window.localStorage.clear();
    // A list the browser did not keep lasts as long as the page; a test starts without one.
    discardOwnLists();
  });

  it('keeps nothing in the browser while the keep is off, even after edits', async () => {
    render(<App />);
    expect(screen.getByDisplayValue('Untitled Workbook')).toBeTruthy();

    const grid = screen.getByRole('grid');
    fireEvent.keyDown(grid, { key: 'ArrowRight' });
    fireEvent.keyDown(grid, { key: 'Enter' });
    fireEvent.change(screen.getByLabelText('Workbook title'), {
      target: { value: 'Confidential Budget 2027' },
    });

    await settle();
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(window.localStorage.getItem(KEEP_KEY)).toBeNull();
  });

  it('keeps a list that was taken from the cells of the sheet only with the go-ahead', async () => {
    render(<App />);

    // The list the user made from the cells of the sheet holds their values.
    expect(storeOwnLists([['Infrastructure & Hosting']])).toBe(false);
    expect(window.localStorage.getItem('opengrid:sortLists')).toBeNull();

    // With the go-ahead the list is kept, as it is for every workbook.
    window.localStorage.setItem(KEEP_KEY, '1');
    expect(storeOwnLists([['Infrastructure & Hosting']])).toBe(true);
    expect(window.localStorage.getItem('opengrid:sortLists')).toContain('Infrastructure');
  });

  it('throws away what an earlier version stored and opens a clean blank sheet instead', async () => {
    seedLegacySession();
    render(<App />);

    expect(screen.getByDisplayValue('Untitled Workbook')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /OldSheet/i })).toBeNull();

    await waitFor(() => expect(window.localStorage.getItem(SESSION_KEY)).toBeNull());
  });

  it('writes the workbook only after the user turned the keep on, and off again wipes it', async () => {
    render(<App />);

    fireEvent.click(screen.getByTitle(/Click to turn on\./));
    expect(screen.getByDisplayValue('Untitled Workbook')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Workbook title'), {
      target: { value: 'Kept Budget 2027' },
    });
    await waitFor(() => {
      expect(storedWorkbook()?.title).toBe('Kept Budget 2027');
    });

    fireEvent.click(screen.getByTitle(/Click to turn off\./));
    await waitFor(() => expect(window.localStorage.getItem(SESSION_KEY)).toBeNull());
    expect(window.localStorage.getItem(KEEP_KEY)).toBeNull();
  });

  it('keeps the workbook that is open when the user turns the keep on', async () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText('Workbook title'), {
      target: { value: 'Wrote Before The Keep' },
    });
    await settle();
    // Nothing is kept while the switch is off.
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();

    fireEvent.click(screen.getByTitle(/Click to turn on\./));
    // The workbook that is open is the one the user asked to keep.
    await waitFor(() => expect(storedWorkbook()?.title).toBe('Wrote Before The Keep'));
  });

  it('keeps the language when the keep is turned off, and takes the lists of the user with it', async () => {
    render(<App />);
    // Written after the start, so the interface stays in the language of the test.
    window.localStorage.setItem('opengrid:locale', 'de');
    // A list can be taken from the cells of a sheet, so it can hold their values: it is content.
    window.localStorage.setItem(LISTS_KEY, '[["Payroll Alpha","Payroll Beta"]]');

    fireEvent.click(screen.getByTitle(/Click to turn on\./));
    fireEvent.click(screen.getByTitle(/Click to turn off\./));

    await waitFor(() => expect(window.localStorage.getItem(KEEP_KEY)).toBeNull());
    await waitFor(() => expect(contentKeysLeft()).toEqual([]));
    // The language is not the workbook: the switch off leaves it where it is.
    expect(window.localStorage.getItem('opengrid:locale')).toBe('de');
    expect(window.localStorage.getItem(LISTS_KEY)).toBeNull();
  });

  it('throws away the sort lists an earlier version left behind at a start without the go-ahead', async () => {
    seedLegacySession();
    window.localStorage.setItem('opengrid:locale', 'de');
    window.localStorage.setItem(LISTS_KEY, '[["Payroll Alpha","Payroll Beta"]]');

    render(<App />);

    // Nothing that can hold the values of cells survives the start; only the language does.
    await waitFor(() => expect(contentKeysLeft()).toEqual([]));
    expect(window.localStorage.getItem('opengrid:locale')).toBe('de');
    expect(window.localStorage.getItem(LISTS_KEY)).toBeNull();
  });

  it('holds a list made from the cells for the page without the keep, keeps it only with the keep, and takes it back', async () => {
    // The way of the audit: three values in a column become a custom list, taken from the cells.
    const { unmount } = render(<App />);
    editCell(0, 0, 'Payroll Alpha');
    editCell(1, 0, 'Payroll Beta');
    editCell(2, 0, 'Payroll Gamma');

    // 1. Without the go-ahead the list works for this page and is not written.
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.click(toolbarButton('Open the sort dialog'));
    fireEvent.change(screen.getByLabelText('Order of level 1'), { target: { value: 'list:new' } });
    expect(screen.getByLabelText('From the cells')).toHaveProperty('value', 'A1:A3');
    fireEvent.click(withinSortDialog('Import'));
    fireEvent.click(withinSortDialog('Use this list'));
    expect(screen.getByText(/The browser did not keep the list/)).toBeTruthy();
    expect(window.localStorage.getItem(LISTS_KEY)).toBeNull();
    fireEvent.click(withinSortDialog('Cancel'));

    // 1b. The page still offers the list when the dialog opens again: it lasts as long as the page is open.
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.click(toolbarButton('Open the sort dialog'));
    expect(
      within(screen.getByLabelText('Order of level 1')).getByRole('option', {
        name: 'Payroll Alpha, Payroll Beta, Payroll Gamma',
      })
    ).toBeTruthy();
    expect(window.localStorage.getItem(LISTS_KEY)).toBeNull();
    fireEvent.click(withinSortDialog('Cancel'));

    // 2. With the go-ahead on, that list is the one that is kept - and holds the three cell values.
    fireEvent.click(screen.getByTitle(/Click to turn on\./));
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.click(toolbarButton('Open the sort dialog'));
    fireEvent.change(screen.getByLabelText('Order of level 1'), { target: { value: 'list:new' } });
    fireEvent.change(screen.getByLabelText('Your lists'), { target: { value: '0' } });
    expect(screen.getByLabelText('List entries')).toHaveProperty(
      'value',
      'Payroll Alpha\nPayroll Beta\nPayroll Gamma'
    );
    fireEvent.click(withinSortDialog('Use this list'));
    expect(JSON.parse(window.localStorage.getItem(LISTS_KEY) ?? 'null')).toEqual([
      ['Payroll Alpha', 'Payroll Beta', 'Payroll Gamma'],
    ]);
    fireEvent.click(withinSortDialog('Cancel'));

    // 3. The go-ahead off takes the list with the copy of the workbook.
    fireEvent.click(screen.getByTitle(/Click to turn off\./));
    await waitFor(() => expect(window.localStorage.getItem(KEEP_KEY)).toBeNull());
    await waitFor(() => expect(contentKeysLeft()).toEqual([]));
    expect(window.localStorage.getItem(LISTS_KEY)).toBeNull();

    // 4. A new start without the go-ahead: what an earlier version may have left is gone too.
    window.localStorage.setItem(LISTS_KEY, '[["Left from an earlier version"]]');
    unmount();
    render(<App />);
    await waitFor(() => expect(window.localStorage.getItem(LISTS_KEY)).toBeNull());
    expect(contentKeysLeft()).toEqual([]);
  });

  it('takes a list made without the keep with Delete all: the page lets go of it too', async () => {
    render(<App />);
    editCell(0, 0, 'Payroll Alpha');
    editCell(1, 0, 'Payroll Beta');
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.click(toolbarButton('Open the sort dialog'));
    fireEvent.change(screen.getByLabelText('Order of level 1'), { target: { value: 'list:new' } });
    fireEvent.click(withinSortDialog('Import'));
    fireEvent.click(withinSortDialog('Use this list'));
    expect(screen.getByText(/The browser did not keep the list/)).toBeTruthy();
    fireEvent.click(withinSortDialog('Cancel'));

    fireEvent.click(screen.getByTitle('Delete the open workbook and everything kept in this browser'));
    await waitFor(() => expect(screen.getByDisplayValue('Untitled Workbook')).toBeTruthy());

    // The list came from the cells of the workbook that is gone: the editor of the lists starts empty.
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.click(toolbarButton('Open the sort dialog'));
    fireEvent.change(screen.getByLabelText('Order of level 1'), { target: { value: 'list:new' } });
    expect(within(screen.getByLabelText('Your lists')).getAllByRole('option')).toHaveLength(1);
  });

  it('deletes everything in one click: storage emptied, workbook back to a clean blank sheet', async () => {
    window.localStorage.setItem(KEEP_KEY, '1');
    render(<App />);

    fireEvent.change(screen.getByLabelText('Workbook title'), {
      target: { value: 'Everything Must Go' },
    });
    await waitFor(() => expect(storedWorkbook()?.title).toBe('Everything Must Go'));

    fireEvent.click(screen.getByTitle('Delete the open workbook and everything kept in this browser'));

    await waitFor(() => expect(window.localStorage.getItem(SESSION_KEY)).toBeNull());
    expect(window.localStorage.getItem(KEEP_KEY)).toBeNull();
    // The wipe took the keep switch with it, so the button stops claiming it is on.
    expect(screen.getByTitle(/Click to turn on\./)).toBeTruthy();
    expect(screen.getByDisplayValue('Untitled Workbook')).toBeTruthy();
    // A report of work done is a status, not a refusal; the banner says so.
    expect((await screen.findByRole('status')).textContent).toMatch(/keeps nothing/i);
  });

  it('forgets the copy the grid held of the workbook, and the steps that led to it', async () => {
    window.localStorage.setItem('opengrid:locale', 'en');
    render(<App />);

    // A copy of a cell the user typed waits in the grid for a paste, with a step behind it.
    editCell(12, 0, 'Confidential 42');
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.keyDown(viewport(), { key: 'c', ctrlKey: true });

    fireEvent.click(screen.getByTitle('Delete the open workbook and everything kept in this browser'));
    await waitFor(() => expect(screen.getByDisplayValue('Untitled Workbook')).toBeTruthy());

    // Nothing of the workbook comes back: not by a paste, not by a step taken back.
    fireEvent.mouseDown(cellAt(14, 2));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(cellAt(14, 2).textContent).toBe('');
    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true });
    expect(cellAt(12, 0).textContent).toBe('');
  });
});

/** The body cell at a row and column, counted from A1. */
function cellAt(row: number, col: number): HTMLElement {
  const rows = document.querySelectorAll('tbody tr');
  const cell = rows[row]?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
  return cell as HTMLElement;
}

/** A toolbar button by its label; the Data tab is opened when the button sits on it. */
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

/** A button of the open sort dialog by its name. */
const withinSortDialog = (name: string): HTMLElement =>
  within(document.querySelector('.og-sort-panel') as HTMLElement).getByRole('button', { name });

const viewport = () => document.querySelector('.og-grid-viewport') as HTMLElement;

function editCell(row: number, col: number, text: string) {
  fireEvent.doubleClick(cellAt(row, col));
  const input = document.querySelector('.og-cell-editor') as HTMLInputElement;
  fireEvent.change(input, { target: { value: text } });
  fireEvent.keyDown(input, { key: 'Enter' });
}
