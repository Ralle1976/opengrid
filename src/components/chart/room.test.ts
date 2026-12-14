// The room of a chart on the page: laid out for the width of its card, between the least and the most.

import { describe, expect, it } from 'vitest';
import { chartRoom } from './room';

describe('the room of a chart', () => {
  it('is as wide as its card, where the card is narrower than the room a picture is drawn for', () => {
    expect(chartRoom(250, 'bar')).toEqual({ width: 250, height: 167 });
    expect(chartRoom(262.4, 'line')).toEqual({ width: 262, height: 175 });
  });

  it('is never laid out for less than a card can show a chart in', () => {
    expect(chartRoom(120, 'bar')).toEqual({ width: 200, height: 134 });
  });

  it('stays the room of the picture where the card is wider, so that the picture is shown enlarged', () => {
    expect(chartRoom(346, 'bar')).toEqual({ width: 320, height: 214 });
    expect(chartRoom(900, 'bar')).toEqual({ width: 320, height: 214 });
  });

  it('is as tall as it is wide for a radar, which is round and stays small in a flat picture', () => {
    expect(chartRoom(250, 'radar')).toEqual({ width: 250, height: 250 });
    expect(chartRoom(120, 'radar')).toEqual({ width: 200, height: 200 });
    expect(chartRoom(346, 'radar')).toEqual({ width: 320, height: 320 });
  });
});
