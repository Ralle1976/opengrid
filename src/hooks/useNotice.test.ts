import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useNotice } from './useNotice';

describe('useNotice', () => {
  it('numbers every report, the same words a second time included', () => {
    const { result } = renderHook(() => useNotice());
    act(() => {
      result.current.confirm('Sorted.');
    });
    expect(result.current.notice).toEqual({ text: 'Sorted.', kind: 'done', serial: 1 });
    act(() => {
      result.current.confirm('Sorted.');
    });
    expect(result.current.notice).toEqual({ text: 'Sorted.', kind: 'done', serial: 2 });
    act(() => {
      result.current.show('The range is merged.');
    });
    expect(result.current.notice).toEqual({ text: 'The range is merged.', kind: 'problem', serial: 3 });
  });

  it('ends a message about work done on the next change, and a refusal only by hand', () => {
    const { result } = renderHook(() => useNotice());
    act(() => {
      result.current.confirm('Sorted.');
    });
    act(() => {
      result.current.dismissDone();
    });
    expect(result.current.notice).toBeNull();

    act(() => {
      result.current.report(new Error('Not a spreadsheet file.'));
    });
    act(() => {
      result.current.dismissDone();
    });
    expect(result.current.notice?.text).toBe('Not a spreadsheet file.');
    act(() => {
      result.current.dismiss();
    });
    expect(result.current.notice).toBeNull();
  });
});
