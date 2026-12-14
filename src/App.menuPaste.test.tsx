import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, waitFor } from '@testing-library/react';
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

/** The clipboard of the system the way a browser hands it out; jsdom has none of its own. */
function systemClipboard(readText: () => Promise<string>) {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { readText, writeText: vi.fn(() => Promise.resolve()) },
  });
}

/** Picks an entry of the context menu by its name. */
function pickMenuEntry(name: string) {
  const entry = Array.from(document.querySelectorAll('.og-context-item')).find(
    (item) => item.textContent === name
  );
  expect(entry).toBeDefined();
  fireEvent.click(entry as HTMLElement);
}

describe('the paste of the context menu in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('opengrid:locale', 'en');
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
  });

  it('writes a table that another program copied', async () => {
    systemClipboard(() => Promise.resolve('40\t41'));
    render(<App />);

    fireEvent.contextMenu(cellAt(5, 0));
    pickMenuEntry('Paste');

    await waitFor(() => expect(cellAt(5, 0).textContent).toContain('40'));
    expect(cellAt(5, 1).textContent).toContain('41');
  });

  it('takes what the system holds now over a copy of the grid that is older', async () => {
    systemClipboard(() => Promise.resolve('77'));
    render(<App />);
    editCell(0, 0, '5');
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.keyDown(viewport(), { key: 'c', ctrlKey: true });

    fireEvent.contextMenu(cellAt(6, 2));
    pickMenuEntry('Paste');

    await waitFor(() => expect(cellAt(6, 2).textContent).toContain('77'));
  });

  it('falls back on the copy of the grid when the browser refuses the read', async () => {
    systemClipboard(() => Promise.reject(new Error('The read was refused.')));
    render(<App />);
    editCell(0, 0, '=1+2');
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.keyDown(viewport(), { key: 'c', ctrlKey: true });

    fireEvent.contextMenu(cellAt(6, 2));
    pickMenuEntry('Paste');

    // The copy of the grid keeps the formula, which a paste of text would lose.
    await waitFor(() => expect(cellAt(6, 2).textContent).toContain('3'));
    fireEvent.mouseDown(cellAt(6, 2));
    const formulaBar = document.querySelector('.og-formula-input') as HTMLInputElement;
    expect(formulaBar.value).toBe('=1+2');
  });

  it('is one step of the undo history', async () => {
    systemClipboard(() => Promise.resolve('40\t41'));
    render(<App />);
    // The row holds two cells of the sample; the undo has to bring exactly those back.
    const before = [cellAt(5, 0).textContent, cellAt(5, 1).textContent];

    fireEvent.contextMenu(cellAt(5, 0));
    pickMenuEntry('Paste');
    await waitFor(() => expect(cellAt(5, 1).textContent).toContain('41'));

    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true });
    expect([cellAt(5, 0).textContent, cellAt(5, 1).textContent]).toEqual(before);
  });
});
