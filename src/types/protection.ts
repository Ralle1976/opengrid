/**
 * Whether a sheet is protected. A protected sheet opens only the cells whose style
 * says `locked: false`; every other cell refuses a change until the sheet is opened again.
 */
export interface SheetProtection {
  enabled: boolean;
}
