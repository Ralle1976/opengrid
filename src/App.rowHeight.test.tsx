import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { App } from './App';
import { ROW_HEIGHT } from './engine/gridDefaults';

/** The grid row of a sheet row, counted from A1. */
function sheetRow(row: number): HTMLElement {
  const tr = document.querySelector(`tbody tr[aria-rowindex="${row + 1}"]`);
  if (!tr) throw new Error(`no sheet row ${row}`);
  return tr as HTMLElement;
}

/** The handle on the lower edge of a row's head. */
function rowHandle(row: number): HTMLElement {
  const handle = sheetRow(row).querySelector('.og-row-resize');
  if (!handle) throw new Error(`no resize handle on row ${row}`);
  return handle as HTMLElement;
}

const heightOf = (row: number): string => sheetRow(row).style.height;

/** One drag of the handle: down, a few moves, up. */
function dragRow(row: number, by: number): void {
  fireEvent.mouseDown(rowHandle(row));
  fireEvent.mouseMove(window, { clientY: by / 2 });
  fireEvent.mouseMove(window, { clientY: by });
  fireEvent.mouseUp(window);
}

describe('the height of a row in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('draws every row at the default height until one is sized', () => {
    render(<App />);
    expect(heightOf(1)).toBe(`${ROW_HEIGHT}px`);
  });

  it('follows the drag of the handle and keeps the height', () => {
    render(<App />);
    dragRow(1, 30);
    expect(heightOf(1)).toBe(`${ROW_HEIGHT + 30}px`);
    // The rows beside it keep the default.
    expect(heightOf(2)).toBe(`${ROW_HEIGHT}px`);
  });

  it('takes a whole drag back in one step', () => {
    render(<App />);
    dragRow(1, 30);
    expect(heightOf(1)).toBe(`${ROW_HEIGHT + 30}px`);
    fireEvent.keyDown(document.querySelector('.og-grid-viewport') as HTMLElement, {
      key: 'z',
      ctrlKey: true,
    });
    expect(heightOf(1)).toBe(`${ROW_HEIGHT}px`);
  });

  it('fits the row to one line on a double click', () => {
    render(<App />);
    dragRow(1, 60);
    expect(heightOf(1)).toBe(`${ROW_HEIGHT + 60}px`);
    fireEvent.doubleClick(rowHandle(1));
    expect(heightOf(1)).toBe(`${ROW_HEIGHT}px`);
  });

  it('stops a drag at the smallest height a row may take', () => {
    render(<App />);
    dragRow(1, -100);
    expect(heightOf(1)).toBe('18px');
  });
});
