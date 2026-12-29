import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from './App';
import { storeOwnLists } from './core/sortLists';

const SESSION_KEY = 'opengrid:workbook:v1';
const KEEP_KEY = 'opengrid:keepLocalCopy';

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

  it('keeps the language and the lists of the user when the keep is turned off', async () => {
    render(<App />);
    // Written after the start, so the interface stays in the language of the test.
    window.localStorage.setItem('opengrid:locale', 'de');
    window.localStorage.setItem('opengrid:sortLists', '[["Priority"]]');

    fireEvent.click(screen.getByTitle(/Click to turn on\./));
    fireEvent.click(screen.getByTitle(/Click to turn off\./));

    await waitFor(() => expect(window.localStorage.getItem(KEEP_KEY)).toBeNull());
    // These are not the workbook: the switch off does not take them with it.
    expect(window.localStorage.getItem('opengrid:locale')).toBe('de');
    expect(window.localStorage.getItem('opengrid:sortLists')).toBe('[["Priority"]]');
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

const viewport = () => document.querySelector('.og-grid-viewport') as HTMLElement;

function editCell(row: number, col: number, text: string) {
  fireEvent.doubleClick(cellAt(row, col));
  const input = document.querySelector('.og-cell-editor') as HTMLInputElement;
  fireEvent.change(input, { target: { value: text } });
  fireEvent.keyDown(input, { key: 'Enter' });
}

describe('a browser that refuses its storage', () => {
  it('still starts the workbench when localStorage throws on read', () => {
    const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('The document is not permitted to use storage', 'SecurityError');
    });
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The document is not permitted to use storage', 'SecurityError');
    });
    try {
      render(<App />);
      expect(screen.getByDisplayValue('Untitled Workbook')).toBeTruthy();
      expect(document.documentElement.lang).toBe('en');
    } finally {
      read.mockRestore();
      write.mockRestore();
    }
  });
});
