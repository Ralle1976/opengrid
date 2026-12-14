import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';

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

describe('a cut that waits for its paste', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('opengrid:locale', 'en');
  });

  it('keeps the cells until the paste moves them in one step', () => {
    render(<App />);
    editCell(12, 0, '7');
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });

    // The cut marks its source: the cells stay.
    expect(cellAt(12, 0).textContent).toContain('7');

    fireEvent.mouseDown(cellAt(14, 2));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(cellAt(14, 2).textContent).toContain('7');
    expect(cellAt(12, 0).textContent).toBe('');

    // The move is one step: one undo brings the cells home.
    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true });
    expect(cellAt(12, 0).textContent).toContain('7');
    expect(cellAt(14, 2).textContent).toBe('');
  });

  it('breaks on Escape, and the paste stays a copy', () => {
    render(<App />);
    editCell(12, 0, '9');
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });
    fireEvent.keyDown(viewport(), { key: 'Escape' });

    fireEvent.mouseDown(cellAt(14, 2));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(cellAt(14, 2).textContent).toContain('9');
    expect(cellAt(12, 0).textContent).toContain('9');
  });

  it('breaks when a new copy takes the cut away, and the paste stays a copy', () => {
    render(<App />);
    editCell(12, 0, '7');
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });

    // A new copy takes the marching outline off; the paste of it stays a copy.
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.keyDown(viewport(), { key: 'c', ctrlKey: true });
    fireEvent.mouseDown(cellAt(14, 2));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(cellAt(14, 2).textContent).toContain('7');
    expect(cellAt(12, 0).textContent).toContain('7');
  });

  it('breaks when an undo takes the cells the cut points at back', () => {
    render(<App />);
    editCell(12, 0, '7');
    editCell(14, 2, '8');
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });

    // An undo may change the cells a cut points at, so the cut goes with it: the
    // paste of what remains stays a copy, and the source keeps its cells.
    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true });
    expect(cellAt(14, 2).textContent).toBe('');
    fireEvent.mouseDown(cellAt(16, 2));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(cellAt(16, 2).textContent).toContain('7');
    expect(cellAt(12, 0).textContent).toContain('7');
  });

  it('breaks when a cell of the source is written to', () => {
    render(<App />);
    editCell(0, 0, '3');
    editCell(1, 0, '4');
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.mouseDown(cellAt(1, 0), { shiftKey: true });
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });

    // An edit inside the source takes the marching outline off and keeps the cells.
    editCell(1, 0, 'new');
    fireEvent.mouseDown(cellAt(3, 0));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(cellAt(3, 0).textContent).toContain('3');
    expect(cellAt(0, 0).textContent).toContain('3');
    expect(cellAt(1, 0).textContent).toContain('new');
  });

  it('keeps the cut when a cell of the source is opened and left as it was', () => {
    render(<App />);
    editCell(12, 0, '7');
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });

    // A commit that writes nothing is no write: the cut still waits.
    fireEvent.doubleClick(cellAt(12, 0));
    const input = document.querySelector('.og-cell-editor') as HTMLInputElement;
    fireEvent.keyDown(input, { key: 'Enter' });

    fireEvent.mouseDown(cellAt(14, 2));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(cellAt(14, 2).textContent).toContain('7');
    expect(cellAt(12, 0).textContent).toBe('');
  });

  it('ends the cut when a paste special lands on the source itself, and the source keeps its cell', () => {
    render(<App />);
    editCell(12, 0, '5');
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });

    fireEvent.contextMenu(cellAt(12, 0));
    const entry = Array.from(document.querySelectorAll('.og-context-item')).find(
      (item) => item.textContent === 'Paste Special…'
    );
    expect(entry).toBeDefined();
    fireEvent.click(entry as HTMLElement);
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    fireEvent.click(dialog.querySelector('input[type="radio"][value="values"]') as HTMLElement);
    fireEvent.click(dialog.querySelector('button[type="submit"]') as HTMLElement);

    // The paste special landed on the source itself: that is a move onto its own place,
    // which changes nothing and ends the cut. The next paste stays a copy.
    fireEvent.mouseDown(cellAt(14, 2));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(cellAt(14, 2).textContent).toContain('5');
    expect(cellAt(12, 0).textContent).toContain('5');
  });

  it('breaks when an example of the function guide is written into the source', () => {
    render(<App />);
    editCell(12, 0, '7');
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });

    fireEvent.click(screen.getByRole('button', { name: 'Function guide' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Insert example' })[0]);

    // The example was written into the source, so the paste stays a copy.
    fireEvent.mouseDown(cellAt(14, 2));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(cellAt(14, 2).textContent).toContain('7');
    expect(cellAt(12, 0).textContent).not.toBe('');
  });
});
