import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';

/**
 * The app opens the sample ledger, and that ledger is a table with a head row and
 * five rows of data - the shape the auto-filter works on. The list of a column has
 * a search box and a set of conditions of its own, and both narrow the table.
 */

/** The body cell at a row and column, counted from A1. */
function cellAt(row: number, col: number): HTMLElement {
  const rows = document.querySelectorAll('tbody tr');
  const cell = rows[row]?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
  return cell as HTMLElement;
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

function renderSampleApp() {
  render(<App />);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

describe('the search box of the filter list', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  /** Puts the filter on the ledger and opens the list of the status column. */
  function openStatusList() {
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));
    const buttons = [...document.querySelectorAll('.og-filter-button')];
    fireEvent.click(buttons[5]);
    return document.querySelector('.og-filter-menu') as HTMLElement;
  }

  it('narrows the list to the values the word is in', () => {
    renderSampleApp();
    openStatusList();

    const search = document.querySelector('.og-filter-search input') as HTMLInputElement;
    fireEvent.change(search, { target: { value: 'under' } });
    const labels = [...document.querySelectorAll('.og-filter-menu-list span')].map(
      (span) => span.textContent ?? ''
    );
    expect(labels).toEqual(['Under Plan']);
    expect((search as HTMLInputElement).value).toBe('under');

    // An empty search brings the whole list back.
    fireEvent.change(search, { target: { value: '' } });
    const all = [...document.querySelectorAll('.og-filter-menu-list span')].map(
      (span) => span.textContent ?? ''
    );
    expect(all.length).toBe(4);
  });

  it('tells when no value matches and keeps the filter itself alone', () => {
    renderSampleApp();
    openStatusList();

    const search = document.querySelector('.og-filter-search input') as HTMLInputElement;
    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(document.querySelector('.og-filter-menu-list')?.textContent).toContain('No matching value');

    // The escape in the search empties the search, and the list stays open.
    fireEvent.change(search, { target: { value: 'over' } });
    fireEvent.keyDown(search, { key: 'Escape' });
    expect((search as HTMLInputElement).value).toBe('');
    expect(document.querySelector('.og-filter-menu')).not.toBeNull();
  });

  it('ticks and unticks only the values the search shows', () => {
    renderSampleApp();
    openStatusList();

    const search = document.querySelector('.og-filter-search input') as HTMLInputElement;
    fireEvent.change(search, { target: { value: 'under' } });
    fireEvent.click(document.querySelector('.og-filter-menu-head input') as HTMLElement);

    // The rows that carry "Under Plan" leave the grid; the other values keep their boxes.
    expect(rowTexts().some((text) => text.includes('Under Plan'))).toBe(false);
    expect(rowTexts().some((text) => text.includes('On Budget'))).toBe(true);

    fireEvent.change(search, { target: { value: '' } });
    const boxes = [...document.querySelectorAll('.og-filter-menu-list input')] as HTMLInputElement[];
    const labels = [...document.querySelectorAll('.og-filter-menu-list span')].map(
      (span) => span.textContent ?? ''
    );
    expect(labels).toEqual(['Status', 'On Budget', 'Over', 'Under Plan']);
    expect(boxes[3].checked).toBe(false);
    expect(boxes[1].checked).toBe(true);
  });
});

describe('the custom filter of the filter list', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  /** Puts the filter on the ledger and opens the list of the status column. */
  function openStatusMenu(): void {
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));
    const buttons = [...document.querySelectorAll('.og-filter-button')];
    fireEvent.click(buttons[5]);
  }

  /** The rows the filter hides, read off the foot of the open list. */
  function hiddenOf(): number {
    const foot = document.querySelector('.og-filter-menu-foot')?.textContent ?? '';
    return Number(/(\d+)/.exec(foot)?.[1] ?? 0);
  }

  it('narrows the table by the conditions and lets every row through on clear', () => {
    renderSampleApp();
    openStatusMenu();

    const selects = [...document.querySelectorAll('.og-filter-criteria select')] as HTMLSelectElement[];
    const inputs = [...document.querySelectorAll('.og-filter-criteria input')] as HTMLInputElement[];
    expect(selects.length).toBe(3);
    expect(inputs.length).toBe(2);

    // Status equal to "On Budget" turns the other rows away.
    fireEvent.change(selects[0], { target: { value: 'equal' } });
    fireEvent.change(inputs[0], { target: { value: 'On Budget' } });
    fireEvent.click(document.querySelector('.og-filter-criteria-actions button')!);

    expect(rowTexts().some((text) => text.includes('Over'))).toBe(false);
    expect(rowTexts().some((text) => text.includes('Under Plan'))).toBe(false);
    expect(rowTexts().some((text) => text.includes('On Budget'))).toBe(true);
    expect(hiddenOf()).toBeGreaterThan(0);

    // While the conditions stand, the boxes of the list all stand ticked.
    const boxes = [...document.querySelectorAll('.og-filter-menu-list input')] as HTMLInputElement[];
    expect(boxes.every((box) => box.checked)).toBe(true);

    // Clear lets every row through again and empties the draft.
    const buttons = [...document.querySelectorAll('.og-filter-criteria-actions button')];
    fireEvent.click(buttons[1]);
    expect(hiddenOf()).toBe(0);
    expect(rowTexts().some((text) => text.includes('Over'))).toBe(true);
    expect(rowTexts().some((text) => text.includes('Under Plan'))).toBe(true);
  });

  it('lets the list of values take over from the conditions at a tick', () => {
    renderSampleApp();
    openStatusMenu();

    const selects = [...document.querySelectorAll('.og-filter-criteria select')] as HTMLSelectElement[];
    const inputs = [...document.querySelectorAll('.og-filter-criteria input')] as HTMLInputElement[];
    fireEvent.change(selects[0], { target: { value: 'contains' } });
    fireEvent.change(inputs[0], { target: { value: 'budget' } });
    fireEvent.click(document.querySelector('.og-filter-criteria-actions button')!);
    expect(rowTexts().some((text) => text.includes('Over'))).toBe(false);

    // Unticking a box narrows by the values again: the conditions step aside.
    const boxes = [...document.querySelectorAll('.og-filter-menu-list input')] as HTMLInputElement[];
    fireEvent.click(boxes[1]);
    expect(rowTexts().some((text) => text.includes('On Budget'))).toBe(false);
    expect(rowTexts().some((text) => text.includes('Over'))).toBe(true);
    expect(rowTexts().some((text) => text.includes('Under Plan'))).toBe(true);
    expect((document.querySelectorAll('.og-filter-criteria select')[0] as HTMLSelectElement).value).toBe('contains');
  });
});
