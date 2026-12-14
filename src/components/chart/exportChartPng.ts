// A chart as a picture. The SVG of the chart is drawn onto a canvas, at least twice as wide
// and tall as the full room of a chart, and saved as a PNG. It reaches the canvas as an image
// of its own, so it has to carry everything a browser needs to draw it away from the page.

import { triggerDownload } from '../../engine/io/download';
import { ROOM_WIDTH } from './room';

/** The picture has this many pixels for every unit of the chart, so that it stays sharp when it is enlarged. */
export const PNG_SCALE = 2;

/** The pixels for every unit of a picture `width` units wide: two, or as many as it takes for the picture never to be smaller than the full room at two. */
export function pictureScale(width: number): number {
  return Math.max(PNG_SCALE, Math.ceil((ROOM_WIDTH * PNG_SCALE) / width));
}

/** The name of the file of a chart: its title as far as a file name may be written. */
export function chartFileName(title: string): string {
  const name = title
    .replace(/[<>:"\/\\|?*\u0000-\u001f]/g, '_')
    .trim()
    .replace(/^\.+/, '');
  return `${name || 'chart'}.png`;
}

function sizeOf(svg: SVGSVGElement): [number, number] {
  const [, , width, height] = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
  return [width, height];
}

/** The chart as an SVG file of its own: with the size of the picture, the letters of the page, and none of its class. */
export function chartSvgMarkup(svg: SVGSVGElement, scale = PNG_SCALE): string {
  const [width, height] = sizeOf(svg);
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', String(width * scale));
  copy.setAttribute('height', String(height * scale));
  copy.setAttribute('font-family', getComputedStyle(svg).fontFamily || 'sans-serif');
  copy.removeAttribute('class');
  return new XMLSerializer().serializeToString(copy);
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The chart could not be drawn as a picture.'));
    image.src = url;
  });
}

/**
 * Saves the chart as a PNG file, named after its title. A chart laid out for a narrow card
 * gets more pixels for every unit, so that its picture is never smaller than that of the full room.
 */
export async function exportChartPng(svg: SVGSVGElement, title: string, scale = pictureScale(sizeOf(svg)[0])): Promise<void> {
  const [width, height] = sizeOf(svg);
  const markup = chartSvgMarkup(svg, scale);
  const url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = await loadImage(url);
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('The chart could not be drawn: this browser offers no canvas for it.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
    if (!blob) throw new Error('The chart could not be saved as a picture.');
    triggerDownload(blob, chartFileName(title));
  } finally {
    URL.revokeObjectURL(url);
  }
}
