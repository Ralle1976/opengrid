import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { App } from './App';

/**
 * The chords that take rows and columns out of view without the mouse: they work on the
 * selection, and they say so when the selection touches nothing hidden.
 */

/** The body cell at a row and column, counted from A1. */
function cellAt(row: number, col: number): HTMLElement {
  const rows = document.querySelectorAll('tbody tr');
  const cell = rows[row]?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
  return cell as HTMLElement;
}

/** The sheet rows on screen, in their order; the row head carries the number. */
const shownRows = (): number[] =>
  [...document.querySelectorAll('tbody tr')].map(
    (row) => Number(row.getAttribute('aria-rowindex')) - 1
  );

/** How many cells a data row shows, which is the number of columns still in view. */
const shownCols = (): number => document.querySelectorAll('tbody tr')[1]?.querySelectorAll('td').length ?? 0;

const noticeText = (): string => document.querySelector('.og-notice-text')?.textContent ?? '';

const hideRows = () =>
  fireEvent.keyDown(window, { key: 'h', code: 'KeyH', ctrlKey: true, altKey: true });
const unhideRows = () =>
  fireEvent.keyDown(window, { key: 'H', code: 'KeyH', ctrlKey: true, altKey: true, shiftKey: true });
const hideCols = () =>
  fireEvent.keyDown(window, { key: 'j', code: 'KeyJ', ctrlKey: true, altKey: true });
const unhideCols = () =>
  fireEvent.keyDown(window, { key: 'J', code: 'KeyJ', ctrlKey: true, altKey: true, shiftKey: true });

describe('the chords of the hiding by hand', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('hides the row of the cursor and brings it back with its content', () => {
    render(<App />);
    const before = shownRows();
    const content = cellAt(2, 1).textContent;
    fireEvent.mouseDown(cellAt(2, 0));

    hideRows();
    expect(shownRows()).toEqual(before.filter((row) => row !== 2));
    // The cursor does not stay in a row that is no longer shown.
    expect(document.querySelector('td.og-cell.is-active')?.closest('tr')?.getAttribute('aria-rowindex')).toBe('2');

    unhideRows();
    expect(shownRows()).toEqual(before);
    expect(cellAt(2, 1).textContent).toBe(content);
  });

  it('hides every row of a selection of several rows', () => {
    render(<App />);
    const before = shownRows();
    fireEvent.mouseDown(cellAt(3, 0));
    fireEvent.mouseDown(cellAt(5, 0), { shiftKey: true });

    hideRows();
    expect(shownRows()).toEqual(before.filter((row) => row < 3 || row > 5));
  });

  it('says that nothing hidden touches the selection instead of hiding or showing', () => {
    render(<App />);
    const before = shownRows();
    fireEvent.mouseDown(cellAt(2, 0));

    unhideRows();
    expect(shownRows()).toEqual(before);
    expect(noticeText()).toBe('No row hidden by hand touches the selection.');
  });

  it('hides the column of the cursor and brings it back', () => {
    render(<App />);
    const before = shownCols();
    fireEvent.mouseDown(cellAt(2, 1));

    hideCols();
    expect(shownCols()).toBe(before - 1);

    unhideCols();
    expect(shownCols()).toBe(before);
  });

  it('takes the row of the cursor out of view from the palette', () => {
    render(<App />);
    const before = shownRows();
    fireEvent.mouseDown(cellAt(2, 0));

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const search = document.querySelector('input[aria-label="Search commands"]') as HTMLInputElement;
    fireEvent.change(search, { target: { value: 'Hide the Rows of the Selection' } });
    fireEvent.keyDown(search, { key: 'Enter' });

    expect(shownRows()).toEqual(before.filter((row) => row !== 2));
  });

  it('leaves a hidden row alone while a cell is being edited', () => {
    render(<App />);
    const before = shownRows();
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.keyDown(cellAt(2, 0), { key: 'F2' });
    // The editor holds the keyboard, so the chord must not take the row out from under it.
    expect(document.querySelector('.og-cell-editor')).not.toBeNull();

    hideRows();
    expect(shownRows()).toEqual(before);
  });
});
