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

const fillButton = () =>
  document.querySelector('button[aria-label="Fill colour"]') as HTMLButtonElement;

describe('cell colours and wrap in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('paints the selected cell from the fill palette and clears it again', () => {
    render(<App />);
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.click(fillButton());
    const swatch = document.querySelector('button[title="#FFF2CC"]') as HTMLButtonElement;
    expect(swatch).not.toBeNull();
    fireEvent.click(swatch);
    expect(cellAt(0, 0).style.backgroundColor).toBe('rgb(255, 242, 204)');
    // The palette closes after a pick, the way a colour chooser does its one job.
    expect(document.querySelector('.og-color-pop')).toBeNull();

    fireEvent.click(fillButton());
    const reset = document.querySelector('button[aria-label="No fill"]') as HTMLButtonElement;
    fireEvent.click(reset);
    expect(cellAt(0, 0).style.backgroundColor).toBe('');
  });

  it('wraps the selected cell through the wrap toggle', () => {
    render(<App />);
    fireEvent.mouseDown(cellAt(0, 0));
    const wrap = document.querySelector('button[aria-label="Wrap text"]') as HTMLButtonElement;
    expect(wrap.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(wrap);
    expect(wrap.getAttribute('aria-pressed')).toBe('true');
    expect(cellAt(0, 0).classList.contains('og-cell-wrap')).toBe(true);
    fireEvent.click(wrap);
    expect(cellAt(0, 0).classList.contains('og-cell-wrap')).toBe(false);
  });
});
