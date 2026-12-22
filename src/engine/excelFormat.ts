import { SSF } from 'xlsx';

function escapeDateDots(formatCode: string): string {
  // SSF rejects unescaped '.' in date patterns (e.g. dd.mm.yyyy) unless followed by '0' (ss.00).
  let out = '';
  let inQuotes = false;
  let inBrackets = false;
  for (let i = 0; i < formatCode.length; i++) {
    const ch = formatCode[i];
    if (ch === '\\' && i + 1 < formatCode.length) {
      out += formatCode.slice(i, i + 2);
      i++;
      continue;
    }
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch === '[') inBrackets = true;
    else if (!inQuotes && ch === ']') inBrackets = false;
    else if (!inQuotes && !inBrackets && ch === '.' && formatCode[i + 1] !== '0') {
      out += '\\.';
      continue;
    }
    out += ch;
  }
  return out;
}

/**
 * Formats a scalar value using an Excel number format code via SheetJS SSF.
 * Returns null if the format code is unsupported or invalid.
 */
export function formatExcelCode(formatCode: string, value: number | string | boolean): string | null {
  if (!formatCode || formatCode === 'General') return null;
  try {
    return SSF.format(formatCode, value);
  } catch {
    const escaped = escapeDateDots(formatCode);
    if (escaped === formatCode) return null;
    try {
      return SSF.format(escaped, value);
    } catch {
      return null;
    }
  }
}
