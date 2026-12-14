import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from './App';

/**
 * The manager of the defined names behind Ctrl+F3: what it lists, how a name is changed
 * and taken away, and what becomes of the formulas that read it. The app opens the sample
 * ledger, whose column B holds the five planned figures in rows 3 to 7, 17,150 together;
 * row 9 is empty, and the second sheet is the Summary.
 */

const grid = (): HTMLElement => screen.getByRole('grid');
const manager = (): HTMLElement => screen.getByRole('dialog', { name: 'Defined names' });
const listButton = (): HTMLElement => screen.getByRole('button', { name: 'Defined names' });
/** The form of a name; the list of names has its own role and name. */
const form = (): HTMLElement => document.querySelector('.og-names-panel') as HTMLElement;
const question = (): string => manager().querySelector('p[role="alert"]')?.textContent ?? '';

function cellAt(row: number, col: number): HTMLElement {
  const cell = document.querySelectorAll('tbody tr')[row]?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
  return cell as HTMLElement;
}

/** The row of a name of the workbook in the list of the manager. */
function rowOf(name: string): HTMLElement {
  const row = document.querySelector<HTMLElement>(`tr[data-name="${name}"][data-sheet=""]`);
  if (!row) throw new Error(`no row for the name ${name}`);
  return row;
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
  const box = screen.getByLabelText('Name box: defined name, cell address or range');
  fireEvent.change(box, { target: { value: text } });
  fireEvent.keyDown(box, { key: 'Enter' });
}

function fill(label: string, text: string): void {
  fireEvent.change(within(form()).getByLabelText(label), { target: { value: text } });
}

const save = (): void => {
  fireEvent.click(within(form()).getByRole('button', { name: 'Save' }));
};

/** Defines a name for the selected cells, from the list beside the Name Box. */
function defineSelection(name: string): void {
  fireEvent.click(listButton());
  fireEvent.click(screen.getByRole('menuitem', { name: 'Define a name…' }));
  fill('Name', name);
  save();
}

const openManager = (): void => {
  fireEvent.keyDown(window, { key: 'F3', ctrlKey: true });
};

function renderSampleApp() {
  render(<App />);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

describe('the manager of the names', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('opens with Ctrl+F3, and follows a name through its renaming', () => {
    renderSampleApp();
    selectCells([2, 1], [6, 1]);
    defineSelection('Planned');
    editCell(8, 1, '=SUM(Planned)');

    openManager();
    // A name without a sheet of its own counts for the whole workbook, and is worth nothing by itself.
    expect(rowOf('Planned').querySelector('.og-names-scope')?.textContent).toBe('Workbook');
    expect(rowOf('Planned').querySelector('.og-names-refers')?.textContent).toContain('!$B$3:$B$7');
    expect(rowOf('Planned').querySelectorAll('td')[1].textContent).toBe('—');

    fireEvent.click(screen.getByRole('button', { name: 'Delete Planned' }));
    expect(question()).toBe('Delete the name "Planned"? One formula reads it and shows #NAME? from then on.');
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }));

    fireEvent.click(screen.getByRole('button', { name: 'Edit Planned' }));
    expect((within(form()).getByLabelText('Name') as HTMLInputElement).value).toBe('Planned');
    fill('Name', 'Budget');
    fill('Comment', 'the plan of the quarter');
    save();

    // Back in the list: the row goes by its new name, and the keys are on that row.
    expect(document.querySelector('tr[data-name="Planned"]')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit Budget' }));
    expect(rowOf('Budget').querySelector('.og-names-comment')?.textContent).toBe('the plan of the quarter');

    // The formula that read the name reads it under its new letters.
    fireEvent.keyDown(window, { key: 'Escape' });
    jumpTo('B9');
    expect((document.querySelector('.og-formula-input') as HTMLInputElement).value).toBe('=SUM(Budget)');
    expect(cellAt(8, 1).textContent).toBe('17150');
  });

  it('asks before a name is taken away, counts the formulas that break, and Undo brings it back', () => {
    renderSampleApp();
    selectCells([2, 1], [6, 1]);
    defineSelection('Planned');
    editCell(8, 1, '=SUM(Planned)');
    editCell(8, 2, '=Planned*2');
    openManager();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Planned' }));
    expect(question()).toBe('Delete the name "Planned"? 2 formulas read it and show #NAME? from then on.');
    // "Keep" is what the keys reach first, and they go back to where they came from.
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep' }));
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
    expect(screen.queryByRole('button', { name: 'Keep' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Delete Planned' }));

    // Escape answers the question with "keep"; only the next Escape closes the list.
    fireEvent.click(screen.getByRole('button', { name: 'Delete Planned' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'Keep' })).toBeNull();
    expect(manager()).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Planned' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(document.querySelector('tr[data-name="Planned"]')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'New name' }));

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.querySelector('.og-names-panel')).toBeNull();
    expect(cellAt(8, 1).textContent).toBe('#NAME?');
    expect(cellAt(8, 2).textContent).toBe('#NAME?');

    fireEvent.keyDown(grid(), { key: 'z', ctrlKey: true });
    expect(cellAt(8, 1).textContent).toBe('17150');
    openManager();
    expect(rowOf('Planned')).toBeTruthy();
  });

  it('keeps a name to its sheet, where alone it is listed', () => {
    renderSampleApp();
    selectCells([2, 1], [6, 1]);
    fireEvent.click(listButton());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Define a name…' }));
    fill('Name', 'Figures');
    const scope = within(form()).getByLabelText('Scope') as HTMLSelectElement;
    const own = [...scope.options].find((option) => option.textContent === 'Sheet: Operating Ledger');
    fireEvent.change(scope, { target: { value: own?.value } });
    save();

    openManager();
    expect(document.querySelector('tr[data-name="Figures"] .og-names-scope')?.textContent).toBe(
      'Sheet: Operating Ledger'
    );
    // No formula reads it, so the question says so and leaves the count out.
    fireEvent.click(screen.getByRole('button', { name: 'Delete Figures' }));
    expect(question()).toBe('Delete the name "Figures"? No formula reads it.');
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
    fireEvent.keyDown(window, { key: 'Escape' });

    fireEvent.click(listButton());
    expect(screen.getByRole('menuitem', { name: 'Figures' })).toBeTruthy();
    fireEvent.keyDown(document.activeElement ?? window, { key: 'Escape' });

    // On another sheet the list beside the Name Box has no entry for it.
    fireEvent.click(screen.getByRole('tab', { name: /Summary/i }));
    fireEvent.click(listButton());
    expect(screen.queryByRole('menuitem', { name: 'Figures' })).toBeNull();
  });

  it('lists the names in one order: in the manager as beside the Name Box', () => {
    renderSampleApp();
    // The name of the workbook comes first by its letters, and is listed after the sheet's.
    selectCells([2, 1], [6, 1]);
    defineSelection('Alpha');
    selectCells([2, 1], [6, 1]);
    fireEvent.click(listButton());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Define a name…' }));
    fill('Name', 'Zeta');
    const scope = within(form()).getByLabelText('Scope') as HTMLSelectElement;
    const own = [...scope.options].find((option) => option.textContent === 'Sheet: Operating Ledger');
    fireEvent.change(scope, { target: { value: own?.value } });
    save();
    const listed = (): string[] =>
      [...document.querySelectorAll<HTMLElement>('tbody tr[data-name]')].map(
        (row) => row.dataset.name ?? ''
      );

    openManager();
    expect(listed()).toEqual(['Zeta', 'Alpha']);

    // On another sheet the name of the workbook comes first, and the other sheet's last.
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByRole('tab', { name: /Summary/i }));
    openManager();
    expect(listed()).toEqual(['Alpha', 'Zeta']);
  });

  it('gives a name to a value, and says that there are no cells to go to', () => {
    render(<App />);
    openManager();
    fireEvent.click(screen.getByRole('button', { name: 'New name' }));
    fill('Name', 'Answer');
    fill('Refers to', '=21*2');
    save();

    // A name may stand for a value alone; the list shows what it is worth.
    expect(rowOf('Answer').querySelectorAll('td')[1].textContent).toBe('42');
    fireEvent.keyDown(window, { key: 'Escape' });
    editCell(8, 1, '=Answer');
    expect(cellAt(8, 1).textContent).toBe('42');

    fireEvent.click(listButton());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Answer' }));
    expect(document.querySelector('.og-notice-text')?.textContent).toBe(
      'The name "Answer" stands for no cells to go to.'
    );
  });
});
