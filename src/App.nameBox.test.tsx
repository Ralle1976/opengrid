import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';

const nameBox = (): HTMLInputElement =>
  screen.getByLabelText('Name box: defined name, cell address or range') as HTMLInputElement;
const grid = (): HTMLElement => screen.getByRole('grid');
const notice = (): string => document.querySelector('.og-notice-text')?.textContent ?? '';

/** Types an address into the Name Box and confirms it with Enter. */
function jumpTo(text: string): void {
  fireEvent.change(nameBox(), { target: { value: text } });
  fireEvent.keyDown(nameBox(), { key: 'Enter' });
}

describe('the Name Box in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('shows where the cursor is, and follows it', () => {
    render(<App />);
    fireEvent.keyDown(grid(), { key: 'Home', ctrlKey: true });
    expect(nameBox().value).toBe('A1');
    fireEvent.keyDown(grid(), { key: 'ArrowDown' });
    expect(nameBox().value).toBe('A2');
  });

function renderSampleApp() {
  render(<App />);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

  it('goes to the address that was typed', () => {
    renderSampleApp();
    jumpTo('C7');
    expect(nameBox().value).toBe('C7');
    // C7 is the actual spend of the last line of data.
    expect(document.querySelector('td.og-cell.is-active')?.textContent).toBe('$1,280.00');
  });

  it('takes a range, and selects it whole', () => {
    render(<App />);
    jumpTo('B3:D5');
    expect(nameBox().value).toBe('B3:D5');
    // Three columns and three rows, the cursor counted in.
    expect(document.querySelectorAll('td.og-cell.is-in-range').length).toBe(8);
    expect(document.querySelectorAll('td.og-cell.is-active').length).toBe(1);
  });

  it('takes the dollar signs of a copied address', () => {
    render(<App />);
    jumpTo('$C$7');
    expect(nameBox().value).toBe('C7');
  });

  it('refuses text that names no cell, and leaves the cursor alone', () => {
    render(<App />);
    jumpTo('B4');
    jumpTo('not a cell');
    expect(notice()).toContain('not a cell');
    expect(nameBox().value).toBe('B4');
  });

  it('refuses an address that lies beyond the sheet instead of bending it', () => {
    render(<App />);
    jumpTo('B4');
    const rows = Number(grid().getAttribute('aria-rowcount'));
    jumpTo(`A${rows + 50}`);
    expect(notice()).toContain(`A${rows + 50}`);
    expect(nameBox().value).toBe('B4');
  });

  it('says nothing in the language of the interface', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Language: English' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Deutsch' }));
    // The box is named in German now, so it is looked up by its German name.
    const box = screen.getByLabelText('Namensfeld: definierter Name, Zelladresse oder Bereich') as HTMLInputElement;
    fireEvent.change(box, { target: { value: 'nonsense' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(notice()).toBe('„nonsense“ ist kein definierter Name, keine Zelladresse und kein Bereich dieses Blatts.');
  });

  it('goes nowhere when it is left with Escape', () => {
    render(<App />);
    jumpTo('B4');
    fireEvent.change(nameBox(), { target: { value: 'C9' } });
    fireEvent.keyDown(nameBox(), { key: 'Escape' });
    expect(nameBox().value).toBe('B4');
    expect(notice()).toBe('');
  });

  it('writes an edit that is still open before the cursor leaves its cell', () => {
    render(<App />);
    jumpTo('A1');
    // Typing over a cell starts an edit that is still open when the jump is made.
    fireEvent.keyDown(grid(), { key: 'Z' });
    expect(document.querySelector('.og-cell-editor')).toBeTruthy();

    jumpTo('B4');
    expect(document.querySelector('.og-cell-editor')).toBeNull();
    // A1 holds what was typed, and the cursor stands where the jump went.
    expect(screen.getByText('Z')).toBeTruthy();
    expect(nameBox().value).toBe('B4');
  });
});
