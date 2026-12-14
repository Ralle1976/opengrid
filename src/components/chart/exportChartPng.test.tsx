// A chart as a picture: what goes into the file, what the file is named, and what is said
// when the browser offers no picture.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { ChartSvg } from './ChartSvg';
import { PNG_SCALE, chartFileName, chartSvgMarkup, exportChartPng } from './exportChartPng';
import { chartOf } from './testFixtures';

// jsdom draws no picture: the tests stand in the image, the canvas and the addresses.
type DownloadUrl = {
  createObjectURL?: (blob: Blob) => string;
  revokeObjectURL?: (url: string) => void;
};
const downloadUrl = window.URL as DownloadUrl;
const realImage = window.Image;
const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

let picturesLoad = true;
/** A picture that is there the moment its source is set, or that fails where told to. */
class PictureAtOnce {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private source = '';
  set src(value: string) {
    this.source = value;
    if (picturesLoad) this.onload?.();
    else this.onerror?.();
  }
  get src(): string {
    return this.source;
  }
}

const spyToBlob = () =>
  vi
    .spyOn(HTMLCanvasElement.prototype, 'toBlob')
    .mockImplementation((done) => done?.(new Blob([new Uint8Array(SIGNATURE)], { type: 'image/png' })));
type BlobWriter = ReturnType<typeof spyToBlob>;

const paint = () => ({ fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() });
let painting = paint();
let toBlob: BlobWriter;
let downloads: Blob[] = [];
let saved: string[] = [];
let revoked: string[] = [];

const drawn = (title = 'Sales') => {
  const { container } = render(<ChartSvg kind="bar" data={chartOf(['a', 'b'], [3, 7])} title={title} />);
  return container.querySelector('svg') as SVGSVGElement;
};

const width = 320 * PNG_SCALE;
const height = 214 * PNG_SCALE;

describe('the name of the file of a chart', () => {
  it('is its title, as far as a file name may be written', () => {
    expect(chartFileName('Sales 2026')).toBe('Sales 2026.png');
    expect(chartFileName('Q1/Q2: results?')).toBe('Q1_Q2_ results_.png');
    expect(chartFileName('...leads with dots')).toBe('leads with dots.png');
    expect(chartFileName(`a${String.fromCharCode(0)}b`)).toBe('a_b.png');
  });

  it('falls back where the title leaves nothing', () => {
    expect(chartFileName('')).toBe('chart.png');
    expect(chartFileName('   ')).toBe('chart.png');
    expect(chartFileName('...')).toBe('chart.png');
    // What a file name may not hold becomes an underscore, and so stays a name.
    expect(chartFileName('///')).toBe('___.png');
  });
});

describe('a chart as a picture', () => {
  beforeEach(() => {
    downloads = [];
    saved = [];
    revoked = [];
    picturesLoad = true;
    painting = paint();
    downloadUrl.createObjectURL = (blob) => {
      downloads.push(blob);
      return `blob:chart-${downloads.length}`;
    };
    downloadUrl.revokeObjectURL = (url) => {
      revoked.push(url);
    };
    window.Image = PictureAtOnce as unknown as typeof Image;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(painting as unknown as CanvasRenderingContext2D);
    toBlob = spyToBlob();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.Image = realImage;
    delete downloadUrl.createObjectURL;
    delete downloadUrl.revokeObjectURL;
  });

  it('carries everything a browser needs to draw the chart away from the page', () => {
    const svg = drawn();
    const markup = chartSvgMarkup(svg);
    expect(markup).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(markup).toContain(`width="${width}"`);
    expect(markup).toContain(`height="${height}"`);
    expect(markup).toContain('font-family=');
    expect(markup).not.toContain('class=');
    expect(markup).toContain('data-mark="bar"');
    // The chart on the page is left as it is, and a picture may be asked for at any size.
    expect(svg.getAttribute('class')).toBe('og-chart-svg');
    expect(chartSvgMarkup(svg, 3)).toContain(`width="${320 * 3}"`);
  });

  it.each([
    ['area', 'area'],
    ['stackedArea', 'area'],
    ['doughnut', 'slice'],
  ] as const)('saves the %s chart as a picture with the marks of its kind in it', async (kind, mark) => {
    const { container } = render(
      <ChartSvg kind={kind} data={chartOf(['a', 'b', 'c', 'd'], [3, 7, 5, 9], [4, 2, 8, 6])} title="Sales" />
    );
    const svg = container.querySelector('svg') as SVGSVGElement;

    await exportChartPng(svg, 'Sales');

    // The picture is drawn from the file: the marks of the kind, at the size of the picture.
    expect(await downloads[0].text()).toContain(`data-mark="${mark}"`);
    expect(chartSvgMarkup(svg)).toContain(`width="${width}"`);
    expect(saved).toEqual(['Sales.png']);
    expect(painting.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, width, height);
  });

  it('saves a PNG of the size of the picture, on a white ground, named after the title', async () => {
    await exportChartPng(drawn(), 'Sales 2026');
    expect(downloads.map((blob) => blob.type)).toEqual(['image/svg+xml;charset=utf-8', 'image/png']);
    expect(new Uint8Array(await downloads[1].arrayBuffer()).slice(0, 8)).toEqual(new Uint8Array(SIGNATURE));
    expect(saved).toEqual(['Sales 2026.png']);
    expect(painting.fillStyle).toBe('#ffffff');
    expect(painting.fillRect).toHaveBeenCalledWith(0, 0, width, height);
    expect(painting.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, width, height);
    expect(painting.fillRect.mock.invocationCallOrder[0]).toBeLessThan(painting.drawImage.mock.invocationCallOrder[0]);
    expect(toBlob.mock.calls[0][1]).toBe('image/png');
    // The file lets go of its address as soon as it is saved; the picture of it only at the end.
    expect(revoked).toEqual(['blob:chart-2', 'blob:chart-1']);
  });

  it('gives a chart laid out for a narrow card as many pixels as it takes to keep the size of the full room', async () => {
    const { container } = render(
      <ChartSvg kind="bar" data={chartOf(['a', 'b'], [3, 7])} title="Sales" width={250} height={167} />
    );
    await exportChartPng(container.querySelector('svg') as SVGSVGElement, 'Sales');
    expect(painting.fillRect).toHaveBeenCalledWith(0, 0, 750, 501);
    expect(painting.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 750, 501);
  });

  it('says so when the browser will not draw the chart', async () => {
    picturesLoad = false;
    await expect(exportChartPng(drawn(), 'Sales')).rejects.toThrow('could not be drawn as a picture');
    expect(saved).toEqual([]);
    expect(toBlob).not.toHaveBeenCalled();
    expect(revoked).toEqual(['blob:chart-1']);
  });

  it('says so where the browser offers no canvas', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await expect(exportChartPng(drawn(), 'Sales')).rejects.toThrow('no canvas');
    expect(saved).toEqual([]);
    expect(revoked).toEqual(['blob:chart-1']);
  });

  it('says so when no picture comes out of the canvas', async () => {
    toBlob.mockImplementation((done) => done?.(null));
    await expect(exportChartPng(drawn(), 'Sales')).rejects.toThrow('could not be saved as a picture');
    expect(saved).toEqual([]);
    expect(revoked).toEqual(['blob:chart-1']);
  });
});
