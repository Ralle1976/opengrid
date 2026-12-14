import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TopBar } from './TopBar';
import { I18nProvider } from '../i18n/I18nContext';

// The top bar at both of its widths. Which commands sit in the bar and which hang in a list is
// read from the breakpoint the style sheets draw as well.

const originalMatchMedia = window.matchMedia;

const answerWidth = (narrow: boolean) => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: narrow && query === '(max-width: 767px)',
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
};

const control = (selector: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(selector);
  expect(found, `${selector} is in the top bar`).toBeTruthy();
  return found!;
};

afterEach(() => {
  cleanup();
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
});

const renderBar = () => {
  const handlers = {
    onTitleChange: vi.fn(),
    onImportFile: vi.fn(),
    onExportXlsx: vi.fn(),
    onExportOds: vi.fn(),
    onExportCsv: vi.fn(),
    onOpenExamples: vi.fn(),
    onPrint: vi.fn(),
    onToggleKeepLocal: vi.fn(),
    onDeleteAllLocal: vi.fn(),
    onSetLocale: vi.fn(),
    onOpenCommandPalette: vi.fn(),
    onToggleHelp: vi.fn(),
    onInsertPivot: vi.fn(),
    onRefreshPivot: vi.fn(),
  };
  render(
    <I18nProvider>
      <TopBar
        title="Q4 Operating Ledger"
        onTitleChange={handlers.onTitleChange}
        onImportFile={handlers.onImportFile}
        onExportXlsx={handlers.onExportXlsx}
        onExportOds={handlers.onExportOds}
        onExportCsv={handlers.onExportCsv}
        onOpenExamples={handlers.onOpenExamples}
        onPrint={handlers.onPrint}
        keepLocalCopy={false}
        onToggleKeepLocal={handlers.onToggleKeepLocal}
        onDeleteAllLocal={handlers.onDeleteAllLocal}
        locale="en"
        onSetLocale={handlers.onSetLocale}
        onOpenCommandPalette={handlers.onOpenCommandPalette}
        onToggleHelp={handlers.onToggleHelp}
        onInsertPivot={handlers.onInsertPivot}
        onRefreshPivot={handlers.onRefreshPivot}
        pivotDisabled={false}
        pivotRefreshDisabled={false}
        returnFocusRef={{ current: null }}
      />
    </I18nProvider>
  );
  return handlers;
};

const itemNames = () => screen.getAllByRole('menuitem').map((item) => item.textContent);

describe('TopBar', () => {
  it('gives every export a button of its own from 768px', () => {
    answerWidth(false);
    const handlers = renderBar();

    expect(screen.queryByRole('button', { name: 'Export' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull();
    for (const format of ['csv', 'ods', 'xlsx']) {
      const button = control(`[data-export="${format}"]`);
      expect(button.closest('[role="menu"]')).toBeNull();
      fireEvent.click(button);
    }
    expect(handlers.onExportCsv).toHaveBeenCalledTimes(1);
    expect(handlers.onExportOds).toHaveBeenCalledTimes(1);
    expect(handlers.onExportXlsx).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Examples & Demos' }));
    expect(handlers.onOpenExamples).toHaveBeenCalledTimes(1);
  });

  it('folds the exports and the lesser commands into two lists below 768px', () => {
    answerWidth(true);
    const handlers = renderBar();

    // A closed list holds nothing that a gate could reach for.
    expect(document.querySelector('[data-export]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Examples & Demos' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(itemNames()).toEqual([
      'Excel workbook (.xlsx)',
      'OpenDocument workbook (.ods)',
      'Active sheet (.csv)',
    ]);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Active sheet (.csv)' }));
    expect(handlers.onExportCsv).toHaveBeenCalledTimes(1);
    expect(handlers.onExportXlsx).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(itemNames()).toEqual(['Examples & Demos', 'Print…', 'Insert pivot table…', 'Refresh pivot']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Examples & Demos' }));
    expect(handlers.onOpenExamples).toHaveBeenCalledTimes(1);
    expect(handlers.onPrint).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Insert pivot table…' }));
    expect(handlers.onInsertPivot).toHaveBeenCalledTimes(1);
  });

  it('keeps the two privacy controls as buttons of their own at every width', () => {
    for (const narrow of [false, true]) {
      answerWidth(narrow);
      const handlers = renderBar();
      const width = narrow ? '767px' : 'wide';

      for (const selector of ['[data-privacy-keep]', '[data-privacy-delete-all]']) {
        const own = control(selector);
        expect(own.tagName, `${selector} at ${width}`).toBe('BUTTON');
        expect(own.closest('[role="menu"]'), `${selector} at ${width}`).toBeNull();
        expect(own.getAttribute('aria-haspopup'), `${selector} at ${width}`).toBeNull();
      }

      fireEvent.click(control('[data-privacy-keep]'));
      expect(handlers.onToggleKeepLocal).toHaveBeenCalledTimes(1);
      fireEvent.click(control('[data-privacy-delete-all]'));
      expect(handlers.onDeleteAllLocal).toHaveBeenCalledTimes(1);
      cleanup();
    }
  });

  it('opens the printer from a list that names the sheet it prints', () => {
    answerWidth(false);
    const handlers = renderBar();

    fireEvent.click(screen.getByRole('button', { name: 'Print' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Print…' }));

    expect(handlers.onPrint).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
