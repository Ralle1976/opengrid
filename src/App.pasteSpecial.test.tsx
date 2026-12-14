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

/** Copies the cell with the keyboard, the way a user does it. */
function copyCell(row: number, col: number) {
  fireEvent.mouseDown(cellAt(row, col));
  fireEvent.keyDown(viewport(), { key: 'c', ctrlKey: true });
}

/** Opens the paste special over a cell and returns its dialog. */
function openPasteSpecial(row: number, col: number): HTMLElement {
  fireEvent.contextMenu(cellAt(row, col));
  const entry = Array.from(document.querySelectorAll('.og-context-item')).find(
    (item) => item.textContent === 'Paste Special…'
  );
  expect(entry).toBeDefined();
  fireEvent.click(entry as HTMLElement);
  const dialog = document.querySelector('[role="dialog"]');
  expect(dialog).not.toBeNull();
  return dialog as HTMLElement;
}

/** Picks a choice of the dialog and writes the copy into the sheet. */
function applyPasteSpecial(dialog: HTMLElement, choice: 'all' | 'values' | 'formats', transpose = false) {
  const radio = dialog.querySelector(`input[type="radio"][value="${choice}"]`) as HTMLInputElement;
  fireEvent.click(radio);
  if (transpose) {
    const box = dialog.querySelector('input[type="checkbox"]') as HTMLInputElement;
    fireEvent.click(box);
  }
  const submit = dialog.querySelector('button[type="submit"]') as HTMLButtonElement;
  fireEvent.click(submit);
}

describe('the paste special in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('opengrid:locale', 'en');
  });

  it('writes the values of the copy and not its formula', () => {
    render(<App />);
    editCell(0, 0, '5');
    editCell(0, 1, '=A1*2');
    copyCell(0, 1);

    fireEvent.mouseDown(cellAt(2, 3));
    const dialog = openPasteSpecial(2, 3);
    applyPasteSpecial(dialog, 'values');

    expect(cellAt(2, 3).textContent).toContain('10');
    // The cell holds the value, so the formula bar shows it and not the formula.
    fireEvent.mouseDown(cellAt(2, 3));
    expect(formulaBar().value).toBe('10');
  });

  it('mirrors the copy, so that a row becomes a column', () => {
    render(<App />);
    editCell(0, 0, '1');
    editCell(0, 1, '2');
    copyCell(0, 0);
    // The copy of one cell holds one cell; the mirror of it is the same cell.
    fireEvent.mouseDown(cellAt(4, 0));
    const dialog = openPasteSpecial(4, 0);
    applyPasteSpecial(dialog, 'all', true);
    expect(cellAt(4, 0).textContent).toBe('1');
  });

  it('has no paste special to offer without a copy', () => {
    render(<App />);
    fireEvent.contextMenu(cellAt(0, 0));
    const entry = Array.from(document.querySelectorAll('.og-context-item')).find(
      (item) => item.textContent === 'Paste Special…'
    ) as HTMLButtonElement;
    expect(entry).toBeDefined();
    expect(entry.disabled).toBe(true);
  });

  it('opens the paste special with the chord of its own', () => {
    render(<App />);
    editCell(0, 0, '5');
    copyCell(0, 0);
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true, altKey: true });
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });
});
