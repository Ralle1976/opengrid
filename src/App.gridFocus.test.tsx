import { beforeEach, describe, expect, it } from 'vitest';
import { createEvent, fireEvent, render } from '@testing-library/react';
import { App } from './App';

/**
 * The keys of the grid hang on the focus of its viewport. A click on the chrome around it — a
 * button of the toolbar, a sheet tab — is to leave that focus where it is, and a list of the
 * toolbar is to hand it back after a choice made with the mouse.
 */

const viewport = (): HTMLElement => document.querySelector('[role="grid"]') as HTMLElement;
const tab = (index: number): HTMLElement => document.querySelectorAll('[role="tab"]')[index] as HTMLElement;
const addSheet = (): HTMLElement => document.querySelector('.og-sheet-tabs button') as HTMLElement;

/** Whether the mouse down of a click on `element` is held back, which keeps the focus where it is. */
function held(element: Element, button = 0): boolean {
  const press = createEvent.mouseDown(element, { button });
  fireEvent(element, press);
  return press.defaultPrevented;
}

describe('the keys after a click around the grid', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('holds the focus back from a button of the toolbar, its bare chrome and a sheet tab', () => {
    render(<App />);
    expect(held(toolbarButton('Bold'))).toBe(true);
    expect(held(document.querySelector('.og-toolbar .og-divider-v') as Element)).toBe(true);
    expect(held(tab(0))).toBe(true);
    expect(held(addSheet())).toBe(true);
    // A list needs the focus to open, and the right mouse button opens a menu.
    expect(held(document.querySelector('.og-toolbar select') as Element)).toBe(false);
    expect(held(tab(0), 2)).toBe(false);
  });

  it('still adds and switches sheets through the clicks it holds back', () => {
    render(<App />);
    // The clean workbook opens with one sheet; adding a sheet creates Sheet2 at the end.
    fireEvent.click(addSheet());
    expect(document.querySelectorAll('[role="tab"]')).toHaveLength(2);
    expect(tab(1).getAttribute('aria-selected')).toBe('true');

    fireEvent.click(tab(0));
    expect(tab(0).getAttribute('aria-selected')).toBe('true');
  });

  it('lets the focus go while a name is typed, because a click elsewhere commits the name by the blur', () => {
    render(<App />);
    fireEvent.click(addSheet());
    fireEvent.doubleClick(tab(0));
    expect(document.querySelector('.og-sheet-tab input')).not.toBeNull();

    expect(held(tab(1))).toBe(false);
  });

  it('hands the focus back to the grid after a choice made with the mouse in a list of the toolbar', () => {
    render(<App />);
    viewport().focus();
    const select = document.querySelector('.og-toolbar select') as HTMLSelectElement;

    // The keys: the value changes without a pointer, and the keyboard stays where it works.
    select.focus();
    fireEvent.change(select, { target: { value: 'currency' } });
    expect(document.activeElement).toBe(select);

    // The mouse: the list was opened by a pointer, and the grid gets its focus back.
    fireEvent.pointerDown(select);
    fireEvent.change(select, { target: { value: 'number' } });
    expect(document.activeElement).toBe(viewport());
  });
});

function toolbarButton(label: string): HTMLElement {
  const button = [...document.querySelectorAll('.og-toolbar button')].find(
    (element) => element.getAttribute('aria-label') === label
  );
  if (!button) throw new Error(`no toolbar button ${label}`);
  return button as HTMLElement;
}
