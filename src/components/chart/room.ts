// The room of a chart on the page. Its picture is laid out for the width its card really has,
// so that the letters keep the size they were drawn for in a narrow rail instead of shrinking
// with a picture that was laid out for more room than there is.

import { useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';
import type { ChartKind } from '../../types/chart';

/** The room a picture is laid out for where the page says nothing about its card, and the most it is laid out for: a wider card shows the picture of this room enlarged. */
export const ROOM_WIDTH = 320;
export const ROOM_HEIGHT = 214;
/** A card narrower than this gets the picture of this width, shown smaller: there is no laying out a chart for less. */
const LEAST_WIDTH = 200;

/**
 * The room of a chart of a `kind` for a card `width` wide on the page. A radar is round: its
 * picture is as tall as it is wide, or the radar stays small under its title and over its legend.
 */
export function chartRoom(width: number, kind: ChartKind): { width: number; height: number } {
  const units = Math.max(LEAST_WIDTH, Math.min(ROOM_WIDTH, Math.round(width)));
  const height = kind === 'radar' ? units : Math.round((units * ROOM_HEIGHT) / ROOM_WIDTH);
  return { width: units, height };
}

/**
 * The width of the element on the page, now and whenever it changes; null where the page
 * measures nothing, as where nothing is drawn.
 */
export function usePageWidth(ref: RefObject<HTMLElement | null>): number | null {
  const [width, setWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const measured = element.getBoundingClientRect().width;
      setWidth(measured > 0 ? measured : null);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}
