import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { App } from './App';

/**
 * The move of a merged block in the running app: a cut of a whole block carries the
 * merge along, the paste lands it at the target, a cut that would tear a block is
 * refused with the notice, and one undo takes the move back whole.
 */

/** The body cell at a row and column, counted from A1. */
function cellAt(row: number, col: number): HTMLElement {
  const rows = document.querySelectorAll('tbody tr');
  const cell = rows[row]?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
  return cell as HTMLElement;
}

const viewport = () => document.querySelector('.og-grid-viewport') as HTMLElement;
const formulaBar = () => document.querySelector('.og-formula-input') as HTMLInputElement;
const mergeButton = () => document.querySelector('button[aria-label="Merge cells"]') as HTMLButtonElement;
const noticeText = (): string => document.querySelector('.og-notice-text')?.textContent ?? '';

function editCell(row: number, col: number, text: string) {
  fireEvent.doubleClick(cellAt(row, col));
  const input = document.querySelector('.og-cell-editor') as HTMLInputElement;
  fireEvent.change(input, { target: { value: text } });
  fireEvent.keyDown(input, { key: 'Enter' });
}

/** Writes `a b` into `B13:C13` and `c d` into `B14:C14`, then merges the block. */
function seedMergedBlock() {
  editCell(12, 1, 'a');
  editCell(12, 2, 'b');
  editCell(13, 1, 'c');
  editCell(13, 2, 'd');
  fireEvent.mouseDown(cellAt(12, 1));
  fireEvent.mouseDown(cellAt(13, 2), { shiftKey: true });
  fireEvent.click(mergeButton());
  expect(cellAt(12, 1).getAttribute('colspan')).toBe('2');
}

/** Cuts the merged block over `B13:C14`. */
function cutBlock() {
  fireEvent.mouseDown(cellAt(12, 1));
  fireEvent.mouseDown(cellAt(13, 2), { shiftKey: true });
  fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });
}

describe('the move of a merged block in the app', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('opengrid:locale', 'en');
  });

  it('lands the merge at the paste and leaves the source plain', () => {
    render(<App />);
    seedMergedBlock();
    cutBlock();

    // One paste over a single cell anchors the whole block, merge and all.
    fireEvent.mouseDown(cellAt(16, 0));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(cellAt(16, 0).getAttribute('colspan')).toBe('2');
    expect(cellAt(16, 0).getAttribute('rowspan')).toBe('2');
    expect(cellAt(16, 0).textContent).toContain('a');
    // The source stands without the merge and without the cells.
    expect(cellAt(12, 1).getAttribute('colspan')).toBe('1');
    expect(cellAt(12, 1).textContent).toBe('');

    // One undo takes the move back whole: the merge home, the landing plain.
    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true });
    expect(cellAt(12, 1).getAttribute('colspan')).toBe('2');
    expect(cellAt(12, 1).textContent).toContain('a');
    expect(cellAt(16, 0).getAttribute('colspan')).toBe('1');
    expect(cellAt(16, 0).textContent).toBe('');

    // One redo moves the block away again.
    fireEvent.keyDown(viewport(), { key: 'y', ctrlKey: true });
    expect(cellAt(16, 0).getAttribute('colspan')).toBe('2');
    expect(cellAt(12, 1).getAttribute('colspan')).toBe('1');
  });

  it('refuses a cut that tears the block and lets no cut stand', () => {
    render(<App />);
    seedMergedBlock();

    // The selection takes only the top row of the block: the cut refuses with the
    // notice, nothing is copied, and the marching outline never appears.
    fireEvent.mouseDown(cellAt(12, 1));
    fireEvent.mouseDown(cellAt(12, 2), { shiftKey: true });
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });
    expect(noticeText()).toContain('whole block');
    expect(cellAt(12, 1).classList.contains('is-cut-source')).toBe(false);

    // The refused cut copied nothing, so a paste writes nothing anywhere.
    fireEvent.mouseDown(cellAt(16, 0));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(cellAt(16, 0).textContent).toBe('');
    expect(cellAt(12, 1).getAttribute('colspan')).toBe('2');
    expect(cellAt(12, 1).textContent).toContain('a');
  });

  it('refuses a paste whose landing would run into another merged block', () => {
    render(<App />);
    seedMergedBlock();
    cutBlock();

    // Another block stands where the paste would land: the move refuses, the source
    // keeps its cells, and the marching outline stays armed for a cleaner target.
    fireEvent.mouseDown(cellAt(16, 1));
    fireEvent.mouseDown(cellAt(17, 2), { shiftKey: true });
    fireEvent.click(mergeButton());
    fireEvent.mouseDown(cellAt(16, 0));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(noticeText()).toContain('merged cell');
    expect(cellAt(12, 1).classList.contains('is-cut-source')).toBe(true);
    expect(cellAt(12, 1).textContent).toContain('a');

    // The paste onto a clean cell beside it moves the block, merge and all.
    fireEvent.mouseDown(cellAt(16, 4));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(cellAt(16, 4).getAttribute('colspan')).toBe('2');
    expect(cellAt(12, 1).textContent).toBe('');
  });

  it('lets a formula beside the move follow the anchor it reads', () => {
    render(<App />);
    // The anchor holds a number, so the reading formula has a value to multiply.
    editCell(12, 1, '5');
    fireEvent.mouseDown(cellAt(12, 1));
    fireEvent.mouseDown(cellAt(13, 2), { shiftKey: true });
    fireEvent.click(mergeButton());
    editCell(12, 0, '=B13*2');
    cutBlock();

    fireEvent.mouseDown(cellAt(16, 0));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    // The anchor travelled from B13 to A17; the read followed it.
    fireEvent.mouseDown(cellAt(12, 0));
    expect(formulaBar().value).toBe('=A17*2');
    expect(cellAt(12, 0).textContent).toContain('10');

    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true });
    fireEvent.mouseDown(cellAt(12, 0));
    expect(formulaBar().value).toBe('=B13*2');
  });
});
