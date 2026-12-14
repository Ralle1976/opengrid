import type { ChartFormat, ChartKind, SheetChart } from '../../types/chart';
import { CHART_KINDS, chartColorOf, sanitizeChartFormat } from '../chartFormat';
import { escapeXmlText, getXmlAttr } from './xml';

/**
 * The charts of a sheet in the files: they live in the extension of the worksheet, in a
 * namespace of their own, so that a spreadsheet reads the sheet and leaves the charts
 * alone while this app reads them back.
 */

export const CHART_NS = 'https://opengrid.app/ns/1.0';

const CHART_EXT_URI = '{5B2C9E77-1B49-4C1E-9E3B-0A7F5D2C6B10}';

/** The look of a chart as attributes of its element; a part the look leaves open is not written. */
function formatAttrs(format: ChartFormat | undefined): string {
  if (!format) return '';
  const attrs: string[] = [];
  if (format.legend !== undefined) attrs.push(`legend="${format.legend}"`);
  if (format.dataLabels !== undefined) attrs.push(`dataLabels="${format.dataLabels}"`);
  if (format.gridlines !== undefined) attrs.push(`gridlines="${format.gridlines}"`);
  if (format.xAxisTitle) attrs.push(`xAxisTitle="${escapeXmlText(format.xAxisTitle)}"`);
  if (format.yAxisTitle) attrs.push(`yAxisTitle="${escapeXmlText(format.yAxisTitle)}"`);
  const colors: string[] = [];
  for (const color of format.colors ?? []) {
    const valid = chartColorOf(color);
    if (!valid) break;
    colors.push(valid);
  }
  if (colors.length > 0) attrs.push(`colors="${colors.join(',')}"`);
  return attrs.length > 0 ? ` ${attrs.join(' ')}` : '';
}

/** The charts of a sheet as the extension of a worksheet reads them. */
export function chartsXml(charts: readonly SheetChart[]): string {
  const entries = charts
    .map(
      (chart) =>
        `<og:chart id="${escapeXmlText(chart.id)}" kind="${escapeXmlText(chart.kind)}" title="${escapeXmlText(
          chart.title
        )}" minRow="${chart.minRow}" maxRow="${chart.maxRow}" minCol="${chart.minCol}" maxCol="${chart.maxCol}"${formatAttrs(
          chart.format
        )}/>`
    )
    .join('');
  return `<og:charts xmlns:og="${CHART_NS}">${entries}</og:charts>`;
}

function parseFormatAttrs(attrs: string): ChartFormat | undefined {
  // A flag the file spells in another way than "true" or "false" is left out, and the
  // chart wears the default there.
  const flag = (name: string): boolean | undefined => {
    const value = getXmlAttr(attrs, name);
    return value === 'true' ? true : value === 'false' ? false : undefined;
  };
  const colors = getXmlAttr(attrs, 'colors');
  return sanitizeChartFormat({
    legend: flag('legend'),
    dataLabels: flag('dataLabels'),
    gridlines: flag('gridlines'),
    xAxisTitle: getXmlAttr(attrs, 'xAxisTitle'),
    yAxisTitle: getXmlAttr(attrs, 'yAxisTitle'),
    colors: colors === undefined ? undefined : colors.split(','),
  });
}

/** The charts out of the extension of a worksheet; a chart the grid does not know is left out. */
export function parseChartsXml(xml: string): SheetChart[] {
  const charts: SheetChart[] = [];
  const chartRe = /<og:chart\b([^>]*)\/>/g;
  let match: RegExpExecArray | null;
  while ((match = chartRe.exec(xml)) !== null) {
    const attrs = match[1];
    const kind = getXmlAttr(attrs, 'kind');
    const minRow = Number(getXmlAttr(attrs, 'minRow'));
    const maxRow = Number(getXmlAttr(attrs, 'maxRow'));
    const minCol = Number(getXmlAttr(attrs, 'minCol'));
    const maxCol = Number(getXmlAttr(attrs, 'maxCol'));
    const id = getXmlAttr(attrs, 'id');
    if (!id || !kind || !CHART_KINDS.includes(kind as ChartKind)) continue;
    if (![minRow, maxRow, minCol, maxCol].every((value) => Number.isInteger(value))) continue;
    const format = parseFormatAttrs(attrs);
    charts.push({
      id,
      kind: kind as ChartKind,
      title: getXmlAttr(attrs, 'title') ?? '',
      minRow,
      maxRow,
      minCol,
      maxCol,
      ...(format ? { format } : {}),
    });
  }
  return charts;
}

/**
 * Puts the charts into the worksheet of an .xlsx. The charts are one entry of the
 * extension of the worksheet, and the extension is the last thing the worksheet may
 * hold: an entry joins the list the part already carries, and otherwise the list is
 * created right before the end of the part.
 */
export function insertChartsXlsx(xml: string, charts: readonly SheetChart[]): string {
  if (charts.length === 0 || !xml.includes('</worksheet>')) return xml;
  const ext = `<ext uri="${CHART_EXT_URI}">${chartsXml(charts)}</ext>`;
  // The list that ends the part is the worksheet's own; one inside another element is not.
  const ownList = /<\/extLst>\s*<\/worksheet>/.exec(xml);
  if (ownList) return xml.slice(0, ownList.index) + ext + xml.slice(ownList.index);
  return xml.replace('</worksheet>', () => `<extLst>${ext}</extLst></worksheet>`);
}

/**
 * Puts the charts at the end of the content of an .ods, behind its tables: a spreadsheet
 * reads the tables and steps over what lies in a namespace it does not know.
 */
export function insertChartsOds(xml: string, charts: readonly SheetChart[]): string {
  if (charts.length === 0 || !xml.includes('</office:spreadsheet>')) return xml;
  return xml.replace('</office:spreadsheet>', () => `${chartsXml(charts)}</office:spreadsheet>`);
}
