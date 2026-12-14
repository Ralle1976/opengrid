import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';
import { HEADER_HEIGHT, ROW_HEIGHT } from './engine/gridDefaults';

/**
 * The app opens the sample ledger, and that ledger is a table with a head row and
 * five rows of data - the shape the auto-filter works on.
 */

/** The body cell at a row and column, counted from A1. */
function cellAt(row: number, col: number): HTMLElement {
  const rows = document.querySelectorAll('tbody tr');
  const cell = rows[row]?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
  return cell as HTMLElement;
}

/** The grid row of a sheet row - also while a filter leaves out rows in front of it. */
function sheetRow(row: number): HTMLElement {
  const tr = document.querySelector(`tbody tr[aria-rowindex="${row + 1}"]`);
  if (!tr) throw new Error(`no sheet row ${row}`);
  return tr as HTMLElement;
}

function toolbarButton(label: string): HTMLElement {
  const findBtn = () =>
    [...document.querySelectorAll('.og-toolbar button')].find(
      (element) => element.getAttribute('aria-label') === label
    );
  let button = findBtn();
  if (!button) {
    const dataTab = document.querySelector('[data-ribbon-tab="data"]') as HTMLElement | null;
    if (dataTab) fireEvent.click(dataTab);
    button = findBtn();
  }
  if (!button) throw new Error(`no toolbar button ${label}`);
  return button as HTMLElement;
}

const rowTexts = (): string[] =>
  [...document.querySelectorAll('tbody tr')].map((row) => row.textContent ?? '');

/** The grid rows that are on screen, in their order; the row header carries the number. */
const shownRows = (): number[] =>
  [...document.querySelectorAll('tbody tr')].map(
    (row) => Number(row.getAttribute('aria-rowindex')) - 1
  );

const activeRow = (): number => {
  const cell = document.querySelector('td.og-cell.is-active');
  return Number(cell?.closest('tr')?.getAttribute('aria-rowindex')) - 1;
};

const viewport = (): HTMLElement =>
  document.querySelector('.og-grid-viewport') as HTMLElement;

const findCount = (): string => document.querySelector('.og-find-count')?.textContent ?? '';

function renderSampleApp() {
  render(<App />);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

describe('the auto-filter in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  /** Puts the filter on the ledger and unticks "Over" in the status column; tells how many rows went hidden. */
  function filterOutOver(): number {
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));
    const buttons = [...document.querySelectorAll('.og-filter-button')];
    fireEvent.click(buttons[5]);
    fireEvent.click(document.querySelectorAll('.og-filter-menu-list input')[2]);
    const foot = document.querySelector('.og-filter-menu-foot')?.textContent ?? '';
    return Number(/(\d+)/.exec(foot)?.[1]);
  }

  it('puts the filter on the block around the cursor', () => {
    renderSampleApp();
    // The cursor stands in the first row of data of the ledger.
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));

    // A button opens the list of the values in the head row of the range.
    const buttons = [...document.querySelectorAll('.og-filter-button')];
    expect(buttons.length).toBe(6);
  });

  it('hides the rows a value turns away', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));

    // The list of the status column opens in its head cell.
    const buttons = [...document.querySelectorAll('.og-filter-button')];
    fireEvent.click(buttons[5]);
    expect(document.querySelector('.og-filter-menu')).not.toBeNull();

    const boxes = [...document.querySelectorAll('.og-filter-menu-list input')] as HTMLInputElement[];
    const labels = [...document.querySelectorAll('.og-filter-menu-list span')].map(
      (span) => span.textContent ?? ''
    );
    // The block of the ledger starts with its title row, so the list holds the head
    // row of the table and the values below it.
    expect(labels).toEqual(['Status', 'On Budget', 'Over', 'Under Plan']);
    expect(boxes.every((box) => box.checked)).toBe(true);

    // Untick "Over": the rows that carry it leave the grid.
    fireEvent.click(boxes[2]);
    expect(rowTexts().some((text) => text.includes('Over'))).toBe(false);
    expect(rowTexts().some((text) => text.includes('On Budget'))).toBe(true);
    expect(rowTexts().some((text) => text.includes('Under Plan'))).toBe(true);
  });

  it('lets every row through again when the filter is taken off', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));
    fireEvent.click(toolbarButton('Filter'));
    expect(document.querySelectorAll('.og-filter-button').length).toBe(0);
  });

  it('steps the cursor over the hidden rows and counts the shown ones', () => {
    renderSampleApp();
    const hidden = filterOutOver();
    const rows = shownRows();

    // The row on screen in front of the hidden one: the cursor steps over the gap.
    const at = rows.findIndex((row, index) => rows[index + 1] > row + 1);
    expect(at).toBeGreaterThan(0);
    fireEvent.mouseDown(cellAt(at, 0));
    fireEvent.keyDown(viewport(), { key: 'ArrowDown' });
    expect(activeRow()).toBe(rows[at + 1]);
    fireEvent.keyDown(viewport(), { key: 'ArrowUp' });
    expect(activeRow()).toBe(rows[at]);

    // The status bar counts the rows of the table and the ones it still shows.
    const note = document.querySelector('.og-filter-note')?.textContent ?? '';
    const [, shown, total] = /^(\d+) of (\d+) rows shown$/.exec(note) ?? [];
    expect(Number(total) - Number(shown)).toBe(hidden);
  });

  it('keeps the cells of a hidden row when the selection is cleared', () => {
    renderSampleApp();
    filterOutOver();
    const rows = shownRows();

    // From the head of the table to the last row of the sheet: the selection runs over
    // the hidden rows as well.
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.mouseDown(cellAt(rows.length - 1, 5), { shiftKey: true });
    fireEvent.keyDown(viewport(), { key: 'Delete' });

    // Off goes the filter: the rows that were hidden still carry their text.
    fireEvent.click(toolbarButton('Filter'));
    expect(rowTexts().some((text) => text.includes('Over'))).toBe(true);
    expect(rowTexts().some((text) => text.includes('On Budget'))).toBe(false);
  });

  it('keeps a hidden row out of the search and out of replace all', () => {
    renderSampleApp();
    filterOutOver();
    fireEvent.click(document.querySelector('[data-ribbon-tab="home"]') as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: /Find/i }));
    const findInput = screen.getByLabelText('Find in sheet');

    // The hidden line is the only one that carries the word, so nothing is found.
    fireEvent.change(findInput, { target: { value: 'Gear' } });
    expect(findCount()).toBe('0 matches');

    // Two of the shown lines carry an "&". The hidden line carries one as well, and
    // the search passes over it: the whole sheet holds three.
    fireEvent.change(findInput, { target: { value: '&' } });
    expect(findCount()).toBe('1 / 2');
    fireEvent.click(screen.getByRole('button', { name: 'Toggle replace' }));
    fireEvent.change(screen.getByLabelText('Replace with'), { target: { value: 'and' } });
    fireEvent.click(screen.getByRole('button', { name: 'All' }));

    // Off goes the filter: the hidden line still carries its own "&".
    fireEvent.click(toolbarButton('Filter'));
    expect(rowTexts().some((text) => text.includes('Hardware & Lab Gear'))).toBe(true);
    expect(rowTexts().some((text) => text.includes('Infrastructure and Hosting'))).toBe(true);
  });

  it('moves the cursor out of a row that just went hidden', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));
    // The cursor stands on a row that carries "Over" before the list turns it away.
    const over = rowTexts().findIndex((text) => text.includes('Over'));
    fireEvent.mouseDown(cellAt(over, 0));
    fireEvent.click([...document.querySelectorAll('.og-filter-button')][5]);
    fireEvent.click(document.querySelectorAll('.og-filter-menu-list input')[2]);

    // It lands on the head row of the filter, in the column it stood in.
    expect(activeRow()).toBe(0);
    expect(document.querySelector('td.og-cell.is-active')).toBe(cellAt(0, 0));
  });

  it('hands the cursor up when an edit turns its own row away', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));
    // The list of the status column turns away every line but the ones on budget.
    fireEvent.click([...document.querySelectorAll('.og-filter-button')][5]);
    const boxes = [...document.querySelectorAll('.og-filter-menu-list input')] as HTMLInputElement[];
    fireEvent.click(boxes[2]);
    fireEvent.click(boxes[3]);
    fireEvent.keyDown(window, { key: 'Escape' });

    // The cursor stands on a line that is on budget and writes a status the filter turns
    // away - the edit itself is what hides the row.
    const onBudget = rowTexts().findIndex((text) => text.includes('On Budget'));
    expect(onBudget).toBeGreaterThan(0);
    fireEvent.mouseDown(cellAt(onBudget, 5));
    fireEvent.doubleClick(cellAt(onBudget, 5));
    const editor = document.querySelector('.og-cell-editor') as HTMLInputElement;
    fireEvent.change(editor, { target: { value: 'Over' } });
    fireEvent.keyDown(editor, { key: 'Tab' });

    // The line left the grid, and the cursor rests on the head row - not on a hidden row.
    expect(activeRow()).toBe(0);
    expect(document.querySelector('td.og-cell.is-active')).not.toBeNull();
  });

  it('turns the filter on and off with its shortcut', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.keyDown(window, { key: 'l', ctrlKey: true, shiftKey: true });
    expect(document.querySelectorAll('.og-filter-button').length).toBe(6);
    fireEvent.keyDown(window, { key: 'l', ctrlKey: true, shiftKey: true });
    expect(document.querySelectorAll('.og-filter-button').length).toBe(0);
  });

  it('closes the list when the grid scrolls', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));
    fireEvent.click([...document.querySelectorAll('.og-filter-button')][5]);
    expect(document.querySelector('.og-filter-menu')).not.toBeNull();

    fireEvent.scroll(viewport());
    expect(document.querySelector('.og-filter-menu')).toBeNull();
  });

  it('keeps the list open for the deferred scroll event from scrolling the button into view', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));
    viewport().scrollLeft = 240;
    fireEvent.click([...document.querySelectorAll('.og-filter-button')][5]);
    expect(document.querySelector('.og-filter-menu')).not.toBeNull();

    fireEvent.scroll(viewport());
    expect(document.querySelector('.og-filter-menu')).not.toBeNull();

    viewport().scrollLeft = 260;
    fireEvent.scroll(viewport());
    expect(document.querySelector('.og-filter-menu')).toBeNull();
  });

  it('draws the edge of the frozen band on its last row that is shown', () => {
    renderSampleApp();
    // The list of the status column turns away the rows that carry "Over".
    filterOutOver();
    // The rows above the fifth line of the sheet are frozen; the hidden line is among them.
    fireEvent.mouseDown(sheetRow(5).querySelector('td') as HTMLElement);
    fireEvent.click(document.querySelector('[data-ribbon-tab="view"]') as HTMLElement);
    fireEvent.change(document.querySelector('select[aria-label="Freeze panes"]') as HTMLSelectElement, {
      target: { value: 'selection' },
    });

    // The row before the hidden one closes the band and sits where four rows reach.
    const edge = sheetRow(3).querySelector('th') as HTMLElement;
    expect(edge.className).toContain('is-freeze-edge-row');
    expect(edge.style.top).toBe(`${HEADER_HEIGHT + 3 * ROW_HEIGHT}px`);
    expect(sheetRow(5).querySelector('th')?.className).not.toContain('is-frozen-row');

    // Off goes the filter: the hidden row is back and closes the band again.
    fireEvent.click(toolbarButton('Filter'));
    expect(sheetRow(4).querySelector('th')?.className).toContain('is-freeze-edge-row');
    expect(sheetRow(3).querySelector('th')?.className).not.toContain('is-freeze-edge-row');
  });

  it('moves only the rows the filter shows and leaves the hidden row standing', () => {
    renderSampleApp();
    filterOutOver();
    const rows = shownRows();
    expect(rows).not.toContain(4);

    // The table from its title row down is cut; the copy holds only the shown rows.
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.mouseDown(sheetRow(9).querySelectorAll('td')[5], { shiftKey: true });
    fireEvent.keyDown(viewport(), { key: 'x', ctrlKey: true });

    // The move lands under the table, one block of the shown rows.
    fireEvent.mouseDown(sheetRow(12).querySelector('td') as HTMLElement);
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(sheetRow(12).textContent).toContain('Q4 Operating Ledger');
    expect(sheetRow(15).textContent).toContain('Software Licenses');
    expect(sheetRow(16).textContent).toContain('Security Audits');
    expect(sheetRow(20).textContent).toContain('Average Line Item');
    expect(sheetRow(20).textContent).not.toContain('Hardware');

    // Off goes the filter: the hidden row stands where it was, whole.
    fireEvent.click(toolbarButton('Filter'));
    expect(sheetRow(4).textContent).toContain('Hardware & Lab Gear');
    expect(sheetRow(2).textContent).not.toContain('Infrastructure');
  });

  it('copies only the rows the filter shows from the context menu', () => {
    renderSampleApp();
    filterOutOver();

    // The context menu of the selection carries the copy; it takes the shown rows only.
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.mouseDown(sheetRow(9).querySelectorAll('td')[5], { shiftKey: true });
    fireEvent.contextMenu(cellAt(0, 0));
    const entry = Array.from(document.querySelectorAll('.og-context-item')).find(
      (item) => item.textContent === 'Copy'
    );
    expect(entry).toBeDefined();
    fireEvent.click(entry as HTMLElement);
    fireEvent.mouseDown(sheetRow(12).querySelector('td') as HTMLElement);
    fireEvent.keyDown(viewport(), { key: 'v', ctrlKey: true });
    expect(sheetRow(12).textContent).toContain('Q4 Operating Ledger');
    expect(sheetRow(15).textContent).toContain('Software Licenses');
    expect(sheetRow(16).textContent).toContain('Security Audits');
    expect(sheetRow(20).textContent).toContain('Average Line Item');
    expect(sheetRow(20).textContent).not.toContain('Hardware');

    // A copy leaves its source standing, hidden row included.
    fireEvent.click(toolbarButton('Filter'));
    expect(sheetRow(0).textContent).toContain('Q4 Operating Ledger');
    expect(sheetRow(4).textContent).toContain('Hardware & Lab Gear');
  });
});
