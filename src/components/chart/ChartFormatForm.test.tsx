import React, { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { I18nProvider } from '../../i18n/I18nContext';
import type { ChartFormat, ChartKind, ChartPatch, SheetChart } from '../../types/chart';
import { ChartFormatForm } from './ChartFormatForm';
import { chartOf } from './testFixtures';

// The form of the look of a chart. It hands nothing on while a field is being written in,
// so that one change of the chart is one change of the sheet, and so one step of the undo
// history.

const data = chartOf(['Q1', 'Q2', 'Q3'], [10, 20, 30], [5, 15, 25], [1, 2, 3]);

const chartOfKind = (kind: ChartKind, format?: ChartFormat): SheetChart => ({
  id: 'c1',
  kind,
  title: 'Sales',
  minRow: 0,
  maxRow: 3,
  minCol: 0,
  maxCol: 3,
  ...(format ? { format } : {}),
});

/** The form over a chart that takes a change the way the sheet does: the changed chart is what it shows next. */
const FormHarness: React.FC<{ chart: SheetChart; onUpdate: (patch: ChartPatch) => void }> = ({
  chart: atFirst,
  onUpdate,
}) => {
  const [chart, setChart] = useState(atFirst);
  return (
    <>
      <ChartFormatForm
        chart={chart}
        data={data}
        onUpdate={(patch) => {
          onUpdate(patch);
          const format = { ...chart.format, ...patch.format };
          setChart({
            ...chart,
            title: patch.title ?? chart.title,
            kind: patch.kind ?? chart.kind,
            ...(Object.keys(format).length > 0 ? { format } : {}),
          });
        }}
      />
      <button type="button" onClick={() => setChart(atFirst)}>
        Undo
      </button>
    </>
  );
};

const renderForm = (chart: SheetChart) => {
  const onUpdate = vi.fn();
  render(
    <I18nProvider>
      <FormHarness chart={chart} onUpdate={onUpdate} />
    </I18nProvider>
  );
  return onUpdate;
};

/** Writes in a field the way a person does: the field is focused, and Enter leaves it. */
const typeAndLeave = (field: HTMLElement, text: string) => {
  field.focus();
  fireEvent.change(field, { target: { value: text } });
  fireEvent.keyDown(field, { key: 'Enter' });
};

const swatch = (wearer: string, name: string) =>
  within(screen.getByRole('radiogroup', { name: wearer })).getByRole('radio', { name });

const wearers = () => screen.getAllByRole('radiogroup').map((group) => group.getAttribute('aria-label'));

describe('ChartFormatForm', () => {
  it('hands a title on once the field is left by Enter, trimmed, and not while it is written in', () => {
    const onUpdate = renderForm(chartOfKind('bar'));
    const title = screen.getByRole('textbox', { name: 'Title' });

    typeAndLeave(title, '  Quarterly numbers  ');

    expect(onUpdate).toHaveBeenCalledExactlyOnceWith({ title: 'Quarterly numbers' });
    expect((title as HTMLInputElement).value).toBe('Quarterly numbers');
  });

  it('hands a title on where the field is left by a tab', () => {
    const onUpdate = renderForm(chartOfKind('bar'));
    const title = screen.getByRole('textbox', { name: 'Title' });

    fireEvent.change(title, { target: { value: 'Quarterly numbers' } });
    fireEvent.blur(title);

    expect(onUpdate).toHaveBeenCalledExactlyOnceWith({ title: 'Quarterly numbers' });
  });

  it('gives a field its old text back on Escape, and hands nothing on', () => {
    const onUpdate = renderForm(chartOfKind('bar'));
    const title = screen.getByRole('textbox', { name: 'Title' });
    typeAndLeave(title, 'Quarterly numbers');

    title.focus();
    fireEvent.change(title, { target: { value: 'Scrapped' } });
    fireEvent.keyDown(title, { key: 'Escape' });

    expect((title as HTMLInputElement).value).toBe('Quarterly numbers');
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  it('hands nothing on where a field is left with the text it came with', () => {
    const onUpdate = renderForm(chartOfKind('bar'));
    const title = screen.getByRole('textbox', { name: 'Title' });

    fireEvent.blur(title);

    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('shows a title the old one again where its field is left empty', () => {
    const onUpdate = renderForm(chartOfKind('bar'));
    const title = screen.getByRole('textbox', { name: 'Title' });

    typeAndLeave(title, '');

    expect((title as HTMLInputElement).value).toBe('Sales');
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('follows a title that changed from elsewhere, as by an undo', () => {
    renderForm(chartOfKind('bar'));
    const title = screen.getByRole('textbox', { name: 'Title' }) as HTMLInputElement;
    typeAndLeave(title, 'Quarterly numbers');
    expect(title.value).toBe('Quarterly numbers');

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

    expect(title.value).toBe('Sales');
  });

  it('changes the kind from its list', () => {
    const onUpdate = renderForm(chartOfKind('bar'));

    fireEvent.change(screen.getByRole('combobox', { name: 'Chart type' }), { target: { value: 'pie' } });

    expect(onUpdate).toHaveBeenCalledExactlyOnceWith({ kind: 'pie' });
  });

  it('offers the three kinds learned last by name, and changes a chart to each as a kind of its own', () => {
    const onUpdate = renderForm(chartOfKind('bar'));
    const list = screen.getByRole('combobox', { name: 'Chart type' });

    expect(within(list).getAllByRole('option').map((option) => option.textContent)).toEqual([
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

    for (const kind of ['area', 'stackedArea', 'doughnut'] as const) {
      fireEvent.change(list, { target: { value: kind } });
      // A stacked area goes on as that kind: not as an area with a flag on its look.
      expect(onUpdate).toHaveBeenLastCalledWith({ kind });
    }
    expect(onUpdate).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['an area chart', 'area'],
    ['a stacked area chart', 'stackedArea'],
  ] as const)('offers %s everything a line chart has: legend, labels, gridlines, both axes and a colour per series', (_, kind) => {
    renderForm(chartOfKind(kind));

    expect(screen.getByRole('checkbox', { name: 'Legend' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Data labels' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Gridlines' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'X axis' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Y axis' })).toBeTruthy();
    expect(wearers()).toEqual(['Series 1', 'Series 2', 'Series 3']);
  });

  it('offers a doughnut what a pie has, and nothing to set its hole by', () => {
    const onUpdate = renderForm(chartOfKind('doughnut'));

    expect(screen.getByRole('checkbox', { name: 'Legend' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Data labels' })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'X axis' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Y axis' })).toBeNull();
    // A doughnut has no axes, so it has no gridlines to switch: a switch that changed nothing would be a lie.
    expect(screen.queryByRole('checkbox', { name: 'Gridlines' })).toBeNull();
    expect(wearers()).toEqual(['Q1', 'Q2', 'Q3']);
    // The hole is the grid's own: the form has no number to write, and says no word of it.
    expect(screen.queryByRole('spinbutton')).toBeNull();
    expect(within(screen.getByRole('group', { name: 'Format of the chart' })).queryByText(/hole|inner|radius/i)).toBeNull();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Data labels' }));

    // The look of a doughnut has no part for the hole, so none can be handed on.
    expect(onUpdate).toHaveBeenCalledExactlyOnceWith({ format: { dataLabels: true } });
  });

  it('offers a bar chart everything: legend, labels, gridlines, both axes and a colour per series', () => {
    renderForm(chartOfKind('bar'));

    expect(screen.getByRole('checkbox', { name: 'Legend' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Data labels' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Gridlines' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'X axis' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Y axis' })).toBeTruthy();
    expect(wearers()).toEqual(['Series 1', 'Series 2', 'Series 3']);
  });

  it('offers a bubble chart one colour, a grid and axes, but no legend and no labels', () => {
    renderForm(chartOfKind('bubble'));

    expect(screen.queryByRole('checkbox', { name: 'Legend' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Data labels' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Gridlines' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'X axis' })).toBeTruthy();
    expect(wearers()).toEqual(['Series 1']);
  });

  it('offers a scatter chart no labels', () => {
    renderForm(chartOfKind('scatter'));

    expect(screen.queryByRole('checkbox', { name: 'Data labels' })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Y axis' })).toBeTruthy();
  });

  it('offers a radar chart neither axes, nor gridlines, nor labels', () => {
    renderForm(chartOfKind('radar'));

    expect(screen.queryByRole('textbox', { name: 'X axis' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Gridlines' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Data labels' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Legend' })).toBeTruthy();
  });

  it('offers a pie chart no axes and no gridlines, and a colour to every slice by its category', () => {
    renderForm(chartOfKind('pie'));

    expect(screen.queryByRole('textbox', { name: 'X axis' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Gridlines' })).toBeNull();
    expect(wearers()).toEqual(['Q1', 'Q2', 'Q3']);
  });

  it('lays a toggle and the name of an axis over the look, and leaves the rest of it alone', () => {
    const onUpdate = renderForm(chartOfKind('line', { legend: true, gridlines: false }));

    fireEvent.click(screen.getByRole('checkbox', { name: 'Legend' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Gridlines' }));
    typeAndLeave(screen.getByRole('textbox', { name: 'Y axis' }), 'Revenue');

    expect(onUpdate.mock.calls).toEqual([
      [{ format: { legend: false } }],
      [{ format: { gridlines: true } }],
      [{ format: { yAxisTitle: 'Revenue' } }],
    ]);
  });

  it('clears the name of an axis where its field is left empty', () => {
    const onUpdate = renderForm(chartOfKind('line', { yAxisTitle: 'Revenue' }));

    typeAndLeave(screen.getByRole('textbox', { name: 'Y axis' }), '');

    expect(onUpdate).toHaveBeenCalledExactlyOnceWith({ format: { yAxisTitle: '' } });
  });

  it('gives one series its colour and leaves the others on the colour of the grid', () => {
    const onUpdate = renderForm(chartOfKind('bar'));

    fireEvent.click(swatch('Series 2', '#7D6A9A'));

    expect(onUpdate).toHaveBeenCalledExactlyOnceWith({
      format: { colors: ['1B5E3F', '7D6A9A', 'A15C2E'] },
    });
  });

  it('keeps every colour in its place where one series goes back to the colour of the grid', () => {
    const onUpdate = renderForm(chartOfKind('bar', { colors: ['FF0000', '00FF00', '0000FF'] }));

    fireEvent.click(swatch('Series 2', 'Automatic'));

    expect(onUpdate).toHaveBeenCalledExactlyOnceWith({
      format: { colors: ['FF0000', '3D6B8C', '0000FF'] },
    });
  });

  it('offers a colour that came out of a file beside those of the grid, and shows it as the one worn', () => {
    renderForm(chartOfKind('bar', { colors: ['123456'] }));

    expect(swatch('Series 1', '#123456').getAttribute('aria-checked')).toBe('true');
    expect(swatch('Series 1', '#1B5E3F').getAttribute('aria-checked')).toBe('false');
  });

  it('wears no colour of its own where the chart came without one', () => {
    renderForm(chartOfKind('bar'));

    expect(swatch('Series 1', 'Automatic').getAttribute('aria-checked')).toBe('true');
  });

  it('speaks German', () => {
    window.localStorage.setItem('opengrid:locale', 'de');
    try {
      renderForm(chartOfKind('bar'));

      expect(screen.getByRole('group', { name: 'Format des Diagramms' })).toBeTruthy();
      expect(screen.getByRole('textbox', { name: 'Titel' })).toBeTruthy();
      expect(screen.getByRole('combobox', { name: 'Diagrammtyp' })).toBeTruthy();
      expect(screen.getByRole('checkbox', { name: 'Datenbeschriftungen' })).toBeTruthy();
      expect(screen.getByText('Farben')).toBeTruthy();
      expect(screen.getAllByRole('radio', { name: 'Automatisch' })).toHaveLength(3);
    } finally {
      window.localStorage.clear();
    }
  });
});
