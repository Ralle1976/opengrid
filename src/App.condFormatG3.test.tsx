import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';

function cellAt(row: number, col: number): HTMLTableCellElement {
  const tr = document.querySelector(`tr[aria-rowindex="${row + 1}"]`);
  if (!tr) throw new Error(`No row ${row + 1}`);
  const cells = tr.querySelectorAll('td[role="gridcell"]');
  const td = cells[col] as HTMLTableCellElement | undefined;
  if (!td) throw new Error(`No cell at (${row}, ${col})`);
  return td;
}

function typeInCell(row: number, col: number, input: string) {
  const td = cellAt(row, col);
  fireEvent.doubleClick(td);
  const editor = document.querySelector('.og-cell-editor') as HTMLInputElement;
  fireEvent.change(editor, { target: { value: input } });
  fireEvent.keyDown(editor, { key: 'Enter' });
}

function openConditional() {
  fireEvent.click(document.querySelector('button[aria-label="Conditional"]') as HTMLElement);
}

function closeModal() {
  const backdrop = document.querySelector('.og-popover-backdrop') as HTMLElement;
  fireEvent.click(backdrop);
}

describe('Conditional formatting G3 rules, data bars, color scales, and cross-sheet updates in UI', () => {
  it('supports between, data bars, Undo/Redo, and cross-sheet formula rule live recalculation', () => {
    render(<App />);
    // Use unstyled empty column H (col 7) rows 1..4 on Operating Ledger
    typeInCell(0, 7, '10');
    typeInCell(1, 7, '50');
    typeInCell(2, 7, '50');
    typeInCell(3, 7, '90');

    // Select H1:H4
    fireEvent.mouseDown(cellAt(0, 7));
    fireEvent.mouseEnter(cellAt(3, 7));
    fireEvent.mouseUp(window);

    // 1) Add 'dataBar' rule
    openConditional();
    const panel = document.querySelector('.og-cond-panel') as HTMLElement;
    const kindSelect = panel.querySelector('.og-cond-field select') as HTMLSelectElement;
    fireEvent.change(kindSelect, { target: { value: 'dataBar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add rule' }));

    const barH4 = cellAt(3, 7).querySelector('.og-cell-databar') as HTMLElement;
    const barH1 = cellAt(0, 7).querySelector('.og-cell-databar') as HTMLElement;
    expect(barH4).not.toBeNull();
    expect(parseFloat(barH4.style.width)).toBeCloseTo(100, 1);
    expect(parseFloat(barH1.style.width)).toBeCloseTo(11.111, 1);

    // 2) Add 'between' 40 and 60 rule above dataBar -> newly added rule stands first
    fireEvent.change(kindSelect, { target: { value: 'cellValue' } });
    const selects = panel.querySelectorAll('.og-cond-field select');
    fireEvent.change(selects[1], { target: { value: 'between' } });
    const inputs = panel.querySelectorAll('.og-cond-field input[type="text"]');
    expect(inputs).toHaveLength(2);
    fireEvent.change(inputs[0], { target: { value: '40' } });
    fireEvent.change(inputs[1], { target: { value: '60' } });
    fireEvent.click(panel.querySelector('[role="radio"][aria-label="#FFF2CC"]') as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Add rule' }));

    expect(cellAt(1, 7).style.backgroundColor).toBe('rgb(255, 242, 204)');
    expect(cellAt(2, 7).style.backgroundColor).toBe('rgb(255, 242, 204)');
    expect(cellAt(3, 7).querySelector('.og-cell-databar')).not.toBeNull();

    // 3) Undo removes 'between' rule and restores dataBar on H2
    closeModal();
    fireEvent.click(document.querySelector('button[aria-label="Undo"]') as HTMLElement);
    expect(cellAt(1, 7).style.backgroundColor).toBe('');
    expect(cellAt(1, 7).querySelector('.og-cell-databar')).not.toBeNull();

    // Redo restores it
    fireEvent.click(document.querySelector('button[aria-label="Redo"]') as HTMLElement);
    expect(cellAt(1, 7).style.backgroundColor).toBe('rgb(255, 242, 204)');

    // 4) Add a new sheet (becomes Sheet3 at last tab index) and drive Sheet1 rule via =Sheet3!A1
    fireEvent.click(document.querySelector('button[aria-label="Add sheet"]') as HTMLElement);
    const tabsAfterAdd = document.querySelectorAll('[role="tab"]');
    const newTabIndex = tabsAfterAdd.length - 1;
    const newSheetName = tabsAfterAdd[newTabIndex].querySelector('span')?.textContent ?? 'Sheet3';
    expect(tabsAfterAdd[newTabIndex].getAttribute('aria-selected')).toBe('true');
    typeInCell(0, 0, '80');

    // Switch back to Sheet 1 via tab click
    fireEvent.click(document.querySelectorAll('[role="tab"]')[0]);
    expect(document.querySelectorAll('[role="tab"]')[0].getAttribute('aria-selected')).toBe('true');

    fireEvent.mouseDown(cellAt(3, 7));
    openConditional();
    const p2 = document.querySelector('.og-cond-panel') as HTMLElement;
    const p2Kind = p2.querySelector('.og-cond-field select') as HTMLSelectElement;
    fireEvent.change(p2Kind, { target: { value: 'cellValue' } });
    const p2Op = p2.querySelectorAll('.og-cond-field select')[1] as HTMLSelectElement;
    fireEvent.change(p2Op, { target: { value: 'greaterThan' } });
    const p2Val = p2.querySelector('.og-cond-field input[type="text"]') as HTMLInputElement;
    fireEvent.change(p2Val, { target: { value: `=${newSheetName}!A1` } });
    fireEvent.click(p2.querySelector('[role="radio"][aria-label="#E2EFDA"]') as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Add rule' }));
    closeModal();

    // 90 > 80 -> Sheet1!H4 gets E2EFDA
    expect(cellAt(3, 7).style.backgroundColor).toBe('rgb(226, 239, 218)');

    // Edit new sheet A1 -> 95, switch back -> 90 is no longer > 95 so dataBar shows again
    fireEvent.click(document.querySelectorAll('[role="tab"]')[newTabIndex]);
    typeInCell(0, 0, '95');
    fireEvent.click(document.querySelectorAll('[role="tab"]')[0]);
    expect(cellAt(3, 7).style.backgroundColor).toBe('');
    expect(cellAt(3, 7).querySelector('.og-cell-databar')).not.toBeNull();
  });

  it('paints duplicateValues directly from the Rule Manager', () => {
    render(<App />);
    // Clean empty column H (col 7) rows 1..3
    typeInCell(0, 7, 'Dup');
    typeInCell(1, 7, 'Unique');
    typeInCell(2, 7, 'dup');

    fireEvent.mouseDown(cellAt(0, 7));
    fireEvent.mouseEnter(cellAt(2, 7));
    fireEvent.mouseUp(window);

    openConditional();
    const panel = document.querySelector('.og-cond-panel') as HTMLElement;
    const kindSelect = panel.querySelector('.og-cond-field select') as HTMLSelectElement;
    fireEvent.change(kindSelect, { target: { value: 'duplicateValues' } });
    expect(panel.querySelectorAll('.og-cond-field input[type="text"]')).toHaveLength(0);
    fireEvent.click(panel.querySelector('[role="radio"][aria-label="#FCE4D6"]') as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Add rule' }));
    closeModal();

    expect(cellAt(0, 7).style.backgroundColor).toBe('rgb(252, 228, 214)');
    expect(cellAt(1, 7).style.backgroundColor).toBe('');
    expect(cellAt(2, 7).style.backgroundColor).toBe('rgb(252, 228, 214)');
  });

  it('paints 2-color scale across numeric cells from the Rule Manager', () => {
    render(<App />);
    typeInCell(0, 7, '0');
    typeInCell(1, 7, '50');
    typeInCell(2, 7, '100');

    fireEvent.mouseDown(cellAt(0, 7));
    fireEvent.mouseEnter(cellAt(2, 7));
    fireEvent.mouseUp(window);

    openConditional();
    const panel = document.querySelector('.og-cond-panel') as HTMLElement;
    const kindSelect = panel.querySelector('.og-cond-field select') as HTMLSelectElement;
    fireEvent.change(kindSelect, { target: { value: 'colorScale' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add rule' }));
    closeModal();

    // Default stops FCE4D6 (252,228,214) -> C6E0B4 (198,224,180), midpoint ~ (225,226,197)
    expect(cellAt(0, 7).style.backgroundColor).toBe('rgb(252, 228, 214)');
    expect(cellAt(1, 7).style.backgroundColor).toBe('rgb(225, 226, 197)');
    expect(cellAt(2, 7).style.backgroundColor).toBe('rgb(198, 224, 180)');
  });
});
