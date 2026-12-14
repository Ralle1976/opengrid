import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';
import { colIndexToLabel } from './engine/address';

/**
 * The sample ledger of the first sheet, counted from A1:
 *
 *   row 1        the title, in column A alone
 *   row 2        the headers, columns A to F
 *   rows 3 to 7  the data, columns A to F
 *   row 8        the total, columns A to F
 *   row 9        empty, which cuts the block
 *   row 10       the average line, columns A to D
 *
 * The column A is filled in rows 1 to 8 and in row 10, and empty in row 9.
 */

const nameBox = (): HTMLInputElement =>
  screen.getByLabelText('Name box: defined name, cell address or range') as HTMLInputElement;
const grid = (): HTMLElement => screen.getByRole('grid');
const notice = (): string => document.querySelector('.og-notice-text')?.textContent ?? '';

/** Opens the sample ledger via the Command Palette before tests that expect it. */
function renderSampleApp() {
  render(<App />);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

describe('Ctrl+Arrow in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  /** Puts the cursor on a cell with nothing selected, through the Name Box. */
  function goTo(address: string): void {
    fireEvent.change(nameBox(), { target: { value: address } });
    fireEvent.keyDown(nameBox(), { key: 'Enter' });
  }

  it('walks a run of filled cells to its last cell', () => {
    renderSampleApp();
    goTo('A1');
    fireEvent.keyDown(grid(), { key: 'ArrowDown', ctrlKey: true });
    expect(nameBox().value).toBe('A8');
  });

  it('goes on from the end of a run to the next cell that holds something', () => {
    renderSampleApp();
    goTo('A8');
    fireEvent.keyDown(grid(), { key: 'ArrowDown', ctrlKey: true });
    expect(nameBox().value).toBe('A10');
  });

  it('stops at the edge of the grid when nothing lies beyond', () => {
    renderSampleApp();
    goTo('A10');
    fireEvent.keyDown(grid(), { key: 'ArrowDown', ctrlKey: true });
    const rows = Number(grid().getAttribute('aria-rowcount'));
    expect(nameBox().value).toBe(`A${rows}`);
  });

  it('walks along a row, and past its end to the edge', () => {
    renderSampleApp();
    goTo('A2');
    fireEvent.keyDown(grid(), { key: 'ArrowRight', ctrlKey: true });
    expect(nameBox().value).toBe('F2');

    // The title row holds nothing beside A1, so the walk ends at the last column.
    goTo('A1');
    fireEvent.keyDown(grid(), { key: 'ArrowRight', ctrlKey: true });
    const cols = Number(grid().getAttribute('aria-colcount'));
    expect(nameBox().value).toBe(`${colIndexToLabel(cols - 1)}1`);
  });

  it('walks back up to the first cell of the run', () => {
    renderSampleApp();
    goTo('A7');
    fireEvent.keyDown(grid(), { key: 'ArrowUp', ctrlKey: true });
    expect(nameBox().value).toBe('A1');
  });

  it('grows the selection with Shift instead of moving the cursor', () => {
    renderSampleApp();
    goTo('A3');
    fireEvent.keyDown(grid(), { key: 'ArrowDown', ctrlKey: true, shiftKey: true });
    expect(nameBox().value).toBe('A3:A8');
  });

  it('leaves the plain arrows alone', () => {
    renderSampleApp();
    goTo('A1');
    fireEvent.keyDown(grid(), { key: 'ArrowDown' });
    expect(nameBox().value).toBe('A2');
  });
});

describe('Ctrl+A in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  function goTo(address: string): void {
    fireEvent.change(nameBox(), { target: { value: address } });
    fireEvent.keyDown(nameBox(), { key: 'Enter' });
  }

  it('takes the block around the cursor, and the whole sheet on a second press', () => {
    renderSampleApp();
    goTo('A3');
    fireEvent.keyDown(grid(), { key: 'a', ctrlKey: true });
    expect(nameBox().value).toBe('A1:F8');

    fireEvent.keyDown(grid(), { key: 'a', ctrlKey: true });
    const rows = Number(grid().getAttribute('aria-rowcount'));
    const cols = Number(grid().getAttribute('aria-colcount'));
    expect(nameBox().value).toBe(`A1:${colIndexToLabel(cols - 1)}${rows}`);
  });

  it('leaves the block that the blank row cuts off out of it', () => {
    renderSampleApp();
    goTo('A10');
    fireEvent.keyDown(grid(), { key: 'a', ctrlKey: true });
    expect(nameBox().value).toBe('A10:D10');
  });

  it('keeps the cursor where it stands', () => {
    renderSampleApp();
    goTo('C4');
    fireEvent.keyDown(grid(), { key: 'a', ctrlKey: true });
    // C4 is the planned spend of the second line, shown in the currency of the interface.
    expect(document.querySelector('td.og-cell.is-active')?.textContent).toBe('$1,850.00');
  });
});

describe('Escape in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('takes a standing refusal off the screen', () => {
    render(<App />);
    // A refused sort leaves a message that stays until it is dismissed.
    fireEvent.change(nameBox(), { target: { value: 'nonsense' } });
    fireEvent.keyDown(nameBox(), { key: 'Enter' });
    expect(notice()).toContain('nonsense');

    fireEvent.keyDown(grid(), { key: 'Escape' });
    expect(document.querySelector('.og-notice-text')).toBeNull();
  });
});
