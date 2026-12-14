import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';

/**
 * A cut waits for its paste while its source holds the cells that were cut. Whatever
 * puts other cells under it, or changes them, ends the cut; the paste that follows is
 * then a copy. A row hidden or shown in the meantime changes none of the cells.
 */

/** The body cell at a row and column, counted from A1. */
function cellAt(row: number, col: number): HTMLElement {
  const rows = document.querySelectorAll('tbody tr');
  const cell = rows[row]?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
  return cell as HTMLElement;
}

/** The cell of a sheet row - also while a hidden row leaves out rows in front of it. */
function sheetCell(row: number, col: number): HTMLElement {
  const cell = document.querySelector(`tbody tr[aria-rowindex="${row + 1}"]`)?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no sheet row ${row} col ${col}`);
  return cell as HTMLElement;
}

const viewport = () => document.querySelector('.og-grid-viewport') as HTMLElement;
const text = (row: number, col: number) => sheetCell(row, col).textContent ?? '';
/** How many cells carry the outline of the cut. */
const outlined = () => document.querySelectorAll('td.is-cut-source').length;

function editCell(row: number, col: number, value: string) {
  fireEvent.doubleClick(sheetCell(row, col));
  fireEvent.change(document.querySelector('.og-cell-editor') as HTMLInputElement, {
    target: { value },
  });
  fireEvent.keyDown(document.querySelector('.og-cell-editor') as HTMLInputElement, { key: 'Enter' });
}

/** Cuts one cell. */
function cutCell(row: number, col: number) {
  fireEvent.mouseDown(sheetCell(row, col));
  fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });
}

/** Pastes at a cell. */
function pasteAt(row: number, col: number) {
  fireEvent.mouseDown(sheetCell(row, col));
  fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
}

/** Opens the menu of a row head and picks its entry. */
function rowMenu(row: number, label: string) {
  fireEvent.contextMenu(document.querySelector(`tbody tr[aria-rowindex="${row + 1}"] th`) as HTMLElement);
  const entry = [...document.querySelectorAll('.og-context-item')].find((item) => item.textContent === label);
  expect(entry).toBeDefined();
  fireEvent.click(entry as HTMLElement);
}

/** The names in the first column of the five rows of data. */
const names = () => [2, 3, 4, 5, 6].map((row) => text(row, 0));
/** The ledger sorted by what was actually spent. */
const BY_ACTUAL_SPEND = [
  'Documentation & QA',
  'Software Licenses',
  'Security Audits',
  'Infrastructure & Hosting',
  'Hardware & Lab Gear',
];

function sortAscending() {
  fireEvent.mouseDown(cellAt(2, 2));
  const dataTab = document.querySelector('[data-ribbon-tab="data"]') as HTMLElement | null;
  if (dataTab) fireEvent.click(dataTab);
  const button = [...document.querySelectorAll('.og-toolbar button')].find(
    (element) => element.getAttribute('aria-label') === 'Sort ascending'
  );
  if (!button) throw new Error('no toolbar button Sort ascending');
  fireEvent.click(button);
}

function renderSampleApp() {
  render(<App />);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

describe('a cut under a sheet that changes', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('opengrid:locale', 'en');
  });

  it('ends when a sort moves other cells under the cut, and the paste stays a copy', () => {
    renderSampleApp();
    cutCell(2, 0);
    expect(outlined()).toBe(1);

    sortAscending();
    expect(names()).toEqual(BY_ACTUAL_SPEND);
    expect(outlined()).toBe(0);

    // The paste copies the cell that was cut and leaves every sorted row where it is.
    pasteAt(19, 5);
    expect(text(19, 5)).toBe('Infrastructure & Hosting');
    expect(names()).toEqual(BY_ACTUAL_SPEND);
  });

  it('ends when a row is inserted over the source, and the paste stays a copy', () => {
    renderSampleApp();
    editCell(12, 0, 'cut me');
    cutCell(12, 0);

    // A row inserted above the source carries it down with it.
    rowMenu(12, 'Insert Row Above');
    expect(text(13, 0)).toBe('cut me');
    expect(outlined()).toBe(0);

    pasteAt(19, 5);
    expect(text(19, 5)).toBe('cut me');
    expect(text(13, 0)).toBe('cut me');
  });

  it('ends when the row of the source is deleted, and the paste stays a copy', () => {
    renderSampleApp();
    editCell(12, 0, 'first');
    editCell(13, 0, 'second');
    cutCell(12, 0);

    rowMenu(12, 'Delete Row');
    expect(text(12, 0)).toBe('second');
    expect(outlined()).toBe(0);

    pasteAt(19, 5);
    expect(text(19, 5)).toBe('first');
    expect(text(12, 0)).toBe('second');
  });

  it('ends when a replaced value changes a cell of the source', () => {
    renderSampleApp();
    editCell(12, 0, 'old');
    editCell(14, 0, 'old');
    cutCell(12, 0);

    fireEvent.keyDown(viewport(), { key: 'h', ctrlKey: true });
    fireEvent.change(screen.getByLabelText('Find in sheet'), { target: { value: 'old' } });
    fireEvent.change(screen.getByLabelText('Replace with'), { target: { value: 'new' } });
    fireEvent.click(screen.getByRole('button', { name: 'All' }));

    expect([text(12, 0), text(14, 0)]).toEqual(['new', 'new']);
    expect(outlined()).toBe(0);
    pasteAt(19, 5);
    expect(text(19, 5)).toBe('old');
    expect(text(12, 0)).toBe('new');
  });

  it('keeps the cut while a row of the source is hidden, and the move takes that cell too', () => {
    renderSampleApp();
    editCell(12, 0, 'a');
    editCell(13, 0, 'b');
    fireEvent.mouseDown(sheetCell(12, 0));
    fireEvent.mouseDown(sheetCell(13, 0), { shiftKey: true });
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });
    expect(outlined()).toBe(2);

    // The second row goes out of view after the cut; the copy holds it all the same.
    fireEvent.mouseDown(sheetCell(13, 0));
    fireEvent.keyDown(window, { key: 'h', code: 'KeyH', ctrlKey: true, altKey: true });
    expect(document.querySelector('tbody tr[aria-rowindex="14"]')).toBeNull();
    expect(outlined()).toBe(1);

    // The move takes what the copy holds: the cell of the hidden row went with it.
    pasteAt(19, 5);
    expect([text(19, 5), text(20, 5)]).toEqual(['a', 'b']);
    expect(text(12, 0)).toBe('');
    fireEvent.mouseDown(sheetCell(14, 0));
    fireEvent.keyDown(window, { key: 'H', code: 'KeyH', ctrlKey: true, altKey: true, shiftKey: true });
    expect(text(13, 0)).toBe('');
  });

  it('moves only the rows the cut copied when a hidden row inside it is shown again', () => {
    renderSampleApp();
    editCell(12, 0, 'a');
    editCell(13, 0, 'hidden');
    editCell(14, 0, 'c');
    fireEvent.mouseDown(sheetCell(13, 0));
    fireEvent.keyDown(window, { key: 'h', code: 'KeyH', ctrlKey: true, altKey: true });

    // The copy leaves out the hidden row, the way the text of a copy does.
    fireEvent.mouseDown(sheetCell(12, 0));
    fireEvent.mouseDown(sheetCell(14, 0), { shiftKey: true });
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });

    // Shown again before the paste: the cut stands, and its cell never travelled.
    fireEvent.mouseDown(sheetCell(14, 0));
    fireEvent.keyDown(window, { key: 'H', code: 'KeyH', ctrlKey: true, altKey: true, shiftKey: true });
    expect(text(13, 0)).toBe('hidden');
    expect(outlined()).toBeGreaterThan(0);

    pasteAt(19, 5);
    expect([text(19, 5), text(20, 5)]).toEqual(['a', 'c']);
    expect([text(12, 0), text(13, 0), text(14, 0)]).toEqual(['', 'hidden', '']);
  });

  it('keeps the cut through a change that does not touch the source', () => {
    renderSampleApp();
    editCell(12, 0, 'cut me');
    cutCell(12, 0);

    editCell(20, 5, 'elsewhere');
    fireEvent.mouseDown(sheetCell(20, 5));
    fireEvent.click(screen.getByTitle('Bold'));
    // A sort of the ledger leaves a cut in the rows below standing.
    sortAscending();
    expect(outlined()).toBe(1);

    pasteAt(19, 2);
    expect(text(19, 2)).toBe('cut me');
    expect(text(12, 0)).toBe('');
  });
});

