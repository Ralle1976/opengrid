import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';

/**
 * A paste that lands on a merged cell is refused with one sentence, whether a
 * copy or a cut carried it, and a refused cut keeps standing. A fill that only
 * writes beside a standing cut leaves the cut alone; a fill that writes into
 * its source ends it, and the paste that follows is then a copy.
 */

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
/** What the banner above the grid says. */
const noticeText = (): string => document.querySelector('.og-notice-text')?.textContent ?? '';

function editCell(row: number, col: number, value: string) {
  fireEvent.doubleClick(sheetCell(row, col));
  fireEvent.change(document.querySelector('.og-cell-editor') as HTMLInputElement, {
    target: { value },
  });
  fireEvent.keyDown(document.querySelector('.og-cell-editor') as HTMLInputElement, { key: 'Enter' });
}

/** Copies one cell. */
function copyCell(row: number, col: number) {
  fireEvent.mouseDown(sheetCell(row, col));
  fireEvent.keyDown(viewport(), { key: 'c', ctrlKey: true });
}

/** Cuts a band of cells down one column. */
function cutBand(from: number, to: number, col: number) {
  fireEvent.mouseDown(sheetCell(from, col));
  fireEvent.mouseDown(sheetCell(to, col), { shiftKey: true });
  fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });
}

/** Cuts the block A13:B14, the size of the merged block beside it. */
function cutBlock() {
  fireEvent.mouseDown(sheetCell(12, 0));
  fireEvent.mouseDown(sheetCell(13, 1), { shiftKey: true });
  fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });
}

/** Selects a band of cells down one column. */
function selectBand(from: number, to: number, col: number) {
  fireEvent.mouseDown(sheetCell(from, col));
  fireEvent.mouseEnter(sheetCell(to, col));
}

/** Pastes at a cell. */
function pasteAt(row: number, col: number) {
  fireEvent.mouseDown(sheetCell(row, col));
  fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
}

/** Merges the block B9:C10 over the empty rows below the ledger. */
function mergeB9ToC10() {
  fireEvent.mouseDown(sheetCell(8, 1));
  fireEvent.mouseEnter(sheetCell(9, 2));
  fireEvent.mouseUp(document.body);
  fireEvent.click(document.querySelector('button[aria-label="Merge cells"]') as HTMLButtonElement);
}

function renderSampleApp() {
  render(<App />);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

// The one sentence the interface shows for a refused paste, whatever carried it.
const MERGE_REFUSAL = 'Pasting over a merged cell is not supported. Unmerge it first.';

describe('a paste over a merged cell refuses with one sentence for copy and cut alike', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('opengrid:locale', 'en');
  });

  it('refuses copy and cut with exactly the same sentence, and the cut stands', () => {
    renderSampleApp();
    mergeB9ToC10();

    // The copy is refused without writing anything, and says the engine's sentence.
    editCell(12, 0, 'cut me');
    copyCell(12, 0);
    pasteAt(8, 1);
    expect(noticeText()).toBe(MERGE_REFUSAL);
    expect(text(8, 1)).toBe('');

    // The cut carried the same way is refused with the same sentence, and the cut stands.
    // A cut must match the block it lands on, so it cuts a block of the merged size.
    cutBlock();
    pasteAt(8, 1);
    expect(noticeText()).toBe(MERGE_REFUSAL);
    expect(outlined()).toBe(4);
    expect(text(8, 1)).toBe('');
  });

  it('the notice keeps the exact engine sentence, not a paraphrase', () => {
    renderSampleApp();
    mergeB9ToC10();
    editCell(12, 0, 'cut me');
    cutBlock();
    pasteAt(8, 1);
    expect(noticeText()).toBe(MERGE_REFUSAL);

    // A refusal stays until dismissed: an edit somewhere else does not take it away.
    editCell(14, 0, 'other');
    expect(noticeText()).toBe(MERGE_REFUSAL);
  });
});

describe('a fill beside and over a standing cut', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('opengrid:locale', 'en');
  });

  it('a fill beside the source leaves the cut standing, and the move after it takes the whole block', () => {
    renderSampleApp();
    editCell(12, 0, 'a');
    editCell(13, 0, 'b');
    editCell(12, 1, 'x');
    cutBand(12, 13, 0);
    expect(outlined()).toBe(2);

    // Ctrl+D on the neighbouring column's band extends x over the row below; the cut stands.
    selectBand(12, 13, 1);
    fireEvent.keyDown(viewport(), { key: 'd', ctrlKey: true });
    expect(text(13, 1)).toBe('x');
    expect(outlined()).toBe(2);

    // The move takes what the copy holds: the whole block, never a part of it.
    pasteAt(19, 5);
    expect([text(19, 5), text(20, 5)]).toEqual(['a', 'b']);
    expect([text(12, 0), text(13, 0)]).toEqual(['', '']);
    expect(text(13, 1)).toBe('x');
  });

  it('a fill that writes into the source ends the cut, and the paste after it is a copy', () => {
    renderSampleApp();
    editCell(12, 0, 'a');
    editCell(13, 0, 'b');
    cutBand(12, 13, 0);
    expect(outlined()).toBe(2);

    // Ctrl+D over the source band itself writes into a cell the cut holds: the cut ends.
    selectBand(12, 13, 0);
    fireEvent.keyDown(viewport(), { key: 'd', ctrlKey: true });
    expect(outlined()).toBe(0);
    expect(text(13, 0)).toBe('a');

    // The paste after it copies: the cut is gone, so Ctrl+V pastes the held copy.
    pasteAt(19, 5);
    expect(text(19, 5)).toBe('a');
    expect(text(12, 0)).toBe('a');
  });
});
