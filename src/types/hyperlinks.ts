/** A link on a cell. A jump inside this workbook is written as `#Sheet1!B4`; anything else is a web or mail address. */
export interface CellHyperlink {
  target: string;
  tooltip?: string;
}
