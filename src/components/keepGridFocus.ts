import type React from 'react';

/**
 * The keys of the grid hang on the focus of its viewport, and a browser moves that focus to a
 * button on the mouse down of a click. The chrome around the grid holds the focus back, so that
 * the keys work straight after a click on Bold or on a sheet tab; a field needs the focus and keeps it.
 */
export const keepGridFocus = (event: React.MouseEvent<HTMLElement>) => {
  const target = event.target;
  if (event.button === 0 && !(target instanceof Element && target.closest('input, textarea, select'))) {
    event.preventDefault();
  }
};
