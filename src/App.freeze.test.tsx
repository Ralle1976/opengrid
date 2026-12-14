import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from './App';
import { HEADER_HEIGHT, ROW_HEADER_WIDTH } from './engine/gridDefaults';

const freezeSelect = () => {
  const viewTab = document.querySelector('[data-ribbon-tab="view"]') as HTMLElement | null;
  if (viewTab) fireEvent.click(viewTab);
  return screen.getByLabelText('Freeze panes') as HTMLSelectElement;
};

/** The body cell at a row and column, counted from A1. */
function cellAt(row: number, col: number): HTMLElement {
  const rows = document.querySelectorAll('tbody tr');
  const cells = rows[row]?.querySelectorAll('td');
  const cell = cells?.[col];
  if (!cell) throw new Error(`no cell at row ${row} col ${col}`);
  return cell as HTMLElement;
}

const isPinned = (element: HTMLElement) => element.style.position === 'sticky';

describe('freeze panes in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('starts with nothing frozen', () => {
    render(<App />);
    expect(freezeSelect().value).toBe('none');
    expect(isPinned(cellAt(0, 0))).toBe(false);
  });

  it('pins the first row below the column header', () => {
    render(<App />);
    fireEvent.change(freezeSelect(), { target: { value: 'row' } });

    const firstRow = cellAt(0, 0);
    expect(isPinned(firstRow)).toBe(true);
    expect(firstRow.style.top).toBe(`${HEADER_HEIGHT}px`);
    expect(cellAt(1, 0).style.position).toBe('');
    // The header of a pinned column must not be pushed down by the pinned rows.
    expect(document.querySelectorAll('thead th')[1].getAttribute('style')).toBeNull();
  });

  it('pins the first column after the row-number gutter', () => {
    render(<App />);
    fireEvent.change(freezeSelect(), { target: { value: 'col' } });

    const firstCol = cellAt(0, 0);
    expect(isPinned(firstCol)).toBe(true);
    expect(firstCol.style.left).toBe(`${ROW_HEADER_WIDTH}px`);
    expect(cellAt(0, 1).style.position).toBe('');
    // A row header is already pinned left, so it takes no offset of its own.
    const rowHeader = document.querySelectorAll('tbody tr')[0].querySelector('th');
    expect(rowHeader?.getAttribute('style')).toBeNull();
  });

  it('pins both axes when the selection sits away from the corner', () => {
    render(<App />);
    // B3: one row and one column lie above and left of it.
    fireEvent.mouseDown(cellAt(2, 1));
    fireEvent.change(freezeSelect(), { target: { value: 'selection' } });

    // The band pins two rows and one column, so each cell takes the axes it lies on.
    expect(cellAt(0, 0).style.top).not.toBe('');
    expect(cellAt(0, 0).style.left).not.toBe('');
    expect(cellAt(1, 0).style.top).not.toBe('');
    expect(cellAt(1, 0).style.left).not.toBe('');
    // Row 3 is below the band, so it is pinned left only; column B is beside it, pinned top only.
    expect(cellAt(2, 0).style.top).toBe('');
    expect(cellAt(2, 0).style.left).not.toBe('');
    expect(cellAt(0, 1).style.top).not.toBe('');
    expect(cellAt(0, 1).style.left).toBe('');
    // Outside the band on both axes.
    expect(isPinned(cellAt(2, 1))).toBe(false);
  });

  it('marks the edge of the band so it reads as a seam', () => {
    render(<App />);
    fireEvent.change(freezeSelect(), { target: { value: 'row' } });
    expect(cellAt(0, 0).className).toContain('is-freeze-edge-row');
    expect(cellAt(1, 0).className).not.toContain('is-freeze-edge-row');
  });

  it('unfreezes again', () => {
    render(<App />);
    fireEvent.change(freezeSelect(), { target: { value: 'row' } });
    fireEvent.change(freezeSelect(), { target: { value: 'none' } });
    expect(isPinned(cellAt(0, 0))).toBe(false);
  });

  it('keeps the band after a reload', async () => {
    // Keeping a local copy is the user's choice; the test turns it on for the persistence it checks.
    window.localStorage.setItem('opengrid:keepLocalCopy', '1');
    const first = render(<App />);
    fireEvent.change(freezeSelect(), { target: { value: 'col' } });

    await waitFor(() => {
      const saved = window.localStorage.getItem('opengrid:workbook:v1');
      expect(saved).toContain('"frozenCols":1');
    });

    first.unmount();

    render(<App />);
    expect(freezeSelect().value).toBe('col');
    expect(isPinned(cellAt(0, 0))).toBe(true);
  });

  it('offers the same choices from the command palette', () => {
    render(<App />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByLabelText('Search commands'), {
      target: { value: 'freeze' },
    });
    expect(screen.getByText('Freeze First Row')).toBeTruthy();
    expect(screen.getByText('Unfreeze Panes')).toBeTruthy();
  });
});

describe('column auto-fit in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('widens a column to its content on a double click on the handle', () => {
    render(<App />);
    const handle = document.querySelectorAll('thead .og-col-resize')[0] as HTMLElement;
    const colBefore = (document.querySelectorAll('colgroup col')[1] as HTMLElement).style.width;

    fireEvent.doubleClick(handle);

    const colAfter = (document.querySelectorAll('colgroup col')[1] as HTMLElement).style.width;
    expect(colAfter).not.toBe(colBefore);
    expect(parseInt(colAfter, 10)).toBeGreaterThan(0);
  });

  it('leaves the other columns alone', () => {
    render(<App />);
    const second = (document.querySelectorAll('colgroup col')[2] as HTMLElement).style.width;
    fireEvent.doubleClick(document.querySelectorAll('thead .og-col-resize')[0] as HTMLElement);
    expect((document.querySelectorAll('colgroup col')[2] as HTMLElement).style.width).toBe(second);
  });
});
