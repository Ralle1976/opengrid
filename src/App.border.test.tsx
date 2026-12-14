import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { App } from './App';

function cellAt(row: number, col: number): HTMLElement {
  const rows = document.querySelectorAll('tbody tr');
  const cell = rows[row]?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
  return cell as HTMLElement;
}

const allButton = () => document.querySelector('button[aria-label="All borders"]') as HTMLButtonElement;
const outerButton = () => document.querySelector('button[aria-label="Outer borders"]') as HTMLButtonElement;
const noneButton = () => document.querySelector('button[aria-label="No borders"]') as HTMLButtonElement;

describe('cell borders in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('boxes the selected range from the outer-border button', () => {
    render(<App />);
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.mouseEnter(cellAt(1, 1));
    fireEvent.mouseUp(document.body);
    fireEvent.click(outerButton());
    expect(cellAt(0, 0).style.borderTop).toBe('1px solid rgb(89, 89, 89)');
    expect(cellAt(0, 0).style.borderLeft).toBe('1px solid rgb(89, 89, 89)');
    expect(cellAt(1, 1).style.borderBottom).toBe('1px solid rgb(89, 89, 89)');
    expect(cellAt(1, 1).style.borderRight).toBe('1px solid rgb(89, 89, 89)');
    // Inner edges stay quiet: no top on the second row, no left on the second column.
    expect(cellAt(1, 1).style.borderTop).toBe('');
    expect(cellAt(1, 1).style.borderLeft).toBe('');
  });

  it('draws all borders on every cell of the selection and clears them again', () => {
    render(<App />);
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.mouseEnter(cellAt(1, 1));
    fireEvent.mouseUp(document.body);
    fireEvent.click(allButton());
    expect(cellAt(0, 1).style.borderTop).toBe('1px solid rgb(89, 89, 89)');
    // Two neighbours share one line: the left cell's right edge wins over this cell's left.
    expect(cellAt(0, 1).style.borderLeft).toBe('');
    expect(cellAt(1, 1).style.borderTop).toBe('');
    expect(cellAt(0, 0).style.borderBottom).toBe('1px solid rgb(89, 89, 89)');
    fireEvent.click(noneButton());
    expect(cellAt(0, 0).style.borderTop).toBe('');
    expect(cellAt(1, 1).style.borderBottom).toBe('');
  });
});
