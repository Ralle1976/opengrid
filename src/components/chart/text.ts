// The letters of a chart: the numbers as the language of the chart writes them, and
// names cut short where their room ends.

const COMPACT_FROM = 10000;
/** The room a letter takes, as a share of the size of the font; wider than most, so nothing runs over. */
const LETTER = 0.58;

export function compactNumber(value: number, locale: string): string {
  return value.toLocaleString(locale, { notation: 'compact', maximumFractionDigits: 1 });
}

/** A value as a chart writes it next to a point: at most two decimals, and compact from ten thousand. */
export function valueText(value: number, locale: string): string {
  if (!Number.isFinite(value)) return '0';
  if (Math.abs(value) >= COMPACT_FROM) return compactNumber(value, locale);
  return value.toLocaleString(locale, { maximumFractionDigits: Number.isInteger(value) ? 0 : 2 });
}

function decimalsOf(step: number): number {
  const [whole, fraction] = String(step).split('.');
  if (fraction) return fraction.length;
  // A step small enough to be written as a power of ten names its decimals in its exponent.
  return whole.includes('e') ? Math.max(0, -Number(whole.split('e')[1])) : 0;
}

/** A value on an axis: as many decimals as the step of the axis has, so no tick repeats its neighbour. */
export function tickText(value: number, step: number, locale: string): string {
  if (Math.abs(value) >= COMPACT_FROM) return compactNumber(value, locale);
  const digits = decimalsOf(step);
  return value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** A text that fits into the room it has, counted in letters: it is cut short and says so. */
export function shorten(text: string, room: number): string {
  if (text.length <= room) return text;
  return `${text.slice(0, Math.max(1, room - 1))}…`;
}

/** The room a text takes, in the units of the SVG. */
export function textWidth(text: string, fontSize = 9): number {
  return text.length * fontSize * LETTER;
}

/** How many letters of a text fit into a room. */
export function roomFor(room: number, fontSize = 9): number {
  return Math.floor(room / (fontSize * LETTER));
}
