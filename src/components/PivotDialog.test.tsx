import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { PivotValueField } from '../extensions/pivot';
import { de } from '../i18n/de';
import { en } from '../i18n/en';
import type { Messages } from '../i18n/messages';
import { PivotDialog } from './PivotDialog';

// The form that builds a pivot, read the way a screen reader reads it: the name of the menu
// of a list, what it says when nothing is left to add, and the limits the form names instead
// of leaving them to be found out. And the way a keyboard takes through its lists, which
// no pointer shows.

const FIELDS = [
  { col: 0, name: 'Region' },
  { col: 1, name: 'Product' },
  { col: 2, name: 'Amount' },
];

/** The catalogue as the interface speaks it. */
function speaker(words: Messages) {
  return (key: string, vars?: Record<string, string | number>) => {
    let text: string = words[key as keyof Messages] ?? key;
    for (const [name, value] of Object.entries(vars ?? {})) text = text.replaceAll(`{${name}}`, String(value));
    return text;
  };
}

/**
 * Opens the form over a source of three fields, with the given fields in its row list.
 * Returns what the row list reports: the fields it holds after a step was taken.
 */
function openForm(t: ReturnType<typeof speaker>, rowFields: PivotValueField[] = []): ReturnType<typeof vi.fn> {
  const onRowFieldsChange = vi.fn();
  render(
    <PivotDialog
      open
      onClose={vi.fn()}
      source="Data!A1:C4"
      onSourceChange={vi.fn()}
      hasHeader
      onHasHeaderChange={vi.fn()}
      rowFields={rowFields}
      onRowFieldsChange={onRowFieldsChange}
      columnFields={[]}
      onColumnFieldsChange={vi.fn()}
      valueFields={[]}
      onValueFieldsChange={vi.fn()}
      totalsRows={false}
      onTotalsRowsChange={vi.fn()}
      totalsColumns={false}
      onTotalsColumnsChange={vi.fn()}
      target="Pivot"
      onTargetChange={vi.fn()}
      availableFields={FIELDS}
      refusal={null}
      onCreate={vi.fn()}
      t={t}
      returnFocusRef={{ current: null }}
    />
  );
  return onRowFieldsChange;
}

/** The add button of a list; the four buttons stand in the order of the lists. */
function addButton(t: ReturnType<typeof speaker>, list: 0 | 1 | 2 | 3): HTMLElement {
  return screen.getAllByRole('button', { name: t('pivot.field.add') })[list];
}

/** The menu a list's add button opens, pressed the way a pointer presses it. */
function menuOf(t: ReturnType<typeof speaker>, list: 0 | 1 | 2 | 3): HTMLElement {
  // A pointer that goes to another list closes the menu that stood open.
  fireEvent.mouseDown(document.body);
  const button = addButton(t, list);
  fireEvent.mouseDown(button);
  fireEvent.click(button);
  return screen.getByRole('listbox', { name: t('pivot.field.addMenuAria') });
}

const textsOf = (menu: HTMLElement): string[] =>
  within(menu)
    .queryAllByRole('option')
    .map((option) => option.textContent);

describe('the pivot form', () => {
  it.each([['English', en], ['German', de]] as const)('names its limits in %s, where the pivot is made', (_, words) => {
    const t = speaker(words);
    openForm(t);

    // A sheet of values: no drill-down and no GETPIVOTDATA, read on building and on refreshing only.
    expect(screen.getByText(t('pivot.form.limits'))).toBeTruthy();
    // What a later version brings.
    expect(screen.getByText(t('pivot.form.later'))).toBeTruthy();
    // A pivot of Excel's or Calc's own is neither written nor read.
    expect(screen.getByText(t('pivot.form.native'))).toBeTruthy();
  });

  it('names the menu of a list, and offers the fields not placed yet', () => {
    const t = speaker(en);
    openForm(t);
    const menu = menuOf(t, 0);
    expect(menu.getAttribute('aria-label')).toBe('Choose a field to add');
    expect(textsOf(menu)).toEqual(['Region', 'Product', 'Amount']);
  });

  it('says so when a list holds every field, in the language of the interface', () => {
    const t = speaker(de);
    openForm(t, FIELDS.map((field) => ({ ...field, agg: 'sum' })));
    const menu = menuOf(t, 0);
    expect(within(menu).getByText('Alle Felder hinzugefügt')).toBeTruthy();
    expect(textsOf(menu)).toEqual([]);
    // A list that holds nothing yet is offered the fields the other list took as well.
    expect(textsOf(menuOf(t, 1))).toEqual(['Region', 'Product', 'Amount']);
  });

  it('says of the filter list that its fields come later, not that every field is placed', () => {
    const t = speaker(en);
    openForm(t);
    const menu = menuOf(t, 3);
    expect(within(menu).getByText('Filter fields coming in a later version.')).toBeTruthy();
    expect(textsOf(menu)).toEqual([]);
  });

  it('closes the menu of a list when its own button is pressed again', () => {
    const t = speaker(en);
    openForm(t);
    menuOf(t, 0);

    const button = addButton(t, 0);
    fireEvent.mouseDown(button);
    fireEvent.click(button);
    expect(screen.queryByRole('listbox', { name: t('pivot.field.addMenuAria') })).toBeNull();
  });

  it('adds a field and takes one out from the keyboard alone, where no pointer goes', () => {
    const t = speaker(en);
    const reported = openForm(t, [{ col: 0, name: 'Region', agg: 'sum' }]);
    const menuName = t('pivot.field.addMenuAria');
    const region = { col: 0, name: 'Region', agg: 'sum' };

    // Tab reaches the add button, a real button, and Enter presses it as a click does.
    const button = addButton(t, 0);
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    // Tab reaches a field of the menu, and Enter places it with the sum it starts with.
    const option = within(screen.getByRole('listbox', { name: menuName })).getByText('Product');
    option.focus();
    expect(document.activeElement).toBe(option);
    fireEvent.keyDown(option, { key: 'Enter' });
    expect(reported).toHaveBeenLastCalledWith([region, { col: 1, name: 'Product', agg: 'sum' }]);
    // The menu closes once the field is placed.
    expect(screen.queryByRole('listbox', { name: menuName })).toBeNull();

    // Space places a field as Enter does.
    fireEvent.click(button);
    const second = within(screen.getByRole('listbox', { name: menuName })).getByText('Amount');
    second.focus();
    expect(document.activeElement).toBe(second);
    fireEvent.keyDown(second, { key: ' ' });
    expect(reported).toHaveBeenLastCalledWith([region, { col: 2, name: 'Amount', agg: 'sum' }]);

    // Tab reaches the button that takes a field out of the list, and Enter takes it out.
    const remove = screen.getByRole('button', { name: t('pivot.field.removeAria', { field: 'Region' }) });
    remove.focus();
    expect(document.activeElement).toBe(remove);
    fireEvent.click(remove);
    expect(reported).toHaveBeenLastCalledWith([]);
  });

  it('supports multiple aggregations per Value field, valueFormat selection, and stored pivot refresh', () => {
    const t = speaker(en);
    const onValueFieldsChange = vi.fn();
    const onValueFormatChange = vi.fn();
    const onRefreshPivot = vi.fn();

    render(
      <PivotDialog
        open
        onClose={vi.fn()}
        source="Data!A1:C4"
        onSourceChange={vi.fn()}
        hasHeader
        onHasHeaderChange={vi.fn()}
        rowFields={[{ col: 0, name: 'Region', agg: 'sum' }]}
        onRowFieldsChange={vi.fn()}
        columnFields={[]}
        onColumnFieldsChange={vi.fn()}
        valueFields={[
          { col: 2, name: 'Amount', agg: 'sum' },
          { col: 2, name: 'Amount', agg: 'average' },
        ]}
        onValueFieldsChange={onValueFieldsChange}
        totalsRows
        onTotalsRowsChange={vi.fn()}
        totalsColumns={false}
        onTotalsColumnsChange={vi.fn()}
        valueFormat="auto"
        onValueFormatChange={onValueFormatChange}
        hasStoredPivot
        onRefreshPivot={onRefreshPivot}
        target="Pivot"
        onTargetChange={vi.fn()}
        availableFields={FIELDS}
        refusal={null}
        onCreate={vi.fn()}
        t={t}
        returnFocusRef={{ current: null }}
      />
    );

    // Rows do NOT show aggregation dropdowns, only the two Value items do
    const aggSelects = screen.getAllByRole('combobox', { name: /Aggregation for/i });
    expect(aggSelects).toHaveLength(2);

    // Adding Amount a 3rd time picks the next unused aggregation ('count')
    const valMenu = menuOf(t, 2);
    fireEvent.click(within(valMenu).getByText('Amount'));
    expect(onValueFieldsChange).toHaveBeenLastCalledWith([
      { col: 2, name: 'Amount', agg: 'sum' },
      { col: 2, name: 'Amount', agg: 'average' },
      { col: 2, name: 'Amount', agg: 'count' },
    ]);

    // Switching the 2nd Value item's aggregation to 'min' keeps the 1st as 'sum'
    fireEvent.change(aggSelects[1], { target: { value: 'min' } });
    expect(onValueFieldsChange).toHaveBeenLastCalledWith([
      { col: 2, name: 'Amount', agg: 'sum' },
      { col: 2, name: 'Amount', agg: 'min' },
    ]);

    // Selecting Value Format calls onValueFormatChange
    const fmtSelect = document.getElementById('pivot-value-format') as HTMLSelectElement;
    fireEvent.change(fmtSelect, { target: { value: 'currencyEur' } });
    expect(onValueFormatChange).toHaveBeenCalledWith('currencyEur');

    // Stored pivot refresh button works in 1 click
    fireEvent.click(screen.getByRole('button', { name: t('pivot.command.refresh') }));
    expect(onRefreshPivot).toHaveBeenCalledTimes(1);
  });
});
