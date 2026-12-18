import * as XLSX from 'xlsx';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from './App';
import { buildXlsx, patchZipEntry } from './engine/io/testFixtures';

const SESSION_KEY = 'opengrid:workbook:v1';
// jsdom has neither function; the tests provide them to catch what is downloaded.
type DownloadUrl = {
  createObjectURL?: (blob: Blob) => string;
  revokeObjectURL?: (url: string) => void;
};
const downloadUrl = window.URL as DownloadUrl;
let downloads: Blob[] = [];

const upload = (file: File) => {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
};

const pasteInto = (grid: HTMLElement, text: string) =>
  fireEvent.paste(grid, { clipboardData: { getData: () => text } });

const savedSnapshot = (): { payload: { sheets: Array<{ name: string; data: unknown[][] }> } } | null =>
  JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? 'null');

const storeSession = (payload: unknown) =>
  window.localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({
      app: 'opengrid',
      schemaVersion: 1,
      title: 'Damaged',
      updatedAt: '2026-01-01T00:00:00.000Z',
      payload,
    })
  );

const expectSampleLedgerOpen = () => {
  expect(screen.getByDisplayValue('Q4 Operating Ledger')).toBeTruthy();
  expect(screen.getByRole('tab', { name: /Operating Ledger/i })).toBeTruthy();
  expect(screen.getByRole('tab', { name: /Summary/i })).toBeTruthy();
  expect(screen.getByText('$17,150.00')).toBeTruthy();
};

const loadSampleLedger = () => {
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByLabelText('Search commands');
  fireEvent.change(search, { target: { value: 'Reset to Sample Ledger' } });
  fireEvent.keyDown(search, { key: 'Enter' });
};

describe('workbook integrity in the running app', () => {
  beforeEach(() => {
    window.localStorage.clear();
    // The integrity tests exercise what a kept copy does; keeping one is off by default.
    window.localStorage.setItem('opengrid:keepLocalCopy', '1');
    downloads = [];
    downloadUrl.createObjectURL = (blob: Blob) => {
      downloads.push(blob);
      return 'blob:opengrid-test';
    };
    downloadUrl.revokeObjectURL = () => {};
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete downloadUrl.createObjectURL;
    delete downloadUrl.revokeObjectURL;
  });

  it('keeps the open workbook when a damaged file is imported and says why (K2)', async () => {
    render(<App />);
    loadSampleLedger();
    upload(new File([new Uint8Array([0xde, 0xad, 0xbe, 0xef, 1, 2, 3, 4])], 'broken.ods'));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('not changed');
    expectSampleLedgerOpen();

    fireEvent.click(screen.getByRole('button', { name: /Dismiss message/i }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('refuses a sheet with a cell in the far corner without touching the open workbook (K1)', async () => {
    // One real cell at XFD1048576: expanding it would mean 17 billion cells.
    const sparse = patchZipEntry(
      buildXlsx([['only']]),
      '/xl/worksheets/sheet1.xml',
      (xml) => xml.replace('</sheetData>', '<row r="1048576"><c r="XFD1048576"><v>1</v></c></row></sheetData>')
    );
    render(<App />);
    loadSampleLedger();
    upload(new File([new Uint8Array(sparse)], 'sparse.xlsx'));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/rows|columns/i);
    expectSampleLedgerOpen();
  });

  it('replaces the workbook with an imported file that is fine', async () => {
    render(<App />);
    upload(new File(['Item,Amount\nRent,1200\n'], 'notes.csv', { type: 'text/csv' }));

    await screen.findByText('Rent');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByDisplayValue('notes')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /notes/i })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /Operating Ledger/i })).toBeNull();
  });

  it('lets the file picker select the text tables the import reads', () => {
    render(<App />);
    const picker = document.querySelector('input[type="file"]') as HTMLInputElement;
    for (const extension of ['.ods', '.xlsx', '.csv', '.tsv', '.txt']) {
      expect(picker.accept.split(',')).toContain(extension);
    }
  });

  it('names a text table after its file, without the extension', async () => {
    render(<App />);
    upload(new File(['Item\tAmount\nRent\t1200\n'], 'notes.txt', { type: 'text/plain' }));

    await screen.findByText('Rent');
    expect(screen.getByDisplayValue('notes')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^notes$/i })).toBeTruthy();
  });

  it('does not undo an import into an empty workbook (K3)', async () => {
    render(<App />);
    upload(new File(['Item,Amount\nRent,1200\n'], 'notes.csv', { type: 'text/csv' }));
    await screen.findByText('Rent');

    fireEvent.keyDown(screen.getByRole('grid'), { key: 'z', ctrlKey: true });
    expect(screen.getByText('Rent')).toBeTruthy();
    expect(screen.getByText('Amount')).toBeTruthy();
  });

  it('keeps a pasted block that is taller than the visible grid (K5)', async () => {
    render(<App />);
    const grid = screen.getByRole('grid');
    fireEvent.keyDown(grid, { key: 'Home', ctrlKey: true });

    pasteInto(grid, Array.from({ length: 120 }, (_, i) => `line ${i + 1}`).join('\n'));
    expect(
      (screen.getByLabelText('Name box: defined name, cell address or range') as HTMLInputElement).value
    ).toBe('A1:A120');
    expect(screen.getByText('line 1')).toBeTruthy();
    grid.scrollTop = 3000;
    fireEvent.scroll(grid);
    expect(screen.getByText('line 120')).toBeTruthy();

    await waitFor(() => expect(savedSnapshot()?.payload.sheets[0].data).toHaveLength(120));
    expect(savedSnapshot()?.payload.sheets[0].data[119][0]).toBe('line 120');
  });

  it('refuses a paste beyond the row limit and leaves the sheet unchanged (K5)', () => {
    render(<App />);
    loadSampleLedger();
    pasteInto(screen.getByRole('grid'), Array.from({ length: 10001 }, (_, i) => `r${i}`).join('\n'));

    expect(screen.getByRole('alert').textContent).toMatch(/rows/i);
    expectSampleLedgerOpen();
  });

  it('reports a refused sheet name, keeps the tab and accepts a valid one (K7)', async () => {
    render(<App />);
    loadSampleLedger();
    const tab = screen.getByRole('tab', { name: /Summary/i });
    fireEvent.doubleClick(tab);
    const input = within(tab).getByRole('textbox');

    fireEvent.change(input, { target: { value: 'a/b' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByRole('alert').textContent).toMatch(/sheet name/i);
    expect(screen.getByRole('tab', { name: /Summary/i })).toBeTruthy();

    fireEvent.doubleClick(screen.getByRole('tab', { name: /Summary/i }));
    const again = within(screen.getByRole('tab', { name: /Summary/i })).getByRole('textbox');
    fireEvent.change(again, { target: { value: 'Totals 2026' } });
    fireEvent.keyDown(again, { key: 'Enter' });
    expect(screen.getByRole('tab', { name: /Totals 2026/i })).toBeTruthy();
    await waitFor(() => expect(savedSnapshot()?.payload.sheets[1].name).toBe('Totals 2026'));
  });

  it('downloads an XLSX file that really contains the workbook', async () => {
    render(<App />);
    loadSampleLedger();
    fireEvent.click(screen.getByRole('button', { name: /Export \.xlsx/i }));

    await waitFor(() => expect(downloads).toHaveLength(1));
    const bytes = new Uint8Array(await downloads[0].arrayBuffer());
    // A .xlsx file is a ZIP archive; a download that copied nothing would be all zeros.
    expect([...bytes.slice(0, 2)]).toEqual([0x50, 0x4b]);
    const workbook = XLSX.read(bytes, { type: 'array' });
    expect(workbook.SheetNames).toEqual(['Operating Ledger', 'Summary']);
    expect(workbook.Sheets['Operating Ledger'].A1.v).toBe('Q4 Operating Ledger');
  });

  it('downloads the active sheet as CSV', async () => {
    render(<App />);
    loadSampleLedger();
    fireEvent.click(screen.getByRole('button', { name: /^CSV$/i }));

    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(await downloads[0].text()).toContain('Q4 Operating Ledger');
  });

  it.each<[string, unknown]>([
    ['a sheet that is not a table', { sheets: [{ name: 'Broken', data: 'not a table' }] }],
    ['a payload without sheets', {}],
  ])('opens a clean empty workbook and says so when the saved one has %s (K2)', async (_case, payload) => {
    storeSession(payload);
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toMatch(/could not be opened/i);
    expect(screen.getByDisplayValue('Untitled Workbook')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Sheet1/i })).toBeTruthy();

    // Moving the cursor is no reason to overwrite data that might still be recoverable.
    fireEvent.keyDown(screen.getByRole('grid'), { key: 'ArrowRight' });
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(savedSnapshot()?.payload).toEqual(payload);
  });
});
