import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from './App';

/**
 * The names beside the Name Box: defined from its list, listed there, and refused in a
 * sentence at the field they were typed in. The app opens the sample ledger, whose column B
 * holds the five planned figures in rows 3 to 7, 17,150 together; row 9 is empty, and the
 * second sheet is the Summary.
 */

const nameBox = (): HTMLInputElement =>
  screen.getByLabelText('Name box: defined name, cell address or range') as HTMLInputElement;
const grid = (): HTMLElement => screen.getByRole('grid');
const listButton = (): HTMLElement => screen.getByRole('button', { name: 'Defined names' });
const notice = (): string => document.querySelector('.og-notice-text')?.textContent ?? '';
/** The dialog of the names, list or form; the welcome card of the first visit is a dialog too. */
const panel = (): HTMLElement => document.querySelector('.og-names-panel') as HTMLElement;
const problem = (): string => panel().querySelector('.og-names-problem')?.textContent ?? '';

function cellAt(row: number, col: number): HTMLElement {
  const cell = document.querySelectorAll('tbody tr')[row]?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
  return cell as HTMLElement;
}

/** Drags a selection from one cell to another. */
function selectCells(from: [number, number], to: [number, number]): void {
  fireEvent.mouseDown(cellAt(from[0], from[1]));
  fireEvent.mouseEnter(cellAt(to[0], to[1]));
  fireEvent.mouseUp(document.body);
}

function editCell(row: number, col: number, text: string): void {
  fireEvent.doubleClick(cellAt(row, col));
  const input = document.querySelector('.og-cell-editor') as HTMLInputElement;
  fireEvent.change(input, { target: { value: text } });
  fireEvent.keyDown(input, { key: 'Enter' });
}

/** Types into the Name Box and confirms it with Enter. */
function jumpTo(text: string): void {
  fireEvent.change(nameBox(), { target: { value: text } });
  fireEvent.keyDown(nameBox(), { key: 'Enter' });
}

function fill(label: string, text: string): void {
  fireEvent.change(within(panel()).getByLabelText(label), { target: { value: text } });
}

const save = (): void => {
  fireEvent.click(within(panel()).getByRole('button', { name: 'Save' }));
};

function renderSampleApp() {
  render(<App />);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

/** Defines a name for the selected cells, from the list beside the Name Box. */
function defineSelection(name: string): void {
  fireEvent.click(listButton());
  fireEvent.click(screen.getByRole('menuitem', { name: 'Define a name…' }));
  fill('Name', name);
  save();
}

describe('names beside the Name Box', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('defines a name for the selected cells, which the Name Box shows and a formula reads', () => {
    renderSampleApp();
    selectCells([2, 1], [6, 1]);

    defineSelection('Planned');

    expect(panel()).toBeNull();
    expect(notice()).toBe('The name "Planned" is defined.');
    // The selected cells are called by their name now, not by their address.
    expect(nameBox().value).toBe('Planned');

    editCell(8, 1, '=SUM(Planned)');
    expect(cellAt(8, 1).textContent).toBe('17150');
  });

  it('lists the names, and goes to their cells', () => {
    renderSampleApp();
    selectCells([2, 1], [6, 1]);
    defineSelection('Planned');
    jumpTo('A1');
    expect(nameBox().value).toBe('A1');

    fireEvent.click(listButton());
    const entry = screen.getByRole('menuitem', { name: 'Planned' });
    // The tip of an entry says what the name stands for.
    expect(entry.getAttribute('title')).toContain('!$B$3:$B$7');
    fireEvent.click(entry);

    expect(screen.queryByRole('menu')).toBeNull();
    expect(nameBox().value).toBe('Planned');
    // Five cells are selected, the one with the cursor counted in.
    expect(document.querySelectorAll('td.og-cell.is-in-range').length).toBe(4);
    expect(document.querySelectorAll('td.og-cell.is-active').length).toBe(1);
  });

  it('refuses a name that breaks a rule, in a sentence at the field it was typed in', () => {
    renderSampleApp();
    selectCells([2, 1], [6, 1]);
    defineSelection('Planned');

    fireEvent.click(listButton());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Define a name…' }));
    fill('Name', 'Net');

    // What a name stands for first, with the name itself in order; then the name.
    const tries: [field: string, typed: string, sentence: string][] = [
      ['Refers to', '   ', 'The name needs cells, a value or a formula to stand for.'],
      ['Refers to', 'SUM(B:B)', 'A name cannot stand for whole columns; name the cells instead.'],
      ['Refers to', '=SUM(', '"Net" cannot stand for this: it is not a formula, a value or a range of cells.'],
      ['Name', '   ', 'The name is missing: type what the cells, the value or the formula should be called.'],
      ['Name', 'B7', '"B7" spells a cell address, so it cannot be a name.'],
      ['Name', 'planned', '"planned" is already in use in this scope.'],
      ['Name', 'n'.repeat(256), 'A name cannot be longer than 255 characters.'],
    ];
    for (const [field, typed, sentence] of tries) {
      fill(field, typed);
      save();
      expect(problem()).toBe(sentence);
      // The form stays open, with the refused field marked and under the keys.
      const refused = within(panel()).getByLabelText(field);
      expect(refused.getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(refused);
    }

    fireEvent.click(within(panel()).getByRole('button', { name: 'Cancel' }));
    expect(panel()).toBeNull();
    fireEvent.keyDown(window, { key: 'F3', ctrlKey: true });
    // Nothing of what was refused became a name.
    expect(document.querySelectorAll('tr[data-name]').length).toBe(1);
  });

  it('goes to the cells of a name on another sheet when it is typed into the Name Box', () => {
    renderSampleApp();
    fireEvent.click(screen.getByRole('tab', { name: /Summary/i }));
    selectCells([0, 0], [1, 1]);
    defineSelection('TopLeft');

    fireEvent.click(screen.getByRole('tab', { name: /Operating Ledger/i }));
    expect(nameBox().value).not.toBe('TopLeft');

    jumpTo('topleft');

    expect(screen.getByRole('tab', { name: /Summary/i }).getAttribute('aria-selected')).toBe('true');
    expect(nameBox().value).toBe('TopLeft');
    expect(document.querySelector('td.og-cell.is-active')?.textContent).toBe('Executive Summary (Cross-Sheet)');
  });

  it('opens the list from the keys, and gives the focus back to the grid when a dialog closes', () => {
    render(<App />);
    const button = listButton();
    button.focus();
    fireEvent.keyDown(button, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Define a name…' }));

    fireEvent.keyDown(document.activeElement ?? window, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(button);

    grid().focus();
    fireEvent.keyDown(window, { key: 'F3', ctrlKey: true });
    expect(screen.getByText('No name yet. Select cells and define a name for them.')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(grid());
  });

  it('says it all in the language of the interface', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Language: English' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Deutsch' }));

    fireEvent.keyDown(window, { key: 'F3', ctrlKey: true });
    expect(screen.getByRole('dialog', { name: 'Definierte Namen' })).toBeTruthy();
    expect(screen.getByText('Noch kein Name. Wählen Sie Zellen und definieren Sie einen Namen dafür.')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });

    fireEvent.click(screen.getByRole('button', { name: 'Definierte Namen' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Namen definieren …' }));
    fill('Name', 'B7');
    fireEvent.click(within(panel()).getByRole('button', { name: 'Speichern' }));
    expect(problem()).toBe('„B7“ ist eine Zelladresse und kann daher kein Name sein.');
  });
});
