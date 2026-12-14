import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nProvider } from '../../i18n/I18nContext';
import type { SheetChart } from '../../types/chart';
import { ChartCard } from './ChartCard';
import { exportChartPng } from './exportChartPng';
import { chartOf } from './testFixtures';

vi.mock('./exportChartPng', () => ({ exportChartPng: vi.fn() }));

// One chart as a card: its picture, the line that says how it reads its range where that is
// not plain, and the line under it that names its kind and holds what can be done with it.

const data = chartOf(['Q1', 'Q2', 'Q3'], [10, 20, 30], [5, 15, 25]);

const chartOfKind = (kind: SheetChart['kind']): SheetChart => ({
  id: 'c1',
  kind,
  title: 'Sales',
  minRow: 0,
  maxRow: 3,
  minCol: 0,
  maxCol: 2,
});

const renderCard = (kind: SheetChart['kind']) => {
  const onUpdate = vi.fn();
  const onRemove = vi.fn();
  const onExportFailed = vi.fn();
  const view = render(
    <I18nProvider>
      <ChartCard
        chart={chartOfKind(kind)}
        data={data}
        locale="en-US"
        onUpdate={onUpdate}
        onRemove={onRemove}
        onExportFailed={onExportFailed}
      />
    </I18nProvider>
  );
  return { onUpdate, onRemove, onExportFailed, unmount: view.unmount };
};

describe('ChartCard', () => {
  it('shows the picture under the title of the chart, and names its kind under the picture', () => {
    renderCard('bar');

    expect(screen.getByRole('img', { name: 'Sales' })).toBeTruthy();
    expect(screen.getByText('Bar chart')).toBeTruthy();
  });

  it('lays its picture out for the width of its card, and never for more than the full room', () => {
    // jsdom measures nothing: the test stands in the page and says how wide the card is.
    const measured = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 250 } as DOMRect);
    try {
      const { unmount } = renderCard('bar');
      expect(document.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 250 167');
      unmount();
      measured.mockReturnValue({ width: 900 } as DOMRect);
      renderCard('bar');
      expect(document.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 320 214');
    } finally {
      measured.mockRestore();
    }
  });

  it('lays its picture out again where the page changes the width of its card, and stops measuring once the card is gone', () => {
    let resized: (() => void) | undefined;
    const stop = vi.fn();
    const measured = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 346 } as DOMRect);
    // jsdom has no observer of sizes: the test stands in the page and says when the card changed.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe() {}
        disconnect = stop;
      }
    );
    try {
      const { unmount } = renderCard('bar');
      const picture = () => document.querySelector('svg')?.getAttribute('viewBox');
      expect(picture()).toBe('0 0 320 214');
      measured.mockReturnValue({ width: 250 } as DOMRect);
      act(() => resized?.());
      expect(picture()).toBe('0 0 250 167');
      unmount();
      expect(stop).toHaveBeenCalledTimes(1);
    } finally {
      measured.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('lays the picture of a radar as tall as it is wide, for a radar is round', () => {
    const measured = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 250 } as DOMRect);
    try {
      renderCard('radar');
      expect(document.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 250 250');
    } finally {
      measured.mockRestore();
    }
  });

  it('says how a kind reads its range where its picture does not, and nothing where it is plain', () => {
    const hints: [SheetChart['kind'], string][] = [
      ['combo', 'Every series but the last is drawn as bars, the last as a line.'],
      ['scatter', 'The numbers of the first column place the points along the x axis.'],
      ['bubble', 'The first series places the bubbles, the second gives them their size.'],
    ];
    for (const [kind, hint] of hints) {
      const { unmount } = renderCard(kind);
      expect(screen.getByText(hint)).toBeTruthy();
      unmount();
    }

    renderCard('bar');
    expect(document.querySelector('.og-chart-hint')).toBeNull();
  });

  it('opens its form on the format button, and closes it on the same one', () => {
    renderCard('bar');
    const format = screen.getByRole('button', { name: 'Format this chart' });
    expect(format.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('group', { name: 'Format of the chart' })).toBeNull();

    fireEvent.click(format);
    expect(format.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('group', { name: 'Format of the chart' })).toBeTruthy();

    fireEvent.click(format);
    expect(format.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('group', { name: 'Format of the chart' })).toBeNull();
  });

  it('hands a change made in its form on as a patch', () => {
    const { onUpdate } = renderCard('bar');

    fireEvent.click(screen.getByRole('button', { name: 'Format this chart' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Chart type' }), { target: { value: 'pie' } });

    expect(onUpdate).toHaveBeenCalledExactlyOnceWith({ kind: 'pie' });
  });

  it('saves the picture of the chart under the title of the chart when asked', async () => {
    vi.mocked(exportChartPng).mockResolvedValue(undefined);
    renderCard('bar');

    fireEvent.click(screen.getByRole('button', { name: 'Save as PNG' }));

    await waitFor(() => expect(exportChartPng).toHaveBeenCalledTimes(1));
    const [svg, title] = vi.mocked(exportChartPng).mock.calls[0];
    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(svg.querySelector('[data-mark]')).toBeTruthy();
    expect(title).toBe('Sales');
  });

  it('says so where no picture could be saved', async () => {
    vi.mocked(exportChartPng).mockRejectedValue(new Error('no canvas'));
    const { onExportFailed } = renderCard('bar');

    fireEvent.click(screen.getByRole('button', { name: 'Save as PNG' }));

    await waitFor(() => expect(onExportFailed).toHaveBeenCalledTimes(1));
  });

  it('is taken away from the sheet on its button', () => {
    const { onRemove } = renderCard('bar');

    fireEvent.click(screen.getByRole('button', { name: 'Remove this chart' }));

    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('shows an interactive readout on hover and pins it on click for bar and line marks', () => {
    renderCard('bar');
    const firstBar = document.querySelector('[data-mark="bar"]')!;
    fireEvent.mouseMove(firstBar);
    expect(screen.getByTestId('chart-readout').textContent).toContain('Q1');

    fireEvent.mouseLeave(document.querySelector('.og-chart-figure')!);
    expect(screen.queryByTestId('chart-readout')).toBeNull();

    fireEvent.click(firstBar);
    expect(screen.getByTestId('chart-readout').className).toContain('is-pinned');
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(screen.queryByTestId('chart-readout')).toBeNull();
  });
});
