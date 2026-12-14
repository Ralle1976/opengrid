import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { App } from './App';

function cellAt(row: number, col: number): HTMLElement {
  const rows = document.querySelectorAll('tbody tr');
  const cell = rows[row]?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
  return cell as HTMLElement;
}

const mergeButton = () => document.querySelector('button[aria-label="Merge cells"]') as HTMLButtonElement;

describe('merged cells in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  const select2x2 = () => {
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.mouseEnter(cellAt(1, 1));
    fireEvent.mouseUp(document.body);
  };

  it('renders the selection as one block and splits it again on a second click', () => {
    render(<App />);
    const tdsBefore = document.querySelectorAll('tbody td').length;
    select2x2();
    fireEvent.click(mergeButton());

    const merged = document.querySelectorAll('td[colspan="2"][rowspan="2"]');
    expect(merged).toHaveLength(1);
    // The anchor renders itself; the three covered cells leave the DOM.
    expect(document.querySelectorAll('tbody td').length).toBe(tdsBefore - 3);
    expect(mergeButton().getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(mergeButton());
    expect(document.querySelectorAll('td[colspan="2"]')).toHaveLength(0);
    expect(document.querySelectorAll('tbody td').length).toBe(tdsBefore);
  });

  it('explains itself when the selection is a single cell', () => {
    render(<App />);
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.mouseUp(document.body);
    fireEvent.click(mergeButton());
    expect(document.body.textContent).toContain('at least two cells');
  });
});
