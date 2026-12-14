// The seam of the protection: the grid has none, every cell is open to every
// change. A manager that knows protection says which sheets are locked; the one
// the grid starts with locks nothing and says so, so that no caller believes a
// sheet is locked.

/** What a protected sheet still lets the user do; a part left open is not allowed. */
export interface ProtectOptions {
  /** The user may still change the look of cells. */
  format?: boolean;
  /** The user may still insert, delete and sort rows and columns. */
  structure?: boolean;
}

/** Locks and unlocks sheets; `protect` and `unprotect` say whether the sheet is protected afterwards. */
export interface ProtectionManager {
  isProtected(sheet: string): boolean;
  protect(sheet: string, options?: ProtectOptions): boolean;
  /** A sheet that is not protected stays as it is; a password the manager does not accept leaves it protected. */
  unprotect(sheet: string, password?: string): boolean;
}

/** The manager the grid starts with: it locks nothing and tells every caller so. */
export const neverProtects: ProtectionManager = {
  isProtected: () => false,
  protect: () => false,
  unprotect: () => false,
};
