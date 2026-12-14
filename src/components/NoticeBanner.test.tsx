import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { NoticeBanner } from './NoticeBanner';
import { I18nProvider } from '../i18n/I18nContext';

const banner = (): HTMLElement | null => document.querySelector('.og-notice');

describe('the notice banner', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('says what was done as a status, and goes away on its own', () => {
    const dismiss = vi.fn();
    render(
      <I18nProvider>
        <NoticeBanner notice={{ text: 'Sorted 5 rows.', kind: 'done', serial: 1 }} onDismiss={dismiss} />
      </I18nProvider>
    );
    expect(screen.getByRole('status').textContent).toContain('Sorted 5 rows.');

    act(() => {
      vi.advanceTimersByTime(7_999);
    });
    expect(banner()).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it('restarts the wait when another thing was done meanwhile', () => {
    const dismiss = vi.fn();
    const view = render(
      <I18nProvider>
        <NoticeBanner notice={{ text: 'Sorted.', kind: 'done', serial: 1 }} onDismiss={dismiss} />
      </I18nProvider>
    );
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    view.rerender(
      <I18nProvider>
        <NoticeBanner notice={{ text: 'Undone.', kind: 'done', serial: 2 }} onDismiss={dismiss} />
      </I18nProvider>
    );
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    // The second message got its own eight seconds, not the three that were left of the first.
    expect(dismiss).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it('gives the same words a second time their own eight seconds too', () => {
    const dismiss = vi.fn();
    const view = render(
      <I18nProvider>
        <NoticeBanner notice={{ text: 'Sorted.', kind: 'done', serial: 1 }} onDismiss={dismiss} />
      </I18nProvider>
    );
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    // A second report of the same thing is a new message, not the old one still standing.
    view.rerender(
      <I18nProvider>
        <NoticeBanner notice={{ text: 'Sorted.', kind: 'done', serial: 2 }} onDismiss={dismiss} />
      </I18nProvider>
    );
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(dismiss).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it('can be dismissed by hand before the time is up', () => {
    const dismiss = vi.fn();
    render(
      <I18nProvider>
        <NoticeBanner notice={{ text: 'Sorted.', kind: 'done', serial: 1 }} onDismiss={dismiss} />
      </I18nProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss message' }));
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it('keeps a refusal until it is dismissed', () => {
    const dismiss = vi.fn();
    render(
      <I18nProvider>
        <NoticeBanner
          notice={{ text: 'The range is merged.', kind: 'problem', serial: 1 }}
          onDismiss={dismiss}
        />
      </I18nProvider>
    );
    expect(screen.getByRole('alert').textContent).toContain('The range is merged.');
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(banner()).not.toBeNull();
    expect(dismiss).not.toHaveBeenCalled();
  });

  it('ends a refusal on Escape, and leaves a status to its own time', () => {
    const dismiss = vi.fn();
    const view = render(
      <I18nProvider>
        <NoticeBanner
          notice={{ text: 'The range is merged.', kind: 'problem', serial: 1 }}
          onDismiss={dismiss}
        />
      </I18nProvider>
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(dismiss).toHaveBeenCalledTimes(1);

    view.rerender(
      <I18nProvider>
        <NoticeBanner
          notice={{ text: 'Sorted 5 rows.', kind: 'done', serial: 2 }}
          onDismiss={dismiss}
        />
      </I18nProvider>
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(dismiss).toHaveBeenCalledTimes(1);
  });
});
