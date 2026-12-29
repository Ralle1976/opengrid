export function getXmlAttr(attrs: string, name: string): string | undefined {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = attrs.match(new RegExp(`(?:^|\\s)${escaped}=(["'])([\\s\\S]*?)\\1`));
  return m ? decodeXmlEntities(m[2]) : undefined;
}

/** Positive integer repeat count from an ODF `number-*-repeated` attribute; invalid or non-positive values default to 1. */
export function parseOdfRepeat(value: string | undefined): number {
  if (value === undefined) return 1;
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

/**
 * Characters XML 1.0 may not hold: C0 controls except tab/newline/CR, #xB, #xC,
 * C1 controls, surrogates, and the two non-characters. Stripped before escaping so a
 * defined-name comment or a validation message can never make an export ill-formed.
 */
const XML10_FORBIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uD800-\uDFFF\uFFFE\uFFFF]/gu;

/**
 * Encodes a text so it can stand in an XML attribute or an element. A cell of the sheet
 * is written into the file by hand, so its characters have to be escaped - otherwise a
 * value with an ampersand in it would break the package.
 */
export function escapeXmlText(s: string): string {
  return s
    .replace(XML10_FORBIDDEN, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

/**
 * Decodes in a single pass so that "&amp;lt;" becomes "&lt;" and never "<", and drops what
 * XML 1.0 may not hold: a file that spells a forbidden character as a reference carries none
 * of it into the workbook.
 */
export function decodeXmlEntities(s: string): string {
  return s
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity: string, body: string) => {
      if (body[0] !== '#') return NAMED_ENTITIES[body] ?? entity;
      const code = body[1].toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code > 0x10ffff) return entity;
      return code >= 0xd800 && code <= 0xdfff ? '\ufffd' : String.fromCodePoint(code);
    })
    .replace(XML10_FORBIDDEN, '');
}

/**
 * The text inside a value a file writes the way a formula writes a text: "Open" with
 * quotes around it, a quote inside it written twice. A value without quotes stays as it is.
 */
export function unquoteText(s: string): string {
  const text = s.trim();
  if (text.length < 2 || !text.startsWith('"') || !text.endsWith('"')) return text;
  return text.slice(1, -1).replace(/""/g, '"');
}

/**
 * A length of an OpenDocument file in pixels, cut to the range the caller allows: a column
 * width and a row height have ranges of their own.
 */
export function odfLengthToPx(
  value: string | undefined,
  min = 56,
  max = 480
): number | undefined {
  if (!value) return undefined;
  const m = value.trim().match(/^([\d.]+)\s*(pt|px|cm|mm|in)$/i);
  if (!m) return undefined;
  const num = Number(m[1]);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  const unit = m[2].toLowerCase();
  let px = num;
  if (unit === 'pt') px = num * (96 / 72);
  else if (unit === 'in') px = num * 96;
  else if (unit === 'cm') px = num * (96 / 2.54);
  else if (unit === 'mm') px = num * (96 / 25.4);
  return Math.max(min, Math.min(max, Math.round(px)));
}

/**
 * Reads a `#RRGGBB` (or `#RRGGBBAA`) colour attribute into the 6-digit RGB the styles carry.
 * Anything else — named colours, 'transparent', a broken value — has no grid equivalent, so it
 * comes back as nothing rather than as a guessed colour.
 */
export function rgbFromOdfColor(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const m = value.trim().match(/^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i);
  return m ? m[1].toUpperCase() : undefined;
}
