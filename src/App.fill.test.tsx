import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';

function renderSampleApp() {
  render(<App />);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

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

function selectBand(from: number, to: number, col: number) {
  fireEvent.mouseDown(cellAt(from, col));
  fireEvent.mouseEnter(cellAt(to, col));
}

describe('auto fill in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('fills the band from its top row on Ctrl+D', () => {
    render(<App />);
    editCell(0, 0, '10');
    selectBand(0, 1, 0);
    fireEvent.keyDown(viewport(), { key: 'd', ctrlKey: true });
    expect(cellAt(1, 0).textContent).toBe('10');
  });

  it('copies the cell above into a single selected cell on Ctrl+D', () => {
    render(<App />);
    editCell(3, 0, '42');
    fireEvent.mouseDown(cellAt(4, 0));
    fireEvent.keyDown(viewport(), { key: 'd', ctrlKey: true });
    expect(cellAt(4, 0).textContent).toBe('42');
  });

  it('extends the series through a drag of the fill handle', () => {
    render(<App />);
    editCell(0, 0, '10');
    editCell(1, 0, '20');
    selectBand(0, 1, 0);
    const handle = document.querySelector('.og-fill-handle') as HTMLElement;
    expect(handle).not.toBeNull();
    fireEvent.mouseDown(handle);
    fireEvent.mouseEnter(cellAt(2, 0));
    fireEvent.mouseUp(window);
    expect(cellAt(2, 0).textContent).toBe('30');
  });

  it('throws the band away on Escape, and the release that follows fills nothing', () => {
    renderSampleApp();
    editCell(0, 0, '10');
    editCell(1, 0, '20');
    selectBand(0, 1, 0);
    const handle = document.querySelector('.og-fill-handle') as HTMLElement;
    fireEvent.mouseDown(handle);
    fireEvent.mouseEnter(cellAt(3, 0));
    expect(cellAt(3, 0).className).toContain('is-fill-preview');
    fireEvent.keyDown(viewport(), { key: 'Escape' });
    expect(cellAt(3, 0).className).not.toContain('is-fill-preview');
    // The pointer is still down and goes on moving: no band grows out of a drag that ended.
    fireEvent.mouseEnter(cellAt(4, 0));
    expect(cellAt(4, 0).className).not.toContain('is-fill-preview');
    fireEvent.mouseUp(window);
    // The cells keep what they held: the lines of the sample ledger still stand there.
    expect(cellAt(2, 0).textContent).toBe('Infrastructure & Hosting');
    expect(cellAt(3, 0).textContent).toBe('Software Licenses');
  });

  it('fills down to the neighbour extent on a double click of the handle', () => {
    render(<App />);
    for (let r = 0; r < 3; r++) {
      editCell(r, 0, String(r + 1));
      editCell(r, 1, String((r + 1) * 10));
    }
    editCell(4, 1, '50');
    selectBand(0, 2, 0);
    const handle = document.querySelector('.og-fill-handle') as HTMLElement;
    fireEvent.doubleClick(handle);
    // Column B holds data to row 5, so column A continues 4, 5 and stops there.
    expect(cellAt(3, 0).textContent).toBe('4');
    expect(cellAt(4, 0).textContent).toBe('5');
  });
});
