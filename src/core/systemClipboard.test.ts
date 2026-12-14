import { afterEach, describe, expect, it, vi } from 'vitest';
import { readClipboardText } from './systemClipboard';

afterEach(() => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
});

describe('reading the clipboard of the system', () => {
  it('calls back at once and without a text where the browser has no API', () => {
    const onText = vi.fn();
    readClipboardText(onText);
    expect(onText).toHaveBeenCalledTimes(1);
    expect(onText).toHaveBeenCalledWith();
  });

  it('hands over the text the system holds', async () => {
    const readText = vi.fn(() => Promise.resolve('40\t41'));
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText } });
    const onText = vi.fn();
    readClipboardText(onText);
    expect(onText).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(onText).toHaveBeenCalledWith('40\t41'));
  });

  it('calls back without a text when the read is refused, instead of failing', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { readText: () => Promise.reject(new Error('The read was refused.')) },
    });
    const onText = vi.fn();
    readClipboardText(onText);
    await vi.waitFor(() => expect(onText).toHaveBeenCalledTimes(1));
    expect(onText).toHaveBeenCalledWith();
  });
});
