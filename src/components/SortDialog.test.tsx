import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { I18nProvider } from '../i18n/I18nContext';
import { discardOwnLists } from '../core/sortLists';
import type { SortRequest } from '../engine/sort';
import type { CellAddress, CellRange } from '../types/grid';
import { SortDialog } from './SortDialog';

/** The block of the sample ledger: a title, a row of headers, five rows of data and a total. */
const range: CellRange = { start: { row: 0, col: 0 }, end: { row: 7, col: 5 } };
const HEADINGS = ['Category', 'Planned ($)', 'Actual ($)', 'Variance ($)', 'Variance (%)', 'Status'];
const cellText = (row: number, col: number): string => (row === 1 ? HEADINGS[col] : `R${row + 1}C${col + 1}`);
/** The cell the user stood on: C3, inside the block. */
const keyCell: CellAddress = { row: 2, col: 2 };

const onApply = vi.fn<(request: SortRequest) => string | null>(() => null);
const onClose = vi.fn();

/**
 * The dialog as the app gives it: the block, a title row above a row of headers, and a column
 * of names at the left. The hook names the line that holds the names: row 1 from the top,
 * column A from the left.
 */
function open(over: Partial<React.ComponentProps<typeof SortDialog>> = {}) {
  return render(
    <I18nProvider>
      <SortDialog
        range={range}
        keyCell={keyCell}
        cellText={cellText}
        takeListFromCells={vi.fn(() => ({ ok: true as const, entries: [], leftOut: 0 }))}
        headerLineOf={(_, orientation) => (orientation === 'leftToRight' ? 0 : 1)}
        inspectRange={() => ({ problem: null, note: null, kind: null })}
        onApply={onApply}
        onClose={onClose}
        {...over}
      />
    </I18nProvider>
  );
}

const field = (label: string): HTMLSelectElement => screen.getByLabelText(label) as HTMLSelectElement;
const option = (label: string, name: string): HTMLOptionElement =>
  within(field(label)).getByRole('option', { name }) as HTMLOptionElement;
const stored = (): unknown => JSON.parse(window.localStorage.getItem('opengrid:sortLists') ?? 'null');

/** Chooses "Custom List…" in the order of a level, which opens the editor of the lists. */
function startNewList(order = 'Order of level 1') {
  fireEvent.change(field(order), { target: { value: 'list:new' } });
  return screen.getByRole('group', { name: 'Custom List' });
}

describe('the sort dialog', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('opengrid:locale', 'en');
    // A list the browser did not keep lasts as long as the page; a test starts without one.
    discardOwnLists();
    onApply.mockClear();
    onClose.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts with the column of the cell the user stood on, and hands over the sort', () => {
    open();
    expect(field('Column of level 1').value).toBe('2');
    expect(option('Column of level 1', 'C – Actual ($)')).toBeTruthy();
    // The second level may take a column; the third waits for it.
    expect(field('Column of level 2').disabled).toBe(false);
    expect(field('Column of level 3').disabled).toBe(true);
    expect(field('Order of level 3').disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Sort' }));
    expect(onApply).toHaveBeenCalledWith({
      range,
      keys: [{ by: 2, direction: 'asc' }],
      hasHeader: true,
      orientation: 'topToBottom',
      caseSensitive: false,
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('sorts from left to right by the row of that cell, and puts the levels back on the way back', () => {
    open();
    fireEvent.change(field('Column of level 2'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Sort left to right' }));

    // The other way round has other places: the first level goes to the row of the cell, the rest are empty.
    const row = field('Row of level 1');
    expect(row.value).toBe('2');
    expect(within(row).getByRole('option', { name: '3 – R3C1' })).toBeTruthy();
    expect(field('Row of level 3').disabled).toBe(true);
    // The row of headers is a column of headers now; the switch stays on.
    expect((screen.getByLabelText('My data has headers') as HTMLInputElement).checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Sort' }));
    expect(onApply).toHaveBeenCalledWith({
      range,
      keys: [{ by: 2, direction: 'asc' }],
      hasHeader: true,
      orientation: 'leftToRight',
      caseSensitive: false,
    });

    fireEvent.click(screen.getByRole('radio', { name: 'Sort top to bottom' }));
    expect(field('Column of level 1').value).toBe('2');
    expect(field('Column of level 2').value).toBe('-1');
  });

  it('hands a sort over with the case of the letters when that is ticked', () => {
    open();
    fireEvent.click(screen.getByLabelText('Case sensitive'));
    fireEvent.click(screen.getByRole('button', { name: 'Sort' }));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ caseSensitive: true }));
  });

  it('opens the editor of the lists on "Custom List…", where Cancel changes nothing', () => {
    open();
    const editor = startNewList();
    // The editor takes the place of the levels, and the entries have the focus.
    expect(screen.queryByLabelText('Order of level 1')).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText('List entries'));

    fireEvent.click(within(editor).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('group', { name: 'Custom List' })).toBeNull();
    // The order of the level is what it was, and it has the focus back.
    expect(field('Order of level 1').value).toBe('asc');
    expect(document.activeElement).toBe(field('Order of level 1'));
    expect(stored()).toBeNull();
  });

  it('closes the editor on Escape first, and the dialog on the next one', () => {
    open();
    startNewList();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Custom List' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Sort' })).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps a new list in the browser and in the order of the level', () => {
    // A list can hold the values of cells, so keeping one needs the user's go-ahead.
    window.localStorage.setItem('opengrid:keepLocalCopy', '1');
    open();
    startNewList();
    fireEvent.change(screen.getByLabelText('List entries'), { target: { value: ' Low \nMedium\nHigh\n' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this list' }));

    expect(stored()).toEqual([['Low', 'Medium', 'High']]);
    expect(field('Order of level 1').value).toBe('list:o0');
    expect(option('Order of level 1', 'Low, Medium, High')).toBeTruthy();
    expect(screen.getByText(/The entries of a list come first/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Sort' }));
    expect(onApply).toHaveBeenCalledWith({
      range,
      keys: [{ by: 2, direction: 'asc', list: ['Low', 'Medium', 'High'] }],
      hasHeader: true,
      orientation: 'topToBottom',
      caseSensitive: false,
    });
  });

  it('sorts by a list that comes with the grid', () => {
    open();
    expect(option('Order of level 1', 'Jan, Feb, Mar, …')).toBeTruthy();
    fireEvent.change(field('Order of level 1'), { target: { value: 'list:b0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sort' }));
    expect(onApply.mock.calls[0][0].keys[0].list?.slice(0, 3)).toEqual(['Jan', 'Feb', 'Mar']);
  });

  it('changes a stored list, and forgets one with the levels that sorted by it', () => {
    // A list can hold the values of cells, so keeping one needs the user's go-ahead.
    window.localStorage.setItem('opengrid:keepLocalCopy', '1');
    window.localStorage.setItem(
      'opengrid:sortLists',
      JSON.stringify([
        ['Low', 'Medium', 'High'],
        ['To do', 'Doing', 'Done'],
      ])
    );
    open();
    fireEvent.change(field('Column of level 2'), { target: { value: '3' } });
    fireEvent.change(field('Order of level 2'), { target: { value: 'list:o1' } });

    // The editor offers the lists the user made; one of them fills the entries.
    const editor = startNewList();
    fireEvent.change(within(editor).getByLabelText('Your lists'), { target: { value: '0' } });
    expect(screen.getByLabelText<HTMLTextAreaElement>('List entries').value).toBe('Low\nMedium\nHigh');
    fireEvent.change(screen.getByLabelText('List entries'), { target: { value: 'Low\nHigh' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this list' }));
    expect(stored()).toEqual([
      ['Low', 'High'],
      ['To do', 'Doing', 'Done'],
    ]);
    expect(field('Order of level 1').value).toBe('list:o0');

    // A list that is gone takes no level with it: the level sorts ascending again.
    const again = startNewList('Order of level 2');
    fireEvent.change(within(again).getByLabelText('Your lists'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Delete this list' }));
    expect(stored()).toEqual([['Low', 'High']]);
    expect(screen.queryByRole('group', { name: 'Custom List' })).toBeNull();
    expect(field('Order of level 1').value).toBe('list:o0');
    expect(field('Order of level 2').value).toBe('asc');
  });

  it('refuses a list of one entry, and an entry that is too long', () => {
    open();
    startNewList();
    fireEvent.change(screen.getByLabelText('List entries'), { target: { value: 'Low' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this list' }));
    expect(screen.getByRole('alert').textContent).toBe('Give the list at least two entries.');

    fireEvent.change(screen.getByLabelText('List entries'), { target: { value: `Low\n${'x'.repeat(256)}` } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this list' }));
    expect(screen.getByRole('alert').textContent).toBe('An entry can be at most 255 characters long.');
    expect(screen.getByRole('group', { name: 'Custom List' })).toBeTruthy();
    expect(stored()).toBeNull();
  });

  it('says when the browser did not keep a list, and offers it again while the page is open', () => {
    // With the go-ahead on, and a browser that refuses the write.
    window.localStorage.setItem('opengrid:keepLocalCopy', '1');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The storage is full.', 'QuotaExceededError');
    });
    const first = open();
    startNewList();
    fireEvent.change(screen.getByLabelText('List entries'), { target: { value: 'Low\nHigh' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this list' }));
    expect(screen.getByText(/The browser did not keep the list: it lasts as long as this page is open/)).toBeTruthy();
    expect(field('Order of level 1').value).toBe('list:o0');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    first.unmount();

    // The dialog that opens again is a new one: the list is still among the orders.
    open();
    expect(stored()).toBeNull();
    expect(option('Order of level 1', 'Low, High')).toBeTruthy();
  });

  it('keeps no list in the browser while the go-ahead for keeping is off; the page keeps it', () => {
    const first = open();
    startNewList();
    fireEvent.change(screen.getByLabelText('List entries'), { target: { value: 'Low\nHigh' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this list' }));

    // The list holds what the user wrote, and the browser does not.
    expect(stored()).toBeNull();
    expect(screen.getByText(/The browser did not keep the list/)).toBeTruthy();
    expect(field('Order of level 1').value).toBe('list:o0');
    fireEvent.click(screen.getByRole('button', { name: 'Sort' }));
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({ keys: [{ by: 2, direction: 'asc', list: ['Low', 'High'] }] })
    );
    first.unmount();

    // It lasts as long as the page is open: the dialog that opens again offers it, and sorts by it.
    open();
    expect(option('Order of level 1', 'Low, High')).toBeTruthy();
    fireEvent.change(field('Order of level 1'), { target: { value: 'list:o0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sort' }));
    expect(onApply).toHaveBeenLastCalledWith({
      range,
      keys: [{ by: 2, direction: 'asc', list: ['Low', 'High'] }],
      hasHeader: true,
      orientation: 'topToBottom',
      caseSensitive: false,
    });
    expect(stored()).toBeNull();
  });

  it('says what is wrong with the range, in the words of the way its lines run', () => {
    const inspectRange = vi.fn((_range: CellRange, orientation: string) => ({
      problem: orientation === 'leftToRight' ? 'Enter a range with at least two columns.' : null,
      note: null,
      kind: orientation === 'leftToRight' ? 'need-range' : null,
    }));
    open({ inspectRange: inspectRange as never });
    expect(screen.queryByRole('alert')).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'Sort left to right' }));
    expect(screen.getByRole('alert').textContent).toBe('Enter a range with at least two columns.');
    fireEvent.click(screen.getByRole('button', { name: 'Sort' }));
    expect(onApply).not.toHaveBeenCalled();
  });

  describe('the list taken from the cells', () => {
    /** A single column, the shape a list of cells has. */
    const column: CellRange = { start: { row: 1, col: 1 }, end: { row: 7, col: 1 } };

    it('starts the field of the cells with the range when it is one row or one column', () => {
      open({ range: column });
      startNewList();
      expect(
        (screen.getByLabelText('From the cells') as HTMLInputElement).value
      ).toBe('B2:B8');
    });
    it('fills the entries from the cells, and says what the cells left out', () => {
      // A list taken from the cells holds their values: keeping it needs the go-ahead.
      window.localStorage.setItem('opengrid:keepLocalCopy', '1');
      const takeListFromCells = vi.fn(() => ({
        ok: true as const,
        entries: ['Low', 'Medium', 'High'],
        leftOut: 2,
      }));
      open({ takeListFromCells });
      startNewList();
      fireEvent.change(screen.getByLabelText('From the cells'), { target: { value: 'B2:B8' } });
      fireEvent.click(screen.getByRole('button', { name: 'Import' }));
      expect(screen.getByLabelText<HTMLTextAreaElement>('List entries').value).toBe('Low\nMedium\nHigh');
      expect(screen.getByText('Entries that hold no text were left out: 2.')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Use this list' }));
      expect(stored()).toEqual([['Low', 'Medium', 'High']]);
    });
    it('refuses a range that is no range, or no line, before anything is taken', () => {
      const takeListFromCells = vi.fn(() => ({ ok: false as const, why: 'line' as const }));
      open({ takeListFromCells });
      startNewList();
      fireEvent.change(screen.getByLabelText('From the cells'), { target: { value: 'not a range' } });
      fireEvent.click(screen.getByRole('button', { name: 'Import' }));
      expect(screen.getByRole('alert').textContent).toBe('Enter a range like A2:F8.');
      fireEvent.change(screen.getByLabelText('From the cells'), { target: { value: 'B2:C8' } });
      fireEvent.click(screen.getByRole('button', { name: 'Import' }));
      expect(screen.getByRole('alert').textContent).toBe('The cells of a list stand in one row or one column.');
      expect(stored()).toBeNull();
    });
    it('lets the note of the last import go when the next import refuses, or another list is chosen', () => {
      // A list can hold the values of cells, so keeping one needs the user's go-ahead.
      window.localStorage.setItem('opengrid:keepLocalCopy', '1');
      window.localStorage.setItem('opengrid:sortLists', JSON.stringify([['Fresh', 'Rotten']]));
      let take = {
        ok: true as const,
        entries: ['Low', 'Medium', 'High'],
        leftOut: 2,
      };
      const takeListFromCells = vi.fn(() => take);
      open({ takeListFromCells });
      startNewList();
      fireEvent.change(screen.getByLabelText('From the cells'), { target: { value: 'B2:B8' } });
      fireEvent.click(screen.getByRole('button', { name: 'Import' }));
      expect(screen.getByText('Entries that hold no text were left out: 2.')).toBeTruthy();

      // A take that refused is not an import: its note is not the old import's note.
      fireEvent.change(screen.getByLabelText('From the cells'), { target: { value: 'not a range' } });
      fireEvent.click(screen.getByRole('button', { name: 'Import' }));
      expect(screen.getByRole('alert')).toBeTruthy();
      expect(screen.queryByText('Entries that hold no text were left out: 2.')).toBeNull();

      // A list chosen from the ones kept is not the import either.
      take = { ok: true as const, entries: ['Low', 'Medium', 'High'], leftOut: 2 };
      fireEvent.change(screen.getByLabelText('From the cells'), { target: { value: 'B2:B8' } });
      fireEvent.click(screen.getByRole('button', { name: 'Import' }));
      expect(screen.getByText('Entries that hold no text were left out: 2.')).toBeTruthy();
      fireEvent.change(screen.getByLabelText('Your lists'), { target: { value: '0' } });
      expect(screen.queryByText('Entries that hold no text were left out: 2.')).toBeNull();
      expect(screen.getByLabelText<HTMLTextAreaElement>('List entries').value).toBe('Fresh\nRotten');
    });
  });

  it('speaks German where the interface does', () => {
    window.localStorage.setItem('opengrid:locale', 'de');
    open();
    expect(field('Spalte (1. Sortierung)').value).toBe('2');
    expect(screen.getByRole('radio', { name: 'Von links nach rechts sortieren' })).toBeTruthy();
    expect(option('Reihenfolge (1. Sortierung)', 'Benutzerdefinierte Liste …')).toBeTruthy();
    expect(option('Reihenfolge (1. Sortierung)', 'Jan, Feb, Mär, …')).toBeTruthy();
  });
});
