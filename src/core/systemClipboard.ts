/**
 * The clipboard of the system. A browser without the API, or one that refuses the read,
 * still gets its paste: the callback comes without a text and the grid falls back on the
 * copy it holds itself — at once, which keeps the paste of the keyboard synchronous.
 */
export function readClipboardText(onText: (text?: string) => void): void {
  const clipboard = navigator.clipboard;
  if (!clipboard?.readText) {
    onText();
    return;
  }
  clipboard.readText().then(onText, () => onText());
}
