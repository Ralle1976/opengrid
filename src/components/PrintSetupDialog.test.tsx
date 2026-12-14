import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { I18nProvider } from '../i18n/I18nContext';
import { DEFAULT_PAGE_SETUP } from '../engine/pageSetup';
import type { CellRange, PageSetup, SheetMeta } from '../types/grid';
import { PrintSetupDialog } from './PrintSetupDialog';

const sheet: SheetMeta = {
  id: 'sheet-1',
  name: 'Ledger',
  rows: 60,
  cols: 20,
  colWidths: {},
  styles: {},
  frozenRows: 0,
  frozenCols: 0,
  merges: [],
};

const selection: CellRange = { start: { row: 0, col: 0 }, end: { row: 7, col: 5 } };

function open(setup?: PageSetup) {
  const onApply = vi.fn<(next: PageSetup) => void>();
  const onClose = vi.fn();
  render(
    <I18nProvider>
      <PrintSetupDialog
        setup={setup}
        sheet={sheet}
        selection={selection}
        onApply={onApply}
        onClose={onClose}
      />
    </I18nProvider>
  );
  return { onApply, onClose };
}

const field = (label: string): HTMLSelectElement => screen.getByLabelText(label) as HTMLSelectElement;
const numberField = (label: string): HTMLInputElement => screen.getByLabelText(label) as HTMLInputElement;

describe('the print dialog', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('opengrid:locale', 'en');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts on the default page and hands the chosen page over', () => {
    const { onApply } = open();
    expect(field('Orientation').value).toBe(DEFAULT_PAGE_SETUP.orientation);
    expect(field('Paper').value).toBe('a4');
    expect(field('Margins').value).toBe('normal');

    fireEvent.change(field('Orientation'), { target: { value: 'portrait' } });
    fireEvent.change(field('Margins'), { target: { value: 'wide' } });
    expect(numberField('Top').value).toBe('25');
    fireEvent.change(field('Print area'), { target: { value: 'selection' } });
    fireEvent.click(screen.getByRole('button', { name: 'Print' }));

    expect(onApply).toHaveBeenCalledWith({
      orientation: 'portrait',
      size: 'a4',
      top: 25,
      bottom: 25,
      left: 25,
      right: 25,
      scale: 100,
      area: { minRow: 0, maxRow: 7, minCol: 0, maxCol: 5 },
    });
  });

  it('keeps custom margins when no preset matches, and clamps what is typed', () => {
    const { onApply } = open();
    fireEvent.change(numberField('Top'), { target: { value: '99' } });
    expect(numberField('Top').value).toBe('50');
    expect(field('Margins').value).toBe('custom');
    fireEvent.click(screen.getByRole('button', { name: 'Print' }));
    expect(onApply.mock.calls[0][0].top).toBe(50);
  });

  it('takes a fit instead of a percent, and carries the set area', () => {
    const set: PageSetup = {
      ...DEFAULT_PAGE_SETUP,
      fit: 'width',
      area: { minRow: 1, maxRow: 8, minCol: 0, maxCol: 4 },
    };
    const { onApply } = open(set);
    expect(field('Scaling').value).toBe('fitWidth');
    expect(field('Print area').value).toBe('set');
    expect(screen.getByRole('option', { name: 'The set area (A2:E9)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Print' }));
    expect(onApply).toHaveBeenCalledWith({ ...set, scale: undefined });
  });

  it('does not hand over anything when it is cancelled', () => {
    const { onApply, onClose } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('speaks German with the rest of the interface', () => {
    window.localStorage.setItem('opengrid:locale', 'de');
    open();
    expect(screen.getByRole('heading', { name: 'Drucken und Seitenlayout' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Abbrechen' })).toBeTruthy();
  });
});
