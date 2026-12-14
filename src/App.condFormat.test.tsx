import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';

function renderSampleApp() {
  render(<App />);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
}

/** The body cell at a row and column of the sample ledger, counted from A1. */
function cellAt(row: number, col: number): HTMLElement {
  const rows = document.querySelectorAll('tbody tr');
  const cell = rows[row]?.querySelectorAll('td')?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
  return cell as HTMLElement;
}

function toolbarButton(label: string): HTMLElement {
  const button = [...document.querySelectorAll('.og-toolbar button')].find(
    (element) => element.getAttribute('aria-label') === label
  );
  if (!button) throw new Error(`no toolbar button ${label}`);
  return button as HTMLElement;
}

describe('the conditional formatting in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  /** Opens the rule builder and adds a rule over the current selection. */
  function addRule(value: string, fill: string) {
    fireEvent.click(toolbarButton('Conditional'));
    const panel = document.querySelector('.og-cond-panel') as HTMLElement;
    const input = panel.querySelector('.og-cond-field input') as HTMLInputElement;
    fireEvent.change(input, { target: { value } });
    // A swatch of the fill row is named by its colour.
    const swatch = [...panel.querySelectorAll('[role="radio"]')].find(
      (button) => button.getAttribute('aria-label') === `#${fill}`
    ) as HTMLElement;
    fireEvent.click(swatch);
    const add = [...panel.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Add rule')
    ) as HTMLElement;
    fireEvent.click(add);
    return panel;
  }

  it('paints the cells a rule holds', () => {
    renderSampleApp();
    // The first line of data carries 4200 planned.
    fireEvent.mouseDown(cellAt(2, 1));
    addRule('100', 'FFF2CC');

    expect(cellAt(2, 1).style.backgroundColor).toBe('rgb(255, 242, 204)');
    // The cell beside it keeps its own look.
    expect(cellAt(2, 2).style.backgroundColor).toBe('');
  });

  it('leaves a cell alone that does not hold the rule', () => {
    renderSampleApp();
    // The last line of data carries 1400 planned; a rule over 3000 does not hold it.
    fireEvent.mouseDown(cellAt(6, 1));
    addRule('3000', 'FFF2CC');

    expect(cellAt(6, 1).style.backgroundColor).toBe('');
  });

  it('lists the rules of the sheet and takes one away again', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 1));
    addRule('100', 'FFF2CC');

    expect(document.querySelectorAll('.og-cond-rules li').length).toBe(1);
    // The list now carries edit and move buttons, so the removal names its own button.
    fireEvent.click(
      document.querySelector('.og-cond-rules li button[aria-label="Remove rule"]') as HTMLElement
    );
    expect(document.querySelectorAll('.og-cond-rules li').length).toBe(0);
    expect(cellAt(2, 1).style.backgroundColor).toBe('');
  });

  it('names the range and the look of a rule in its list', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 1));
    addRule('100', 'FFF2CC');

    const text = document.querySelector('.og-cond-rules li')?.textContent ?? '';
    expect(text).toContain('B3');
    expect(text).toContain('Fill');
  });

  it('walks through the swatches with the arrow keys', () => {
    renderSampleApp();
    fireEvent.click(toolbarButton('Conditional'));
    const swatches = [...document.querySelectorAll('.og-cond-panel [role="radio"]')];
    // None is chosen to begin with, so the arrow key takes the first colour.
    fireEvent.keyDown(swatches[0], { key: 'ArrowRight' });
    expect(swatches[1].getAttribute('aria-checked')).toBe('true');
    expect(swatches[0].getAttribute('aria-checked')).toBe('false');
  });
});

describe('a rule of the list can be edited and moved', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  /** Opens the rule builder and adds a rule over the current selection. */
  function addRule(value: string, fill: string) {
    fireEvent.click(toolbarButton('Conditional'));
    const panel = document.querySelector('.og-cond-panel') as HTMLElement;
    const input = panel.querySelector('.og-cond-field input') as HTMLInputElement;
    fireEvent.change(input, { target: { value } });
    const swatch = [...panel.querySelectorAll('[role="radio"]')].find(
      (button) => button.getAttribute('aria-label') === `#${fill}`
    ) as HTMLElement;
    fireEvent.click(swatch);
    const add = [...panel.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Add rule')
    ) as HTMLElement;
    fireEvent.click(add);
    return panel;
  }

  /** The button of a rule row, named by its label. */
  function ruleButton(label: string): HTMLElement {
    const button = document.querySelector(
      `.og-cond-rules li button[aria-label="${label}"]`
    ) as HTMLElement;
    if (!button) throw new Error(`no rule button ${label}`);
    return button;
  }

  it('loads a rule into the builder and rewrites it where it stands', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 1));
    addRule('100', 'FFF2CC');

    fireEvent.click(ruleButton('Edit this rule'));
    const panel = document.querySelector('.og-cond-panel') as HTMLElement;
    // The builder holds the rule's condition now.
    const valueInput = panel.querySelector('.og-cond-field input') as HTMLInputElement;
    expect((valueInput as HTMLInputElement).value).toBe('100');
    // The first select is the kind; the second is the condition.
    const selects = panel.querySelectorAll('.og-cond-field select');
    expect((selects[0] as HTMLSelectElement).value).toBe('cellValue');
    expect((selects[1] as HTMLSelectElement).value).toBe('greaterThan');

    // A change of the condition lands on the rule of the list, not on a new one.
    fireEvent.change(valueInput, { target: { value: '50' } });
    const update = [...panel.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Update rule')
    ) as HTMLElement;
    fireEvent.click(update);

    const text = document.querySelector('.og-cond-rules li')?.textContent ?? '';
    expect(text).toContain('greater than');
    expect(text).toContain('50');
    expect(document.querySelectorAll('.og-cond-rules li').length).toBe(1);
  });

  it('swaps the priority with the neighbour buttons and keeps the paint', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 1));
    addRule('100', 'FFF2CC');
    // The second rule stands over the first two columns, so the swap moves a range as well.
    fireEvent.mouseDown(cellAt(2, 2));
    addRule('70', 'E2EFDA');

    const order = () =>
      [...document.querySelectorAll('.og-cond-rules li')].map(
        (li) => li.querySelector('.og-cond-rule-where')?.textContent?.slice(0, 2) ?? ''
      );
    // The newest rule stands first.
    expect(order()).toEqual(['C3', 'B3']);

    fireEvent.click(ruleButton('Move this rule down'));
    expect(order()).toEqual(['B3', 'C3']);
    // Both rules still paint.
    expect(cellAt(2, 1).style.backgroundColor).toBe('rgb(255, 242, 204)');
    expect(cellAt(2, 2).style.backgroundColor).toBe('rgb(226, 239, 218)');
  });

  it('gives the builder its add form back when the edit is cancelled', () => {
    renderSampleApp();
    fireEvent.mouseDown(cellAt(2, 1));
    addRule('100', 'FFF2CC');

    fireEvent.click(ruleButton('Edit this rule'));
    const cancel = document.querySelector('button[aria-label="Cancel editing"]') as HTMLElement;
    fireEvent.click(cancel);
    const panel = document.querySelector('.og-cond-panel') as HTMLElement;
    const add = [...panel.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Add rule')
    ) as HTMLElement;
    expect(add).not.toBeNull();
    expect(document.querySelector('.og-cond-rules li')?.className ?? '').not.toContain('is-editing');
  });
});
