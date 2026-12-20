/**
 * scripts/qa-io-audit.ts — what the G4 features keep through a file round trip.
 *
 * The wave G4 promises in its documentation that validations, comments, hyperlinks and
 * the sheet protection travel through .xlsx and .ods. This probe writes a workbook that
 * carries all four, writes it into both formats, looks into the packages and reads them
 * back — the same way a buyer would: export, unzip, re-import.
 *
 * Run it with:
 *   node_modules/.bin/esbuild scripts/qa-io-audit.ts --bundle --platform=node \
 *     --format=esm --outfile=<temp>/qa-io-audit.mjs && node <temp>/qa-io-audit.mjs
 */
import { WorkbookEngine } from '../src/engine/workbookEngine';
import { buildOdsBytes, buildXlsxBytes, parseWorkbookBuffer } from '../src/engine/io/index';
import { readZipEntry, toBuffer } from '../src/engine/io/testFixtures';

const checks: { name: string; ok: boolean; detail: string }[] = [];

function check(name: string, ok: boolean, detail = ''): void {
  checks.push({ name, ok, detail });
  console.log(`[${ok ? 'HOLDS ' : 'BROKEN'}] ${name}${detail ? ` — ${detail}` : ''}`);
}

/** The workbook that carries all four features of wave G4. */
function engineWithG4(): WorkbookEngine {
  const engine = new WorkbookEngine();
  engine.loadSheets([
    {
      name: 'Data',
      data: [
        ['Alpha', 'Home'],
        ['Beta', 'Away'],
        ['Gamma', 'Home'],
      ],
    },
    { name: 'Second', data: [['x'], ['y']] },
  ]);
  engine.setValidations(0, [
    {
      minRow: 0,
      maxRow: 2,
      minCol: 0,
      maxCol: 0,
      type: 'list',
      formula1: '"Alpha,Beta,Gamma"',
      allowBlank: true,
      errorStyle: 'stop',
    },
  ]);
  engine.setCellComment(0, 0, 1, { text: 'A note on B1', author: 'OpenGrid' });
  engine.setCellHyperlink(0, 0, 1, { target: 'https://example.com/opengrid' });
  engine.setSheetProtection(0, { enabled: true });
  return engine;
}

/** The names of the parts a package holds. */
function partNames(bytes: Uint8Array): string[] {
  const cfb = (require('xlsx') as typeof import('xlsx')).CFB.read(bytes, { type: 'array' });
  return (cfb.FullPaths as string[]).map((p) => p.replace(/^Root Entry\//, '')).filter(Boolean);
}

function main(): void {
  const engine = engineWithG4();

  // ---------------------------------------------------------------- .xlsx
  const xlsx = buildXlsxBytes(engine, ['Data', 'Second']);
  const names = partNames(xlsx);
  console.log('xlsx parts:', names.join(', '));

  const sheetXml = readZipEntry(xlsx, 'xl/worksheets/sheet1.xml');
  check('xlsx: the worksheet carries the validation rule', sheetXml.includes('<dataValidation'), '');
  check(
    'xlsx: the rule uses the element the reader looks for (formula1)',
    sheetXml.includes('<formula1>'),
    `formula1=${sheetXml.includes('<formula1>')} formula=${/<formula>/.test(sheetXml)}`
  );
  check(
    'xlsx: the worksheet carries the hyperlink element',
    /<hyperlinks[\s>]/.test(sheetXml),
    ''
  );
  check(
    'xlsx: the worksheet carries the sheet protection',
    sheetXml.includes('<sheetProtection'),
    ''
  );
  check(
    'xlsx: the package carries a comments part',
    names.some((n) => /comments\d*\.xml$/.test(n)),
    names.filter((n) => n.includes('comment')).join(',') || 'none'
  );

  const xlsxBack = parseWorkbookBuffer(toBuffer(xlsx), 'workbook.xlsx');
  check(
    'xlsx round trip: the validation rule comes back',
    (xlsxBack[0].validations?.length ?? 0) === 1,
    `validations=${xlsxBack[0].validations?.length ?? 0}`
  );
  check(
    'xlsx round trip: the comment comes back',
    Object.keys(xlsxBack[0].comments ?? {}).length === 1,
    `comments=${Object.keys(xlsxBack[0].comments ?? {}).length}`
  );
  check(
    'xlsx round trip: the hyperlink comes back',
    Object.keys(xlsxBack[0].hyperlinks ?? {}).length === 1,
    `hyperlinks=${Object.keys(xlsxBack[0].hyperlinks ?? {}).length}`
  );
  check(
    'xlsx round trip: the sheet protection comes back',
    xlsxBack[0].protection?.enabled === true,
    `protection=${JSON.stringify(xlsxBack[0].protection ?? null)}`
  );

  // ---------------------------------------------------------------- .ods
  const ods = buildOdsBytes(engine, ['Data', 'Second']);
  const content = readZipEntry(ods, 'content.xml');
  check('ods: the content carries the validation rule', content.includes('table:content-validation'), '');
  check('ods: the content carries the annotation', content.includes('office:annotation'), '');
  check('ods: the content carries the link', /xlink:href/.test(content), '');
  const protectedTables = (content.match(/table:protected="true"/g) ?? []).length;
  const allTables = (content.match(/<table:table\b/g) ?? []).length;
  check(
    'ods: only the protected sheet is marked as protected',
    protectedTables === 1 && allTables >= 2,
    `protected=${protectedTables} tables=${allTables}`
  );

  const odsBack = parseWorkbookBuffer(toBuffer(ods), 'workbook.ods');
  check(
    'ods round trip: the validation rule comes back',
    (odsBack[0].validations?.length ?? 0) === 1,
    `validations=${odsBack[0].validations?.length ?? 0}`
  );
  check(
    'ods round trip: the comment comes back',
    Object.keys(odsBack[0].comments ?? {}).length === 1,
    `comments=${Object.keys(odsBack[0].comments ?? {}).length}`
  );
  check(
    'ods round trip: the hyperlink comes back',
    Object.keys(odsBack[0].hyperlinks ?? {}).length === 1,
    `hyperlinks=${Object.keys(odsBack[0].hyperlinks ?? {}).length}`
  );
  check(
    'ods round trip: only the first sheet comes back protected',
    odsBack[0].protection?.enabled === true && odsBack[1].protection?.enabled !== true,
    `first=${JSON.stringify(odsBack[0].protection ?? null)} second=${JSON.stringify(odsBack[1].protection ?? null)}`
  );

  engine.destroy?.();

  const broken = checks.filter((c) => !c.ok);
  console.log('\n=== SUMMARY ===');
  console.log(`checks: ${checks.length}, broken: ${broken.length}`);
  for (const b of broken) console.log(`BROKEN ${b.name} — ${b.detail}`);
}

// `require` does not exist in an ES module bundle; the library is imported directly.
import * as XLSX from 'xlsx';
(globalThis as unknown as { require: (id: string) => unknown }).require = (id: string) =>
  id === 'xlsx' ? XLSX : undefined;

main();
