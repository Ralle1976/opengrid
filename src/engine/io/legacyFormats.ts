// The library picks a text reader from the first characters of a file, not from its extension.
// Its SYLK, DIF, RTF and SocialCalc readers trust the coordinates in the file, so one crafted
// line can ask for billions of rows. They are refused here; markup is bounded, the rest is delimited.

export type TextKind = 'markup' | 'sylk' | 'dif' | 'rtf' | 'socialcalc' | 'delimited';

/** Follows the library's first-character check. */
export function textKind(text: string): TextKind {
  const first = text.charCodeAt(0);
  if (first === 0x3c) return 'markup';
  // Characters beyond ASCII reach the check as UTF-8 bytes; U+F000 to U+FFFF start with 0xEF.
  if (first >= 0xf000) return text[1] === '<' ? 'markup' : 'delimited';
  if (first === 0x49) return text[1] === 'D' ? 'sylk' : 'delimited';
  if (first === 0x54) return text.startsWith('TABL') ? 'dif' : 'delimited';
  if (first === 0x7b) return text.startsWith('{\\rt') ? 'rtf' : 'delimited';

  let at = 0;
  while (text.charCodeAt(at) === 0x0a || text.charCodeAt(at) === 0x0d || text.charCodeAt(at) === 0x20) at++;
  if (text[at] === '<') return 'markup';
  return text.startsWith('socialcalc:version:', at) ? 'socialcalc' : 'delimited';
}

const SYLK_RECORDS = ['ID', 'E', 'B', 'O', 'W', 'P', 'C', 'F'];
const SYLK_COORDINATE = /^[XY]\d/;

function sylkFields(record: string): string[] {
  // The reader hides a doubled semicolon before it splits the record and restores it afterwards.
  return record
    .replace(/;;/g, '\u0000')
    .split(';')
    .map((field) => field.replace(/\u0000/g, ';'));
}

/** A table whose first cells are called ID and P… is only SYLK while all its records are known. */
function isSylk(text: string): boolean {
  const lines = text.split(/[\n\r]+/);
  const header = sylkFields(lines[0].trim());
  if (header[0] !== 'ID' || !header[1]?.startsWith('P')) return false;

  let hasCoordinates = false;
  for (const line of lines.slice(1)) {
    const record = line.trim();
    if (record === '') continue;
    const fields = sylkFields(record);
    // A record the reader does not know makes it fall back to the delimited parser.
    if (!SYLK_RECORDS.includes(fields[0])) return false;
    if (fields[0] === 'C' && fields.slice(1).some((field) => SYLK_COORDINATE.test(field))) {
      hasCoordinates = true;
    }
  }
  return hasCoordinates;
}

/** The reason to refuse a text of a foreign kind, or null when it may pass as a text table. */
export function foreignFormatProblem(kind: TextKind, text: string, label: string): string | null {
  let name = '';
  switch (kind) {
    case 'rtf':
      name = 'an RTF document';
      break;
    case 'socialcalc':
      name = 'a SocialCalc file';
      break;
    case 'dif':
      if (text.split(/[\r\n]/, 1)[0].trim() === 'TABLE') name = 'a DIF file';
      break;
    case 'sylk':
      if (isSylk(text)) name = 'a SYLK file';
      break;
  }
  return name ? `${label} looks like ${name}, which is not supported. Export it as CSV to import it.` : null;
}
