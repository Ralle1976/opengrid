import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { I18nProvider } from '../i18n/I18nContext';
import type { ChartData } from '../engine/chartData';
import type { SelectionStats } from '../types/grid';
import type { ChartKind, SheetChart } from '../types/chart';
import { SelectionChartPanel } from './SelectionChartPanel';
import { chartOf } from './chart/testFixtures';

// The rail of the charts of the sheet: one list for every kind of chart, one card for every
// chart, and the numbers of the selection under them.

const STATS: SelectionStats = { count: 5, numericCount: 5, sum: 1234.5, avg: 246.9, min: 0.2, max: 600 };
const DATA: ChartData = chartOf(['Q1', 'Q2', 'Q3'], [10, 20, 30], [5, 15, 25]);

const chartOfKind = (id: string, kind: ChartKind, title: string): SheetChart => ({
  id,
  kind,
  title,
  minRow: 1,
  maxRow: 3,
  minCol: 0,
  maxCol: 2,
});

const renderRail = (charts: SheetChart[] = []) => {
  const handlers = {
    onAddChart: vi.fn(),
    onUpdateChart: vi.fn(),
    onRemoveChart: vi.fn(),
    onExportFailed: vi.fn(),
    onClose: vi.fn(),
  };
  const gridRef: React.RefObject<HTMLDivElement | null> = { current: null };
  const view = render(
    <I18nProvider>
      <div tabIndex={0} data-testid="grid" ref={gridRef} />
      <SelectionChartPanel
        rangeLabel="A2:C7"
        stats={STATS}
        charts={charts}
        chartData={charts.map(() => DATA)}
        {...handlers}
        returnFocusRef={gridRef}
      />
    </I18nProvider>
  );
  return { ...handlers, unmount: view.unmount };
};

const openKinds = () => {
  const button = screen.getByRole('button', { name: 'Add a chart' });
  fireEvent.click(button);
  return button;
};

describe('SelectionChartPanel', () => {
  it('offers every kind of chart from one list, in the order the interface knows them', () => {
    renderRail();
    expect(screen.queryByRole('menu')).toBeNull();

    openKinds();

    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Bar chart',
      'Stacked bar chart',
      'Line chart',
      'Combo chart',
      'Pie chart',
      'Radar chart',
      'Scatter chart',
      'Bubble chart',
      'Area chart',
      'Stacked area chart',
      'Doughnut chart',
    ]);
  });

  it.each([
    ['Area chart', 'area'],
    ['Stacked area chart', 'stackedArea'],
    ['Doughnut chart', 'doughnut'],
  ] as const)('adds the %s over the selection as a kind of its own', (name, kind) => {
    const { onAddChart } = renderRail();

    openKinds();
    fireEvent.click(screen.getByRole('menuitem', { name }));

    expect(onAddChart).toHaveBeenCalledExactlyOnceWith(kind);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('adds the kind that was chosen over the selection, and closes its list', () => {
    const { onAddChart } = renderRail();
    const button = openKinds();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Radar chart' }));

    expect(onAddChart).toHaveBeenCalledExactlyOnceWith('radar');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('gives the keys back to the grid after a kind was chosen with the mouse', () => {
    renderRail();
    openKinds();
    const item = screen.getByRole('menuitem', { name: 'Pie chart' });

    fireEvent.pointerDown(item);
    fireEvent.click(item);

    expect(document.activeElement).toBe(screen.getByTestId('grid'));
  });

  it('closes its list on Escape and puts the focus back on its button', () => {
    renderRail();
    const button = openKinds();

    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('closes on its button', () => {
    const { onClose } = renderRail();

    fireEvent.click(screen.getByRole('button', { name: 'Close the charts' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('says there is no chart yet, and stops saying so with the first one', () => {
    const { unmount } = renderRail();
    expect(screen.getByText(/No chart yet/)).toBeTruthy();
    unmount();

    renderRail([chartOfKind('c1', 'bar', 'A2:C7')]);

    expect(screen.queryByText(/No chart yet/)).toBeNull();
  });

  it('shows every chart of the sheet as a picture named by its title', () => {
    renderRail([chartOfKind('c1', 'bar', 'A2:C7'), chartOfKind('c2', 'pie', 'Sales by quarter')]);

    expect(screen.getByRole('img', { name: 'A2:C7' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Sales by quarter' })).toBeTruthy();
  });

  it('shows a chart of each kind learned last as a picture named by its title, under the name of its kind', () => {
    renderRail([
      chartOfKind('c1', 'area', 'Planned against actual'),
      chartOfKind('c2', 'stackedArea', 'What was sold'),
      chartOfKind('c3', 'doughnut', 'Share of the sales'),
    ]);

    expect(screen.getByRole('img', { name: 'Planned against actual' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'What was sold' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Share of the sales' })).toBeTruthy();
    expect(Array.from(document.querySelectorAll('.og-chart-card-kind'), (kind) => kind.textContent)).toEqual([
      'Area chart',
      'Stacked area chart',
      'Doughnut chart',
    ]);
  });

  it('hands what is done to a chart on by its id', () => {
    const { onUpdateChart, onRemoveChart } = renderRail([chartOfKind('c1', 'bar', 'A2:C7')]);

    fireEvent.click(screen.getByRole('button', { name: 'Format this chart' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Chart type' }), { target: { value: 'line' } });
    fireEvent.click(screen.getByRole('button', { name: 'Remove this chart' }));

    expect(onUpdateChart).toHaveBeenCalledExactlyOnceWith('c1', { kind: 'line' });
    expect(onRemoveChart).toHaveBeenCalledExactlyOnceWith('c1');
  });

  it('writes the numbers of the selection as the interface speaks', () => {
    renderRail();

    expect(screen.getByText('Sum')).toBeTruthy();
    expect(screen.getByText('1,234.5')).toBeTruthy();
    expect(screen.getByText('246.9')).toBeTruthy();
    expect(screen.getByText('0.2')).toBeTruthy();
    expect(screen.getByText('599.8')).toBeTruthy();
  });

  it('writes the numbers of the selection in German where the interface speaks German', () => {
    window.localStorage.setItem('opengrid:locale', 'de');
    try {
      renderRail();

      expect(screen.getByText('Summe')).toBeTruthy();
      expect(screen.getByText('1.234,5')).toBeTruthy();
      expect(screen.getByText('246,9')).toBeTruthy();
      expect(screen.getByText('0,2')).toBeTruthy();
      expect(screen.getByText('599,8')).toBeTruthy();
    } finally {
      window.localStorage.clear();
    }
  });
});
