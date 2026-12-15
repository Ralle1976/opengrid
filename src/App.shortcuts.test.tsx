import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';

/**
 * The ways into the sort that do not need the mouse: the chord of the keyboard, the
 * list of a filtered column, and the guide that names the chords.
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

const sortDialog = (): HTMLElement | null => document.querySelector('.og-sort-panel');
const sortRange = (): string =>
  (document.querySelector('.og-sort-range') as HTMLInputElement | null)?.value ?? '';

describe('the ways into the sort', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  function loadSampleLedger() {
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const search = screen.getByLabelText('Search commands');
    fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
    fireEvent.keyDown(search, { key: 'Enter' });
  }

  it('opens the sort dialog with the chord of the keyboard', () => {
    render(<App />);
    loadSampleLedger();
    expect(sortDialog()).toBeNull();

    fireEvent.keyDown(window, { key: 's', ctrlKey: true, altKey: true });
    expect(sortDialog()).not.toBeNull();
    // The dialog opens on the block around the cursor, the ledger's table.
    expect(sortRange()).toBe('A1:F8');
  });

  it('names the chord on the page of the shortcuts', () => {
    render(<App />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: /Shortcuts|Formula Guide/i }));

    // The page of the shortcuts is the one the help opens on.
    const page = screen.getByRole('tabpanel', { name: 'Shortcuts' });
    expect(page.textContent).toContain('Ctrl+Alt+S');
    expect(page.textContent).toContain('Open the Sort Dialog');
  });

  it('leads from the list of a filtered column to the sort dialog', () => {
    render(<App />);
    loadSampleLedger();
    fireEvent.mouseDown(cellAt(2, 0));
    fireEvent.click(toolbarButton('Filter'));

    const buttons = [...document.querySelectorAll('.og-filter-button')];
    fireEvent.click(buttons[5]);
    expect(document.querySelector('.og-filter-menu')).not.toBeNull();

    const sortButton = [...document.querySelectorAll('.og-filter-sort button')].find(
      (button) => button.textContent === 'Sort…'
    );
    expect(sortButton).toBeDefined();
    fireEvent.click(sortButton as HTMLElement);

    // The list steps aside, and the dialog takes the range of the filter.
    expect(document.querySelector('.og-filter-menu')).toBeNull();
    expect(sortDialog()).not.toBeNull();
    expect(sortRange()).toBe('A1:F8');
  });
});
