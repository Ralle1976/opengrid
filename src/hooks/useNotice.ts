import { useCallback, useRef, useState } from 'react';

// The sentence `loadSheets` appends to every refusal.
const UNCHANGED_NOTE = /\s*The open workbook was not changed\.?\s*$/;

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The reason alone, for messages that say themselves what is open now. */
export function refusalReason(error: unknown): string {
  return errorText(error).replace(UNCHANGED_NOTE, '').trim();
}

/** The message for a refused import; whatever refused it, the open workbook is still there. */
export function importRefusal(error: unknown): string {
  const reason = errorText(error).trim();
  return UNCHANGED_NOTE.test(reason) ? reason : `${reason} The open workbook was not changed.`;
}

/** What the banner says: why something was refused, or what was done. */
export interface Notice {
  text: string;
  kind: 'problem' | 'done';
  /** Tells two messages apart that say the same thing, so that each gets its own time on screen. */
  serial: number;
}

/** The one message the workbench shows; a new report replaces the previous one until it is dismissed. */
export function useNotice(initial: string | null = null) {
  const serialRef = useRef(0);
  const [notice, setNotice] = useState<Notice | null>(
    initial ? { text: initial, kind: 'problem', serial: 0 } : null
  );
  const next = (text: string, kind: Notice['kind']): Notice => {
    serialRef.current += 1;
    return { text, kind, serial: serialRef.current };
  };
  const show = useCallback((text: string) => setNotice(next(text, 'problem')), []);
  const confirm = useCallback((text: string) => setNotice(next(text, 'done')), []);
  const report = useCallback(
    (error: unknown) => setNotice(next(errorText(error), 'problem')),
    []
  );
  // What was done speaks of the workbook as it was: the next change ends the message. A refusal
  // stays, whatever else the user does meanwhile.
  const dismissDone = useCallback(
    () => setNotice((current) => (current?.kind === 'done' ? null : current)),
    []
  );
  const dismiss = useCallback(() => setNotice(null), []);
  return { notice, show, confirm, report, dismissDone, dismiss };
}
