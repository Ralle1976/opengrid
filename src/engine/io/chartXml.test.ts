import { describe, expect, it } from 'vitest';
import type { SheetChart } from '../../types/chart';
import { CHART_KINDS } from '../chartFormat';
import { chartsXml, insertChartsOds, insertChartsXlsx, parseChartsXml } from './chartXml';

const chart = (kind: SheetChart['kind'], id = `chart-${kind}`): SheetChart => ({
  id,
  kind,
  title: 'A "quoted" & <angled> title',
  minRow: 0,
  maxRow: 2,
  minCol: 0,
  maxCol: 2,
});

const OUR_EXT = /<ext uri="\{5B2C9E77-1B49-4C1E-9E3B-0A7F5D2C6B10\}">/g;

describe('the charts of a sheet in the XML of a file', () => {
  it('travel in every kind the grid knows', () => {
    const charts = CHART_KINDS.map((kind) => chart(kind));
    expect(parseChartsXml(chartsXml(charts))).toEqual(charts);
  });

  it('travel with their look', () => {
    const styled: SheetChart = {
      ...chart('line'),
      format: {
        legend: false,
        dataLabels: true,
        gridlines: false,
        xAxisTitle: 'Planned & "actual"',
        yAxisTitle: 'Units <per month>',
        colors: ['1B5E3F', '3D6B8C'],
      },
    };
    expect(parseChartsXml(chartsXml([styled]))).toEqual([styled]);
  });

  it('write an area, a stacked area and a doughnut each under its own kind, and none of them as another', () => {
    const three: SheetChart[] = [
      { ...chart('area'), format: { legend: true } },
      { ...chart('stackedArea'), format: { legend: true } },
      { ...chart('doughnut'), format: { legend: true } },
    ];
    const xml = chartsXml(three);

    expect(xml).toContain('kind="area"');
    expect(xml).toContain('kind="stackedArea"');
    expect(xml).toContain('kind="doughnut"');
    // A stacked area is a kind: no flag on its look says so, and no look of a doughnut names its hole.
    expect(xml).not.toMatch(/stacked=|hole/i);
    expect(parseChartsXml(xml)).toEqual(three);
  });

  it('wear no look when the file has none for them', () => {
    const [plain] = parseChartsXml(chartsXml([chart('pie')]));
    expect(plain).toStrictEqual(chart('pie'));
  });

  it('are left out when their kind, their name or their bounds are not what the grid knows', () => {
    const row = (attrs: string) => `<og:chart ${attrs}/>`;
    const xml = [
      row('id="a" kind="funnel" minRow="0" maxRow="2" minCol="0" maxCol="2"'),
      row('kind="bar" minRow="0" maxRow="2" minCol="0" maxCol="2"'),
      row('id="c" kind="bar" minRow="x" maxRow="2" minCol="0" maxCol="2"'),
      row('id="d" kind="bar" minRow="0" maxRow="2" minCol="0" maxCol="2"'),
    ].join('');
    expect(parseChartsXml(`<og:charts>${xml}</og:charts>`).map((entry) => entry.id)).toEqual(['d']);
  });

  it('take a flag the file spells in another way as not set', () => {
    const xml = chartsXml([{ ...chart('bar'), format: { legend: true } }]).replace('legend="true"', 'legend="maybe"');
    expect(parseChartsXml(xml)[0].format).toBeUndefined();
  });

  it('stop the colours of a file at the first one that is no colour', () => {
    const xml = chartsXml([{ ...chart('bar'), format: { colors: ['FF0000'] } }]).replace(
      'colors="FF0000"',
      'colors="FF0000,blue,00FF00"'
    );
    expect(parseChartsXml(xml)[0].format?.colors).toEqual(['FF0000']);
  });
});

describe('the charts in the worksheet of an .xlsx', () => {
  const part = '<worksheet><sheetData><row r="1"/></sheetData></worksheet>';

  it('get a list of extensions of their own before the end of the worksheet', () => {
    const xml = insertChartsXlsx(part, [chart('bar')]);
    expect(xml).toMatch(
      /^<worksheet><sheetData><row r="1"\/><\/sheetData><extLst><ext uri="\{5B2C[^"}]*\}"><og:charts[^>]*><og:chart [^>]*\/><\/og:charts><\/ext><\/extLst><\/worksheet>$/
    );
  });

  it('join the list the worksheet already carries', () => {
    const xml = insertChartsXlsx(
      '<worksheet><sheetData/><extLst><ext uri="{CCCCCCCC-0000-0000-0000-000000000001}"/></extLst>  </worksheet>',
      [chart('bar')]
    );
    expect(xml.match(/<extLst>/g)).toHaveLength(1);
    expect(xml).toMatch(/^<worksheet><sheetData\/><extLst><ext uri="\{CCCC[^"}]*\}"\/><ext uri="\{5B2C/);
    expect(xml).toMatch(/<\/extLst>  <\/worksheet>$/);
  });

  it('do not join a list that belongs to another element', () => {
    const nested =
      '<worksheet><autoFilter ref="A1:B2"><extLst><ext uri="{AAAAAAAA-0}"/></extLst></autoFilter></worksheet>';
    const xml = insertChartsXlsx(nested, [chart('bar')]);
    expect(xml.match(OUR_EXT)).toHaveLength(1);
    expect(xml).toMatch(/<\/autoFilter><extLst><ext uri="\{5B2C/);
  });

  it('leave the worksheet alone without a chart, or without an end to put them', () => {
    expect(insertChartsXlsx(part, [])).toBe(part);
    expect(insertChartsXlsx('<worksheet><sheetData/>', [chart('bar')])).toBe('<worksheet><sheetData/>');
  });
});

describe('the charts in the content of an .ods', () => {
  it('go behind the tables of the content', () => {
    const content =
      '<office:spreadsheet><table:table table:name="Charts"><table:table-row/></table:table></office:spreadsheet>';
    const xml = insertChartsOds(content, [chart('bar')]);
    expect(xml.startsWith('<office:spreadsheet><table:table table:name="Charts"><table:table-row/></table:table><og:charts ')).toBe(
      true
    );
    expect(xml.endsWith('</og:charts></office:spreadsheet>')).toBe(true);
    expect(parseChartsXml(xml)).toEqual([chart('bar')]);
    expect(insertChartsOds(content, [])).toBe(content);
  });
});
