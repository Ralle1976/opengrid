import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, createEvent } from '@testing-library/react';
import { I18nProvider } from '../i18n/I18nContext';
import type { SheetMeta } from '../types/grid';
import { SheetTabsBar } from './SheetTabsBar';

function makeSheet(id: string, name: string, hidden?: 'hidden' | 'veryHidden'): SheetMeta {
  return {
    id,
    name,
    rows: 10,
    cols: 5,
    colWidths: {},
    styles: {},
    frozenRows: 0,
    frozenCols: 0,
    merges: [],
    ...(hidden ? { hidden } : {}),
  };
}

describe('SheetTabsBar visibility (#32)', () => {
  it('omits hidden and veryHidden sheets from tabs while preserving real sheet indices', () => {
    const onSelectSheet = vi.fn();
    const sheets = [
      makeSheet('s0', 'Secret Calc', 'hidden'),
      makeSheet('s1', 'Public'),
      makeSheet('s2', 'Very Hidden', 'veryHidden'),
      makeSheet('s3', 'Summary'),
    ];

    render(
      <I18nProvider>
        <SheetTabsBar
          sheets={sheets}
          activeSheetIndex={1}
          stats={{ count: 1, numericCount: 0, sum: 0, avg: 0, min: 0, max: 0 }}
          onSelectSheet={onSelectSheet}
          onAddSheet={vi.fn()}
          onRenameSheet={vi.fn()}
          onDeleteSheet={vi.fn()}
          onDuplicateSheet={vi.fn()}
          onMoveSheet={vi.fn()}
        />
      </I18nProvider>
    );

    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Public', 'Summary']);
    expect(screen.queryByText('Secret Calc')).toBeNull();
    expect(screen.queryByText('Very Hidden')).toBeNull();

    fireEvent.click(tabs[1]);
    expect(onSelectSheet).toHaveBeenCalledWith(3);
  });

  it('prevents deleting the last visible sheet even when hidden sheets exist', () => {
    const sheets = [
      makeSheet('s0', 'Public'),
      makeSheet('s1', 'Secret Calc', 'hidden'),
    ];

    render(
      <I18nProvider>
        <SheetTabsBar
          sheets={sheets}
          activeSheetIndex={0}
          stats={{ count: 1, numericCount: 0, sum: 0, avg: 0, min: 0, max: 0 }}
          onSelectSheet={vi.fn()}
          onAddSheet={vi.fn()}
          onRenameSheet={vi.fn()}
          onDeleteSheet={vi.fn()}
          onDuplicateSheet={vi.fn()}
          onMoveSheet={vi.fn()}
        />
      </I18nProvider>
    );

    expect(screen.getAllByRole('tab')).toHaveLength(1);
    expect(screen.queryByLabelText(/Delete sheet/i)).toBeNull();
  });
});

describe('the tab of a sheet', () => {
  const renderBar = () => {
    const onDeleteSheet = vi.fn();
    const onSelectSheet = vi.fn();
    render(
      <I18nProvider>
        <SheetTabsBar
          sheets={[makeSheet('s0', 'Sheet1'), makeSheet('s1', 'Sheet2')]}
          activeSheetIndex={0}
          stats={{ count: 0, numericCount: 0, sum: 0, avg: 0, min: 0, max: 0 }}
          onSelectSheet={onSelectSheet}
          onAddSheet={vi.fn()}
          onRenameSheet={vi.fn()}
          onDeleteSheet={onDeleteSheet}
          onDuplicateSheet={vi.fn()}
          onMoveSheet={vi.fn()}
        />
      </I18nProvider>
    );
    return { onDeleteSheet, onSelectSheet };
  };

  it('holds a name and nothing that can be pressed on its own; the way to take the sheet away stands beside it', () => {
    const { onDeleteSheet, onSelectSheet } = renderBar();
    const tab = screen.getByRole('tab', { name: 'Sheet2' });
    expect(tab.querySelector('button, [role="button"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Sheet2' }));
    expect(onDeleteSheet).toHaveBeenCalledWith(1);
    expect(onSelectSheet).not.toHaveBeenCalled();
  });

  it('leaves the keys of a name being typed to the field: a space is a letter, not the tab', () => {
    const { onSelectSheet } = renderBar();
    const tab = screen.getByRole('tab', { name: 'Sheet1' });
    fireEvent.doubleClick(tab);
    const field = document.querySelector<HTMLInputElement>('.og-sheet-tab input')!;
    expect(field.getAttribute('aria-label')).toBe('Rename sheet Sheet1');
    const space = createEvent.keyDown(field, { key: ' ' });
    fireEvent(field, space);
    expect(space.defaultPrevented).toBe(false);
    expect(onSelectSheet).not.toHaveBeenCalled();
  });
});
