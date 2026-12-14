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
const formulaBar = () => document.querySelector('.og-formula-input') as HTMLInputElement;

function editCell(row: number, col: number, text: string) {
  fireEvent.doubleClick(cellAt(row, col));
  const input = document.querySelector('.og-cell-editor') as HTMLInputElement;
  fireEvent.change(input, { target: { value: text } });
  fireEvent.keyDown(input, { key: 'Enter' });
}

/** Opens the paste special over the cell the user clicked and returns its dialog. */
function openPasteSpecial(row: number, col: number): HTMLElement {
  fireEvent.mouseDown(cellAt(row, col));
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
function applyPasteSpecial(dialog: HTMLElement, choice: 'all' | 'values' | 'formats') {
  const radio = dialog.querySelector(`input[type="radio"][value="${choice}"]`) as HTMLInputElement;
  fireEvent.click(radio);
  const submit = dialog.querySelector('button[type="submit"]') as HTMLButtonElement;
  fireEvent.click(submit);
}

/** Writes `a b` into `B13:C13` and `c d` into `B14:C14`. */
function seedBlock() {
  editCell(12, 1, 'a');
  editCell(12, 2, 'b');
  editCell(13, 1, 'c');
  editCell(13, 2, 'd');
}

/** Cuts the block over `B13:C14`. */
function cutBlock() {
  fireEvent.mouseDown(cellAt(12, 1));
  fireEvent.mouseDown(cellAt(13, 2), { shiftKey: true });
  fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });
}

/** Rows 13 and 14 over the columns A to D; an empty cell is a dot. */
const blockAround = () =>
  [12, 13].map((row) => [0, 1, 2, 3].map((col) => cellAt(row, col).textContent || '.').join(' '));

/** What the banner above the grid says. */
const noticeText = (): string => document.querySelector('.og-notice-text')?.textContent ?? '';

describe('what a move does with its source', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('opengrid:locale', 'en');
  });

  it('keeps every cell when the block moves beside its own source', () => {
    render(<App />);
    seedBlock();
    cutBlock();

    // One column to the left: the second column of the block lands on its own first.
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(blockAround()).toEqual(['a b . .', 'c d . .']);

    // One undo brings the block home.
    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true });
    expect(blockAround()).toEqual(['. a b .', '. c d .']);
  });

  it('moves the block when the paste lands on its own source', () => {
    render(<App />);
    seedBlock();
    cutBlock();

    // One column to the right: the paste starts inside the source of the cut.
    fireEvent.mouseDown(cellAt(12, 2));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(blockAround()).toEqual(['. . a b', '. . c d']);
  });

  it('draws one outline around the source, and none after the move', () => {
    render(<App />);
    seedBlock();
    cutBlock();

    // Each cell of the source carries only the sides that face out of the block.
    const sidesOf = (row: number, col: number) =>
      ['top', 'left', 'bottom', 'right'].filter((side) => cellAt(row, col).classList.contains(`is-cut-${side}`));
    expect(sidesOf(12, 1)).toEqual(['top', 'left']);
    expect(sidesOf(12, 2)).toEqual(['top', 'right']);
    expect(sidesOf(13, 1)).toEqual(['left', 'bottom']);
    expect(sidesOf(13, 2)).toEqual(['bottom', 'right']);
    expect(cellAt(12, 0).classList.contains('is-cut-source')).toBe(false);

    fireEvent.mouseDown(cellAt(16, 0));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    for (const [row, col] of [
      [12, 1],
      [12, 2],
      [13, 1],
      [13, 2],
    ]) {
      expect(cellAt(row, col).classList.contains('is-cut-source')).toBe(false);
    }
  });

  it('takes the look off the source when the cells move', () => {
    render(<App />);
    editCell(12, 0, 'b');
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.click(screen.getByTitle('Bold'));
    expect(cellAt(12, 0).style.fontWeight).toBe('600');

    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });
    fireEvent.mouseDown(cellAt(14, 2));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    // The look went with the cell; the source stands plain.
    expect(cellAt(14, 2).style.fontWeight).toBe('600');
    expect(cellAt(12, 0).style.fontWeight).not.toBe('600');

    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true });
    expect(cellAt(12, 0).style.fontWeight).toBe('600');
    expect(cellAt(14, 2).style.fontWeight).not.toBe('600');
  });

  it('moves the chosen aspects of a cut and empties the source', () => {
    render(<App />);
    editCell(12, 0, '5');
    editCell(12, 1, '=A13*2');
    fireEvent.mouseDown(cellAt(12, 1));
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });

    // The paste special over a far cell moves the cut with the aspect the user chose:
    // the landing holds the value the formula evaluated to, not the formula.
    const dialog = openPasteSpecial(14, 2);
    applyPasteSpecial(dialog, 'values');
    expect(cellAt(14, 2).textContent).toContain('10');
    fireEvent.mouseDown(cellAt(14, 2));
    expect(formulaBar().value).toBe('10');
    expect(cellAt(12, 1).textContent).toBe('');

    // The move was one step: one undo brings the formula home and clears the landing.
    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true });
    expect(cellAt(12, 1).textContent).toContain('10');
    expect(cellAt(14, 2).textContent).toBe('');
  });

  it('moves the look alone when the paste special asks for the look', () => {
    render(<App />);
    editCell(12, 0, 'b');
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.click(screen.getByTitle('Bold'));
    expect(cellAt(12, 0).style.fontWeight).toBe('600');
    editCell(14, 2, 'keep');

    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });
    const dialog = openPasteSpecial(14, 2);
    applyPasteSpecial(dialog, 'formats');

    // The landing kept its content and took the look; the source stands empty and plain.
    expect(cellAt(14, 2).textContent).toContain('keep');
    expect(cellAt(14, 2).style.fontWeight).toBe('600');
    expect(cellAt(12, 0).textContent).toBe('');
    expect(cellAt(12, 0).style.fontWeight).not.toBe('600');
  });

  it('leaves the cells between the source and the landing standing', () => {
    render(<App />);
    editCell(12, 0, 'top');
    editCell(13, 0, 'between');
    editCell(14, 0, 'neighbour');
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });

    // Rows down its own column: only the source gives up its cell.
    const column = () => [12, 13, 14, 17].map((row) => cellAt(row, 0).textContent || '.');
    fireEvent.mouseDown(cellAt(17, 0));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(column()).toEqual(['.', 'between', 'neighbour', 'top']);

    // One undo takes the move back and touches nothing else.
    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true });
    expect(column()).toEqual(['top', 'between', 'neighbour', '.']);
  });

  it('completes the move when a paste special lands on the source of the cut', () => {
    render(<App />);
    seedBlock();
    cutBlock();

    const dialog = openPasteSpecial(12, 2);
    applyPasteSpecial(dialog, 'values');
    expect(blockAround()).toEqual(['. . a b', '. . c d']);

    // No cut stands after the move: the next paste is a copy.
    fireEvent.mouseDown(cellAt(16, 0));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(cellAt(16, 0).textContent).toContain('a');
    expect(cellAt(12, 2).textContent).toContain('a');
  });

  it('lets a formula beside the move follow the cell it reads', () => {
    render(<App />);
    editCell(12, 0, '=B13*2');
    editCell(12, 1, '5');
    fireEvent.mouseDown(cellAt(12, 1));
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });

    fireEvent.mouseDown(cellAt(12, 4));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(cellAt(12, 4).textContent).toContain('5');
    fireEvent.mouseDown(cellAt(12, 0));
    expect(formulaBar().value).toBe('=E13*2');
    expect(cellAt(12, 0).textContent).toContain('10');

    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true });
    fireEvent.mouseDown(cellAt(12, 0));
    expect(formulaBar().value).toBe('=B13*2');
  });

  it('refuses a cut over a wider selection and lets the cut stand', () => {
    render(<App />);
    seedBlock();
    cutBlock();

    // The selection covers 4 × 4 cells and the cut writes 2 × 2: the move is refused
    // with the sentence the interface shows, the cut stays armed, and nothing is
    // written or emptied.
    fireEvent.mouseDown(cellAt(12, 0));
    fireEvent.mouseDown(cellAt(15, 3), { shiftKey: true });
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(noticeText()).toContain('own size');
    expect(blockAround()).toEqual(['. a b .', '. c d .']);
    expect(cellAt(12, 1).classList.contains('is-cut-source')).toBe(true);

    // A single cell anchors the whole block, once; one undo takes the move back.
    fireEvent.mouseDown(cellAt(16, 0));
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(
      [16, 17].map((row) => [0, 1, 2].map((col) => cellAt(row, col).textContent || '.').join(' '))
    ).toEqual(['a b .', 'c d .']);
    expect(cellAt(12, 1).textContent).toBe('');
    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true });
    expect(cellAt(12, 1).textContent).toBe('a');
  });
});
