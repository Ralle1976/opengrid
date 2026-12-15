// Two tools over a block of cells that ask for no formula: the rows that are alike, and
// a text cut into fields. Both only name rows and words; the grid writes them, and keeps
// one step of undo for each.

/** What cuts a text into fields. `space` counts a run of blanks as one cut, the way the tool does by default. */
export type TextDelimiter = 'comma' | 'semicolon' | 'tab' | 'space' | 'custom';

const CUTS = { comma: ',', semicolon: ';', tab: '\t' } as const;

function keyOf(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'blank';
  if (typeof value === 'number') return `n:${value}`;
  if (typeof value === 'boolean') return `b:${value}`;
  // A date, or an error a formula came to: two cells that hold the same one are alike.
  if (typeof value === 'object') {
    return value instanceof Date ? `d:${value.getTime()}` : `o:${String((value as { value?: unknown }).value ?? '')}`;
  }
  return `t:${String(value).trim().toLowerCase()}`;
}

/**
 * The rows that repeat a row before them, the first of each alike rows kept. Only the
 * columns chosen are looked at, and every column when none is chosen. A number is not
 * the text that spells it; text is read without regard to case and to blanks at its ends.
 */
export function duplicateRowIndexes(
  rows: readonly (readonly unknown[])[],
  columns?: readonly number[]
): number[] {
  const lookedAt = columns?.length ? [...new Set(columns)].sort((a, b) => a - b) : null;
  const seen = new Set<string>();
  const duplicates: number[] = [];
  rows.forEach((row, index) => {
    const key = (lookedAt ?? row.map((_, col) => col)).map((col) => keyOf(row[col])).join('\u0001');
    if (seen.has(key)) duplicates.push(index);
    else seen.add(key);
  });
  return duplicates;
}

/** The fields of a text. A delimiter of the user that is empty leaves the text as one field. */
export function splitText(text: string, delimiter: TextDelimiter, custom?: string): string[] {
  if (delimiter === 'space') return text.split(/\s+/).filter((field) => field !== '');
  if (delimiter === 'custom') return custom ? text.split(custom) : [text];
  return text.split(CUTS[delimiter]);
}
