import * as XLSX from 'xlsx';

/**
 * The seam every hand-written part of an .ods goes through: the package is opened,
 * the content goes to the editor as text, and what comes back goes into the package
 * again. An editor that answers null - or a package that cannot be opened - keeps the
 * bytes as they were, the way a rewrite of a worksheet part does.
 */
export function rewriteOdsContent(
  bytes: Uint8Array<ArrayBuffer>,
  edit: (xml: string) => string | null
): Uint8Array<ArrayBuffer> {
  try {
    const cfb = XLSX.CFB.read(bytes, { type: 'array' });
    const entry = XLSX.CFB.find(cfb, 'content.xml');
    if (!entry?.content) return bytes;
    const xml = new TextDecoder().decode(
      entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content)
    );
    const edited = edit(xml);
    if (edited === null) return bytes;
    const encoded = new TextEncoder().encode(edited);
    entry.content = encoded;
    entry.size = encoded.length;
    return new Uint8Array(XLSX.CFB.write(cfb, { type: 'array', fileType: 'zip' }));
  } catch {
    return bytes;
  }
}

/**
 * Rewrites the tables of the content one sheet at a time: a table stands for a sheet,
 * in the order of the sheets. An editor that answers null leaves its table as it was.
 */
export function editOdsTables(
  xml: string,
  edit: (index: number, attrs: string, body: string) => string | null
): string {
  let index = 0;
  return xml.replace(
    /<table:table\b([^>]*)>([\s\S]*?)<\/table:table>/g,
    (full: string, attrs: string, body: string) => {
      const edited = edit(index++, attrs, body);
      return edited === null ? full : edited;
    }
  );
}

/** The attributes of an element with one of them set; an earlier spelling of it gives way. */
export function withXmlAttr(attrs: string, name: string, value: string): string {
  return `${attrs.replace(new RegExp(`\\s*${name}="[^"]*"`), '')} ${name}="${value}"`;
}
