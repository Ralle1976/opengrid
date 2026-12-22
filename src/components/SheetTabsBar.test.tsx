import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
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
