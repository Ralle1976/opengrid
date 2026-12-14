import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { App } from './App';

/** The body cell at a row and column, counted from A1. */
function cellAt(row: number, col: number): HTMLElement {
  const rows = document.querySelectorAll('tbody tr');
  const cell = rows[row]?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
  return cell as HTMLElement;
}

const viewport = () => document.querySelector('.og-grid-viewport') as HTMLElement;
const formulaBar = () => document.querySelector('.og-formula-input') as HTMLInputElement;

function editCell(row: number, col: number, text: string) {
  fireEvent.doubleClick(cellAt(row, col));
  const input = document.querySelector('.og-cell-editor') as HTMLInputElement;
  fireEvent.change(input, { target: { value: text } });
  fireEvent.keyDown(input, { key: 'Enter' });
}

/** The text of a cell; an empty cell is a dot. */
const textOf = (row: number, col: number) => cellAt(row, col).textContent || '.';

describe('the formulas that follow a move', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('opengrid:locale', 'en');
  });

  it('the total follows the block that moves', () => {
    render(<App />);
    editCell(12, 0, '1');
    editCell(13, 0, '2');
    editCell(14, 0, '3');
    editCell(15, 0, '=SUM(A13:A15)');
    // The total sits under the block and reads it: a six.
    expect(cellAt(15, 0).textContent).toContain('6');

    // Cut the block and paste it three rows lower.
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.mouseDown(cellAt(14, 0), { shiftKey: true });
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });
    fireEvent.mouseDown(cellAt(17, 0));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });

    // The total still sits under the block and reads where it stands now.
    expect(cellAt(15, 0).textContent).toContain('6');
    fireEvent.mouseDown(cellAt(15, 0));
    expect(formulaBar().value).toBe('=SUM(A18:A20)');
    // The cells moved once; the source stands empty.
    expect(cellAt(12, 0).textContent).toBe('');
    expect(cellAt(17, 0).textContent).toContain('1');

    // One undo takes the whole move back, formula and cells alike.
    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true });
    fireEvent.mouseDown(cellAt(15, 0));
    expect(formulaBar().value).toBe('=SUM(A13:A15)');
    expect(cellAt(17, 0).textContent).toBe('');
  });

  it('a formula that moves keeps what it read', () => {
    render(<App />);
    editCell(12, 0, '7');
    editCell(12, 1, '=A13');
    expect(cellAt(12, 1).textContent).toContain('7');

    // The formula moves three rows down; the cell it reads stays where it is.
    fireEvent.mouseDown(cellAt(12, 1));
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });
    fireEvent.mouseDown(cellAt(15, 1));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });

    // It still reads the same cell, and so still shows the seven.
    expect(cellAt(15, 1).textContent).toContain('7');
    fireEvent.mouseDown(cellAt(15, 1));
    expect(formulaBar().value).toBe('=A13');
    expect(textOf(12, 1)).toBe('.');
  });
});
