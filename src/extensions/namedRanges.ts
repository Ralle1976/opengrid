// The seam of the names: a name a file defines in a way the workbook cannot take
// over as it stands - a reference into another file, a hidden name - goes to the
// providers before the file reader drops it.

/** A name the way a file holds it: what it was called and what it was defined as. */
export interface ForeignName {
  name: string;
  /** The definition as the file spells it: a range, a formula, or a reference into another file. */
  definition: string;
}

/** Knows names from outside the workbook, the way an extension does that keeps a link to another file. */
export interface NamedRangeProvider {
  /**
   * The expression the workbook can hold in the place of a foreign name, in the
   * workbook's own spelling; null when the name is not this provider's.
   */
  provide(foreign: ForeignName): string | null;
}
