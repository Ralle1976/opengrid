import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from './App';

// One workbook through the changes that used to leave it corrupt: a sheet renamed from its tab,
// a row taken away in front of a merged block and a frozen band, the lock of the sheet against
// the writes that reached it, a link that spells a refused address, and the way everything goes.

const cellAt = (row: number, col: number): HTMLElement =>
  document.querySelector(`td[data-row="${row}"][data-col="${col}"]`) as HTMLElement;

function setCellValue(row: number, col: number, value: string): void {
  fireEvent.doubleClick(cellAt(row, col));
  const editor = document.querySelector('.og-cell-editor') as HTMLInputElement;
  fireEvent.change(editor, { target: { value } });
  fireEvent.keyDown(editor, { key: 'Enter' });
}

const selectRange = (r1: number, c1: number, r2: number, c2: number) => {
  fireEvent.mouseDown(cellAt(r1, c1));
  fireEvent.mouseEnter(cellAt(r2, c2));
  fireEvent.mouseUp(document.body);
};

const ribbon = (tab: 'home' | 'insert' | 'view') => fireEvent.click(document.querySelector(`[data-ribbon-tab="${tab}"]`) as HTMLElement);
const pinned = (row: number, col: number) => cellAt(row, col).style.position === 'sticky';

describe('a workbook kept whole through rename, structure, lock, link and wipe', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('carries its formulas, its merged block, its band and its lock from one step to the next', () => {
    render(<App />);

    // A table on the first sheet and a sum over it on the second.
    setCellValue(0, 0, 'Item');
    setCellValue(0, 1, 'Amount');
    for (const row of [1, 2, 3]) {
      setCellValue(row, 0, `Row ${row}`);
      setCellValue(row, 1, String(row * 10));
    }
    fireEvent.click(screen.getByRole('button', { name: 'Add sheet' }));
    setCellValue(0, 0, '=SUM(Sheet1!B2:B4)');
    expect(cellAt(0, 0).textContent).toBe('60');

    // The first sheet is renamed from its tab, with a blank in the name: the blank stays a blank,
    // and the sum on the other sheet follows the name.
    fireEvent.doubleClick(screen.getByRole('tab', { name: 'Sheet1' }));
    const field = document.querySelector('.og-sheet-tab input') as HTMLInputElement;
    fireEvent.change(field, { target: { value: 'Q1 Sales' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(screen.getByRole('tab', { name: 'Q1 Sales' })).toBeTruthy();
    // The rename does not move the user: the sum on the second sheet is what is on the screen.
    fireEvent.mouseDown(cellAt(0, 0));
    const formulaBar = screen.getByRole('textbox', { name: /formula/i }) as HTMLInputElement;
    expect(formulaBar.value).toBe("=SUM('Q1 Sales'!B2:B4)");
    expect(cellAt(0, 0).textContent).toBe('60');

    // Back on the first sheet: a merged block over rows 5 to 7, and three rows frozen.
    fireEvent.click(screen.getByRole('tab', { name: 'Q1 Sales' }));
    selectRange(4, 0, 6, 1);
    fireEvent.click(document.querySelector('button[aria-label="Merge cells"]') as HTMLElement);
    expect(document.querySelectorAll('td[colspan="2"][rowspan="3"]')).toHaveLength(1);
    fireEvent.mouseDown(cellAt(2, 0));
    ribbon('view');
    fireEvent.change(screen.getByLabelText('Freeze panes'), { target: { value: 'selection' } });
    expect(pinned(0, 0)).toBe(true);
    expect(pinned(1, 0)).toBe(true);
    expect(pinned(2, 0)).toBe(true);
    expect(pinned(3, 0)).toBe(false);

    // Row 2 goes: the block keeps its three rows and moves up, and the band loses the row it held.
    ribbon('insert');
    fireEvent.mouseDown(cellAt(1, 0));
    fireEvent.click(document.querySelector('button[title="Delete selected row(s)"]') as HTMLElement);
    expect(cellAt(0, 0).textContent).toBe('Item');
    expect(cellAt(1, 0).textContent).toBe('Row 3');
    expect(document.querySelectorAll('td[colspan="2"]')).toHaveLength(1);
    expect(document.querySelector('td[colspan="2"]')?.getAttribute('rowspan')).toBe('3');
    expect(document.querySelectorAll('tbody tr')[3].querySelector('td[colspan="2"]')).not.toBeNull();
    expect(pinned(0, 0)).toBe(true);
    expect(pinned(1, 0)).toBe(true);
    expect(pinned(2, 0)).toBe(false);

    // The sheet is locked: the block stays whole, and the tab keeps its sheet.
    ribbon('home');
    fireEvent.click(screen.getByRole('button', { name: 'Protect' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Protect Sheet' }));
    selectRange(3, 0, 3, 1);
    fireEvent.click(document.querySelector('button[aria-label="Merge cells"]') as HTMLElement);
    expect(screen.getByText('This sheet is protected. Take the protection off to change its cells.')).toBeTruthy();
    expect(document.querySelectorAll('td[colspan="2"][rowspan="3"]')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Q1 Sales' }));
    expect(screen.getByRole('tab', { name: 'Q1 Sales' })).toBeTruthy();

    // A link that spells a refused address the way a jump is spelled is refused in the dialog.
    fireEvent.click(screen.getByRole('button', { name: 'Protect' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Unprotect Sheet' }));
    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.mouseUp(document.body);
    fireEvent.click(screen.getByRole('button', { name: 'Link' }));
    const linkDialog = within(screen.getByRole('dialog'));
    fireEvent.change(linkDialog.getByLabelText('URL'), { target: { value: 'javascript:alert(1)!A1' } });
    fireEvent.click(linkDialog.getByRole('button', { name: 'Insert' }));
    expect(linkDialog.getByRole('alert').textContent).toContain('valid URL');
    fireEvent.change(linkDialog.getByLabelText('URL'), { target: { value: 'https://example.com/docs' } });
    fireEvent.click(linkDialog.getByRole('button', { name: 'Insert' }));
    expect(cellAt(0, 0).className).toContain('og-cell-link');

    // Everything goes: the workbook is blank at once and the browser keeps nothing.
    fireEvent.click(screen.getByRole('button', { name: 'Delete all' }));
    expect(screen.getByText('Deleted: the workbook was reset and this browser keeps nothing of it.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Sheet1' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Q1 Sales' })).toBeNull();
    expect(window.localStorage.length).toBe(0);
  });
});
