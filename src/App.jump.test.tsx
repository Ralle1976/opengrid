import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';

const nameBox = () =>
  screen.getByLabelText('Name box: defined name, cell address or range') as HTMLInputElement;

function renderSampleApp() {
  render(<App />);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

describe('the jumps with the Ctrl key', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('jumps down to the end of the block the cursor stands in', () => {
    renderSampleApp();
    const grid = screen.getByRole('grid');

    // A1 holds the title, the rows of headers and the five lines of data: the block runs to A8.
    fireEvent.keyDown(grid, { key: 'Home', ctrlKey: true });
    expect(nameBox().value).toBe('A1');
    fireEvent.keyDown(grid, { key: 'ArrowDown', ctrlKey: true });
    expect(nameBox().value).toBe('A8');
  });

  it('jumps to the next cell that holds something when the block ends under the cursor', () => {
    renderSampleApp();
    const grid = screen.getByRole('grid');

    // A8 is the end of the block; A9 is empty and A10 holds the average.
    fireEvent.keyDown(grid, { key: 'Home', ctrlKey: true });
    fireEvent.keyDown(grid, { key: 'ArrowDown', ctrlKey: true });
    fireEvent.keyDown(grid, { key: 'ArrowDown', ctrlKey: true });
    expect(nameBox().value).toBe('A10');
  });

  it('jumps up to the first cell that holds something', () => {
    renderSampleApp();
    const grid = screen.getByRole('grid');

    // A10 holds the average, A9 is empty and A8 the total.
    fireEvent.keyDown(grid, { key: 'Home', ctrlKey: true });
    fireEvent.keyDown(grid, { key: 'ArrowDown', ctrlKey: true });
    fireEvent.keyDown(grid, { key: 'ArrowDown', ctrlKey: true });
    fireEvent.keyDown(grid, { key: 'ArrowUp', ctrlKey: true });
    expect(nameBox().value).toBe('A8');
  });

  it('takes the block on the first Ctrl+A and the whole sheet on the second', () => {
    renderSampleApp();
    const grid = screen.getByRole('grid');

    fireEvent.keyDown(grid, { key: 'a', ctrlKey: true });
    expect(nameBox().value).toBe('A1:F8');
    fireEvent.keyDown(grid, { key: 'a', ctrlKey: true });
    // The sheet of the sample ledger is 50 rows and 16 columns wide.
    expect(nameBox().value).toBe('A1:P50');
  });

  it('does not steal the plain arrow keys', () => {
    renderSampleApp();
    const grid = screen.getByRole('grid');

    fireEvent.keyDown(grid, { key: 'ArrowDown' });
    expect(nameBox().value).toBe('D4');
  });
});
